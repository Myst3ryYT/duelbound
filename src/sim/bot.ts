/**
 * The bot opponent. Each tick it looks at the World and produces a PlayerInput,
 * exactly like a human's keyboard and mouse would. So it plays by the same rules,
 * and it runs headless (the host will run it in online games later, too).
 *
 * It plays with human hands (moveHand): it sees you a moment late, drags its crosshair around like
 * a mouse (it lags, overshoots and wobbles), presses movement keys instead of gliding, shoots in
 * bursts with breaks in between, needs a while to line up a ricochet and gets rattled when hurt.
 * No difficulty is ever perfect at any of that, only better.
 *
 * What it does:
 *  - keeps a good distance from you for its class, strafing side to side, away from walls
 *  - aims where you'll be when the shot arrives (with some random error)
 *  - dodges shots, flung furniture, rolling tumbleweeds, charging horses and the Mind Ray
 *  - fires its weapon and uses its other abilities, including class combos
 *  - kicks you when you get right up close, and sometimes parries what you throw at it
 *
 * Playing smart ("tactics", re-rolled every time it changes strafing direction):
 * backs off while its gun reloads, rushes in when you're stunned, lassoed or reloading,
 * plays safe when it's losing, and does combos (bramble + lasso, build + hammer fling,
 * tie down + train, bank shots off mirrors nobody can see...).
 *
 * On top of that sits a small trained neural network per class that decides where to stand, when
 * to rush and which abilities to save (botNet.ts).
 *
 * Five difficulties: easy, normal, hard, expert, insane. Their numbers are in
 * tuning.bot.<difficulty>; the bot only notices a shot reactionTime seconds after it appears.
 */
import { BAMBOO, HOLE, busy as busyShifting, COBRA, GORILLA, PANDA } from './classes/shifter/names.ts';
import type { Tuning } from '../config/tuning.ts';
import { ACTIONS, emptyInput, perButton, type ActionName, type Fighter, type Placeable, type PlayerInput, type World, type Zone } from './types.ts';
import { clamp, dist, segmentCircle, segmentIntersect } from './math.ts';
import { isReady } from './abilities.ts';
import { canPlaceSegment, distanceTo, pathHits, isPhased } from './placeables.ts';
import { traceRay } from './classes/refractor/ray.ts';
import { lungePlan } from './classes/fencer/lunge.ts';
import { FLOOR_CARD, FLUSH } from './classes/dealer/aces.ts';
import { hammerDanger } from './classes/builder/hammer.ts';
import { nextParry } from './kick.ts';
import { PIT } from './stage.ts';
import { WINDUPS } from './block.ts';
import { ownTracks } from './classes/conductor/track.ts';
import { trackLength, trainOn } from './classes/conductor/train.ts';
import { closestOnSegment, distToSegment } from './math.ts';
import { distToZone } from './zones.ts';
import { BALL, nextSpeed, ownBall } from './classes/slugger/ball.ts';
import { curvePath } from './classes/slugger/curveball.ts';
import { look, run, trainedNet, type Advice } from './botNet.ts';
import { canHit, isDown, sameTeam } from './teams.ts';

/** Small, repeatable random number generator (same seed = same bot decisions). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type BotDifficulty = 'easy' | 'normal' | 'hard' | 'expert' | 'insane';

/** The difficulties in menu order, with their names. */
export const BOT_DIFFICULTIES: { id: BotDifficulty; name: string }[] = [
  { id: 'easy', name: 'Easy' },
  { id: 'normal', name: 'Normal' },
  { id: 'hard', name: 'Hard' },
  { id: 'expert', name: 'Expert' },
  { id: 'insane', name: 'Insane' },
];

type Skill = Tuning['bot']['normal'];

/** One planned tick of a multi-step move (like placing a structure). */
type ScriptStep = (input: PlayerInput, me: Fighter, enemy: Fighter, hand: Point) => void | boolean; // false = not done yet, do it again next tick

interface Point {
  x: number;
  y: number;
}

/** Something dangerous heading at the bot. */
interface Threat {
  id: number;
  time: number; // seconds until closest approach
  sideX: number; // which way to step to get out of its path
  sideY: number;
}

/** Everything a class's play function needs for this tick. */
interface Ctx {
  world: World;
  tuning: Tuning;
  skill: Skill;
  input: PlayerInput;
  me: Fighter;
  enemy: Fighter;
  d: number; // distance between us
  dt: number;
  seen: Point; // where the bot thinks the enemy is (it sees everything a moment late)
  los: boolean; // a clear straight line to the enemy (no structures or objects in the way)
  threat: Threat | null; // a close shot it decided to use a defensive ability against
  tryAbility: () => boolean; // a random "use a cooldown ability now?" roll
}

export class BotBrain {
  private rng: () => number;
  private seq = 0;
  private strafeDir = 1;
  private strafeT = 0;
  private smart = false; // playing smart right now? (re-rolled from skill.tactics)
  private hand: Point | null = null; // where its crosshair really is
  private handV: Point = { x: 0, y: 0 };
  private wobble: Point = { x: 0, y: 0 }; // a slowly drifting aim error
  private lastWant: Point = { x: 0, y: 0 };
  private off = 0; // how far the crosshair was from where the bot wanted it, last tick
  private memory: { x: number; y: number; vx: number; vy: number }[] = []; // where the enemy was, newest last
  private burstT = 0.5; // seconds left of this burst of shooting
  private restT = 0; // then: seconds left of the break
  private panicT = 0; // rattled: seconds left of worse aim
  private hpWas = 0; // our HP, following the real value with a delay (to notice a big hit)
  private bankT = 0; // seconds spent lining up the current ricochet
  private bankErr = 0; // how far off its angle is (radians)
  private bankErrT = 0;
  private parryDecisions = new Map<number, boolean>(); // thing thrown at us -> parry it?
  private parrySeen = new Map<number, number>(); // -> when the bot first saw it coming
  private keyX = 0; // movement keys held right now
  private keyY = 0;
  private keyT = 0;
  private pressedAt: Partial<Record<ActionName, number>> = {}; // when it last pressed each ability
  private readyT: Partial<Record<ActionName, number>> = {}; // how long each ability has been ready
  private scriptT = 0; // seconds spent on the current script step
  private clickAcc = 0; // Sheriff: clicks "owed" at the bot's click rate
  private rayT = 0; // Refractor: seconds left of the current beam burst
  private belchT = 0; // Frog: seconds left of holding the belch
  private spot: { x: number; y: number } | null = null; // where it's walking to get a clear shot
  private spotT = 0;
  private script: ScriptStep[] = [];
  private dodgeDecisions = new Map<number, boolean>(); // threat id -> decided to dodge it?
  private misreads = new Map<number, boolean>();
  private defendDecisions = new Map<number, boolean>();
  private kickDecisions = new Map<number, boolean>();
  private firstSeen = new Map<number, number>(); // threat id -> world time the bot first saw it
  private headings = new Map<number, number>(); // threat id -> its direction (after a bounce the bot has to react again)
  private difficulty: BotDifficulty;
  private fighterId: number;

  private net: Float32Array | null | undefined; // undefined = use the trained one for our class
  private advice: Advice | null = null;

  /** `net`: play with this network instead of the trained one (null = none). Used for training. */
  constructor(fighterId: number, seed: number, difficulty: BotDifficulty = 'normal', net?: Float32Array | null) {
    this.net = net;
    this.fighterId = fighterId;
    this.difficulty = difficulty;
    this.rng = makeRng(seed);
  }

  /** This tick's input: decide what to do, then do it with imperfect hands. */
  think(world: World, tuning: Tuning): PlayerInput {
    const input = this.decideTick(world, tuning);
    const me = world.fighters.find((f) => f.id === this.fighterId);
    if (me) this.moveHand(input, me, tuning);
    return input;
  }

  /** input.aim is where the bot WANTS to aim. The crosshair is pulled there like a hand moves a mouse. */
  private moveHand(input: PlayerInput, me: Fighter, tuning: Tuning): void {
    const skill = tuning.bot[this.difficulty] ?? tuning.bot.normal;
    const dt = 1 / tuning.world.tickRate;
    const h = (this.hand ??= { x: input.aimX + this.gauss() * 80, y: input.aimY + this.gauss() * 80 });
    // The wobble drifts around, and gets bigger with distance, after a big flick and when rattled.
    const jump = dist(input.aimX, input.aimY, this.lastWant.x, this.lastWant.y);
    this.lastWant = { x: input.aimX, y: input.aimY };
    const settle = tuning.bot.wobbleTime;
    const reach = clamp(dist(me.x, me.y, input.aimX, input.aimY) / 400, 0.35, 1.6);
    const size = skill.aimJitter * reach * (this.panicT > 0 ? 1.7 : 1) * (this.script.length ? 0.5 : 1);
    const kick = Math.sqrt((2 * dt) / settle) * size;
    const flick = jump > 60 ? Math.min(jump, 400) * 0.12 : 0;
    this.wobble.x += (-this.wobble.x * dt) / settle + this.gauss() * (kick + flick);
    this.wobble.y += (-this.wobble.y * dt) / settle + this.gauss() * (kick + flick);
    // A slightly bouncy spring, so quick moves overshoot a little.
    const wx = input.aimX + this.wobble.x;
    const wy = input.aimY + this.wobble.y;
    const w = skill.handSpeed;
    this.handV.x += ((wx - h.x) * w * w - this.handV.x * 1.5 * w) * dt;
    this.handV.y += ((wy - h.y) * w * w - this.handV.y * 1.5 * w) * dt;
    h.x += this.handV.x * dt;
    h.y += this.handV.y * dt;
    this.off = dist(h.x, h.y, wx, wy);
    input.aimX = h.x;
    input.aimY = h.y;
  }

  /** A random number around 0, usually between -1 and 1. */
  private gauss(): number {
    return (this.rng() + this.rng() + this.rng() - 1.5) * 2;
  }

  /** Who to fight: the closest one. It only changes its mind if someone else is a good bit closer. */
  private pickEnemy(world: World, me: Fighter): Fighter | undefined {
    const foes = world.fighters.filter((f) => canHit(world, me.id, f));
    const far = (f: Fighter) => dist(me.x, me.y, f.x, f.y) - (f.id === this.enemyId ? 150 : 0);
    const best = foes.length < 2 ? foes[0] : foes.reduce((a, b) => (far(b) < far(a) ? b : a));
    if (best && best.id !== this.enemyId) this.memory = []; // (what it knew was about the other one)
    this.enemyId = best?.id ?? 0;
    return best;
  }
  private enemyId = 0;

  private decideTick(world: World, tuning: Tuning): PlayerInput {
    const input = emptyInput();
    input.seq = ++this.seq;
    const me = world.fighters.find((f) => f.id === this.fighterId);
    const enemy = me && this.pickEnemy(world, me);
    if (!me || !enemy || isDown(me)) return input;
    const b = tuning.bot;
    const skill = b[this.difficulty] ?? b.normal;
    const dt = 1 / tuning.world.tickRate;
    const d = dist(me.x, me.y, enemy.x, enemy.y);
    const los = !lineBlocked(world, me.x, me.y, enemy.x, enemy.y);

    // ---- See: where the enemy was a moment ago, and a guess at where that puts them now ----
    this.memory.push({ x: enemy.x, y: enemy.y, vx: enemy.vx, vy: enemy.vy });
    if (this.memory.length > 1 + skill.aimDelay / dt) this.memory.shift();
    const old = this.memory[0];
    const seen = { x: old.x + old.vx * skill.aimDelay * skill.leadFactor, y: old.y + old.vy * skill.aimDelay * skill.leadFactor };

    // ---- Mood: shoot in bursts, take breaks, get rattled by a big hit ----
    if (this.restT > 0) this.restT -= dt;
    else if ((this.burstT -= dt) <= 0) {
      this.restT = (0.4 + this.rng()) * skill.restTime;
      this.burstT = b.burstMin + this.rng() * (b.burstMax - b.burstMin);
    }
    this.panicT -= dt;
    if (me.hp > this.hpWas) this.hpWas = me.hp;
    if (this.hpWas - me.hp > b.panicDamage) {
      if (this.rng() < skill.nerves) this.panicT = 0.5 + this.rng() * 0.8;
      this.hpWas = me.hp;
    } else this.hpWas -= Math.min(this.hpWas - me.hp, b.panicDamage * dt);

    // ---- Aim: where they'll be when the shot gets there ----
    const ad = this.advice; // the network's latest advice (it thinks 12 times a second)
    const lead = interceptTime(me, { ...seen, vx: old.vx, vy: old.vy }, weaponSpeed(me, tuning)) * skill.leadFactor * (1 + (ad ? ad.lead * 0.5 * skill.brain : 0));
    input.aimX = seen.x + old.vx * lead;
    input.aimY = seen.y + old.vy * lead;

    // ---- Move: keep a good range, strafe, find a clear shot, avoid walls and hazards ----
    this.strafeT -= dt;
    if (this.strafeT <= 0) {
      this.strafeT = b.strafeMin + this.rng() * (b.strafeMax - b.strafeMin);
      this.strafeDir = this.rng() < skill.pauseChance ? 0 : this.rng() < 0.5 ? -1 : 1;
      this.smart = this.rng() < skill.tactics;
    }
    let range = preferredRange(me, tuning);
    if (this.smart) range = this.tacticalRange(tuning, me, enemy, range);
    if (ad) range = Math.max(60, range + ad.range * 220 * skill.brain);
    const toX = (enemy.x - me.x) / (d || 1);
    const toY = (enemy.y - me.y) / (d || 1);
    const radial = d > range + 60 ? 1 : d < range - 60 ? -1 : 0;
    let mx = toX * radial + -toY * this.strafeDir;
    let my = toY * radial + toX * this.strafeDir;

    if (ad) {
      let f = ad.forward * 2 * skill.brain;
      if (d > b.campRange) f = Math.max(0, f); // no camping: far away it may only come closer
      const s = ad.side * 2 * skill.brain;
      mx += toX * f - toY * s;
      my += toY * f + toX * s;
    }

    // Something in the way: walk to a spot with a clear shot.
    this.spotT -= dt;
    if (los || skill.lineOfSight < 1) this.spot = null;
    else if (!this.spot || this.spotT <= 0) {
      this.spot = this.findClearSpot(world, tuning, me, enemy, range);
      this.spotT = 0.4;
    }
    if (this.spot) {
      const sl = dist(me.x, me.y, this.spot.x, this.spot.y) || 1;
      mx = (this.spot.x - me.x) / sl;
      my = (this.spot.y - me.y) / sl;
    }

    const size = tuning.world.arenaSize;
    if (me.x < b.wallMargin) mx += 1.5;
    if (me.x > size - b.wallMargin) mx -= 1.5;
    if (me.y < b.wallMargin) my += 1.5;
    if (me.y > size - b.wallMargin) my -= 1.5;
    if (skill.avoidHazards >= 1) {
      const h = hazardPush(world, me, b.trackFear);
      mx += h.x;
      my += h.y;
    }

    // Around a pit, not into its edge.
    for (const z of world.zones) {
      if (z.kind !== PIT) continue;
      const far = dist(me.x, me.y, z.x, z.y) || 1;
      const [px, py] = [(z.x - me.x) / far, (z.y - me.y) / far];
      const into = mx * px + my * py;
      if (far > z.radius + me.radius + 50 || into <= 0) continue;
      const side = mx * -py + my * px < 0 ? -1 : 1;
      mx = -py * side - px * 0.3;
      my = px * side - py * 0.3;
    }

    // ---- Dodge: step out of the path of something coming at us ----
    const threat = this.findThreat(world, tuning, me, enemy, skill);
    let speed = skill.moveSpeed;
    if (this.smart && (enemy.stunT > 0 || enemy.pullById === me.id)) speed = 1; // go get them
    if (skill.brain > 0 && this.seq % 5 === 0) {
      const net = this.net === undefined ? trainedNet(me.classId) : this.net;
      this.advice = net && run(net, look(world, tuning, me, enemy, { los, threat, wander: this.strafeDir }));
    }
    let dodging = false;
    const brave = ad !== null && ad.ignoreDodge * skill.brain > 0.5;
    if (threat && !brave && this.decide(this.dodgeDecisions, threat.id, skill.dodgeChance)) {
      mx = threat.sideX;
      my = threat.sideY;
      speed = 1;
      dodging = true;
    }
    // Movement keys: only 8 directions, and each press lasts a moment.
    this.keyT -= dt;
    if (this.keyT <= 0 || (dodging && this.keyT < b.keyTime * 0.7)) {
      const len = Math.hypot(mx, my);
      const a = Math.round(Math.atan2(my, mx) / (Math.PI / 4)) * (Math.PI / 4);
      this.keyX = len > 0.3 ? Math.cos(a) * speed : 0;
      this.keyY = len > 0.3 ? Math.sin(a) * speed : 0;
      this.keyT = b.keyTime * (0.7 + this.rng() * 0.8);
    }
    input.moveX = this.keyX;
    input.moveY = this.keyY;

    // ---- Parry what's coming, if it sees it in time and has the nerve ----
    if (this.wantsParry(world, tuning, me, skill)) {
      input.buttons.kick = true;
      input.aimX = seen.x;
      input.aimY = seen.y;
      if (!me.placing) return input;
    }

    // ---- A planned multi-tick move (placing a structure, a combo) takes over ----
    const step = this.script[0];
    if (step && me.stunT <= 0) {
      this.scriptT += dt;
      if (step(input, me, enemy, this.hand ?? enemy) !== false || this.scriptT > 0.9) {
        this.script.shift(); // done (or it's taking too long: move on)
        this.scriptT = 0;
      }
      return input;
    }
    this.script = [];
    if (me.placing) { // got stuck in placing mode (stunned, blocked spot...): leave it
      input.buttons[me.placing] = !me.prevButtons[me.placing];
      return input;
    }

    // ---- Use abilities ----
    const urgent = threat && threat.time < 0.3 && this.decide(this.defendDecisions, threat.id, skill.defendChance) ? threat : null;
    const c: Ctx = { world, tuning, skill, input, me, enemy, d, dt, seen, los, threat: urgent, tryAbility: () => this.rng() < skill.abilityRate * dt * (this.restT > 0 ? 2.5 : 1) }; // (breaks from shooting are for setting things up)
    if (me.classId === 'sheriff') this.playSheriff(c);
    else if (me.classId === 'refractor') this.playRefractor(c);
    else if (me.classId === 'builder') this.playBuilder(c);
    else if (me.classId === 'conductor') this.playConductor(c);
    else if (me.classId === 'slugger') this.playSlugger(c);
    else if (me.classId === 'boxer') this.playBoxer(c);
    else if (me.classId === 'fencer') this.playFencer(c);
    else if (me.classId === 'dealer') this.playDealer(c);
    else if (me.classId === 'shinobi') this.playShinobi(c);
    else if (me.classId === 'shifter') this.playShifter(c);
    else if (me.classId === 'frog') this.playFrog(c);
    this.maybeKick(c);
    this.maybeBlock(c, threat);
    if (ad) this.applyGates(ad, input, me, skill.brain, dt);
    // Don't mash: if a press did nothing, wait a moment before trying again.
    for (const slot of ACTIONS) {
      if (slot === 'primary' || !input.buttons[slot] || me.prevButtons[slot]) continue;
      if (world.time - (this.pressedAt[slot] ?? -9) < 0.5) input.buttons[slot] = false;
      else this.pressedAt[slot] = world.time;
    }
    return input;
  }

  /** Kick now to send something back? It has to have seen it coming, and only tries some of the time. */
  private wantsParry(world: World, tuning: Tuning, me: Fighter, skill: Skill): boolean {
    if (me.kickCd > 0 || me.prevButtons.kick || me.stunT > 0) return false;
    const cue = nextParry(world, tuning, me, tuning.bot.parryLook);
    if (!cue) {
      if (this.parrySeen.size) {
        this.parrySeen.clear(); // (a hammer is a new decision each time it goes up)
        this.parryDecisions.clear();
      }
      return false;
    }
    if (!this.parrySeen.has(cue.id)) this.parrySeen.set(cue.id, world.time);
    if (world.time - this.parrySeen.get(cue.id)! < skill.reactionTime * 0.8 || cue.t > tuning.kick.parryWindow * 0.5) return false;
    return this.decide(this.parryDecisions, cue.id, skill.parryChance);
  }

  /** The network can hold an ability back, or use one right now. */
  private applyGates(ad: Advice, input: PlayerInput, me: Fighter, brain: number, dt: number): void {
    ACTIONS.forEach((slot, i) => {
      const g = ad.gates[i] * brain;
      // (It can't sit on an ability forever: after a few seconds the bot may use it anyway.)
      const ready = (this.readyT[slot] = isReady(me, slot) ? (this.readyT[slot] ?? 0) + dt : 0);
      if (g < -0.5 && (slot === 'primary' || ready < 3)) input.buttons[slot] = false;
      else if (g > 0.5 && slot !== 'primary' && !NOT_INSTANT.has(me.classId + slot) && isReady(me, slot) && !me.prevButtons[slot]) input.buttons[slot] = true;
    });
    if (ad.gates[5] * brain < -0.5) input.buttons.kick = false;
  }

  // ------------------------------------------------------------- tactics ----

  /** Smart range: back off to reload or when losing, rush in when the enemy is open, respect the hammer. */
  private tacticalRange(tuning: Tuning, me: Fighter, enemy: Fighter, range: number): number {
    const b = tuning.bot;
    if (me.vars.reloading > 0) range += b.reloadRetreat;
    if (me.hp < enemy.hp * b.lowHpRatio) range += 100;
    if (enemy.classId === 'builder' && me.classId !== 'builder' && isReady(enemy, 'secondary')) range = Math.max(range, 240);
    if (enemy.vars.blocking > 0 && me.kickCd <= 0) range = Math.min(range, 70); // go and kick it open
    if (enemy.stunT > 0 || enemy.pullById === me.id || enemy.vars.reloading > 0) range = Math.min(range, b.pushRange);
    return range;
  }

  /** Kick (F) when the enemy is right on top of us. */
  private maybeKick(c: Ctx): void {
    const { me, enemy, d, input, tuning, world } = c;
    if (me.kickCd > 0 || me.prevButtons.kick || enemy.invulnT > 0 || me.placing) return;
    if (d > me.radius + tuning.kick.range + enemy.radius - 4) return;
    if (me.classId === 'builder' && isReady(me, 'secondary')) return; // the hammer is better
    if (!(enemy.vars.blocking > 0 && this.smart) && !this.decide(this.kickDecisions, Math.floor(world.time * 2), c.skill.kickChance)) return; // one decision every half second
    input.aimX = c.seen.x;
    input.aimY = c.seen.y;
    input.buttons.kick = true;
  }

  /** Block (Shift) a shot that's about to hit, for a moment. */
  private maybeBlock(c: Ctx, threat: Threat | null): void {
    const { me, input, tuning } = c;
    const winding = WINDUPS.some((w) => me.vars[w] > 0);
    const worn = me.vars.guardBroken || (me.vars.guardUsed ?? 0) > tuning.block.guard * 0.7;
    if (threat && threat.time < 0.25 && !winding && !worn && this.decide(this.blockDecisions, threat.id, c.skill.blockChance)) this.blockT = 0.3 + this.rng() * 0.3;
    this.blockT -= c.dt;
    if (this.blockT <= 0 || worn || !tuning.rules.block) return;
    input.buttons = perButton(false);
    input.buttons.block = true;
    input.aimX = c.seen.x;
    input.aimY = c.seen.y;
  }
  private blockT = 0; // seconds left of blocking
  private blockDecisions = new Map<number, boolean>();

  /** May we spend a shot now? (Not into a wall, and not into a dodge roll when playing smart.) */
  private canShoot(c: Ctx): boolean {
    if (!this.trigger(c)) return false;
    if (c.skill.lineOfSight >= 1 && !c.los && !onlyEnemyInTheWay(c.world, c.me, c.enemy)) return false; // (their stuff can be shot down)
    if (this.smart && c.enemy.invulnT > 0) return false;
    if (this.smart && c.enemy.vars.bladeT > 0) return false; // it would only come back
    return true;
  }

  /** Is it shooting right now (not on a break), with the crosshair about where it wants it? */
  private trigger(c: Ctx): boolean {
    return this.restT <= 0 && this.off < 40 + c.d * 0.12;
  }

  /** A nearby spot with a clear straight line to the enemy, close to the range we like. */
  private findClearSpot(world: World, tuning: Tuning, me: Fighter, enemy: Fighter, range: number): { x: number; y: number } | null {
    const size = tuning.world.arenaSize;
    let best: { x: number; y: number } | null = null;
    let bestScore = Infinity;
    for (const r of [140, 260]) {
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const x = me.x + Math.cos(a) * r;
        const y = me.y + Math.sin(a) * r;
        if (x < 60 || y < 60 || x > size - 60 || y > size - 60) continue;
        if (lineBlocked(world, x, y, enemy.x, enemy.y)) continue;
        if (lineBlocked(world, me.x, me.y, x, y, me.radius)) continue; // can't walk there
        const score = Math.abs(dist(x, y, enemy.x, enemy.y) - range) + r * 0.5;
        if (score < bestScore) {
          bestScore = score;
          best = { x, y };
        }
      }
      if (best) return best;
    }
    return null;
  }

  // ------------------------------------------------------------- classes ----

  private playSheriff(c: Ctx): void {
    const { me, enemy, d, input, tuning, skill } = c;
    const g = tuning.sheriff;

    // On the horse: fire a burst whenever it's ready.
    if (me.vars.mountT > 0) {
      if (isReady(me, 'primary') && !me.prevButtons.primary && d < 750 && this.canShoot(c)) input.buttons.primary = true;
      return;
    }

    // Revolver: one shot per click, so click at the bot's click rate (a fresh press each time).
    this.clickAcc = Math.min(2, this.clickAcc + skill.clickRate * c.dt * (0.4 + this.rng() * 1.2));
    if (this.clickAcc >= 1 && !me.prevButtons.primary && d < 750 && !(me.vars.reloading > 0) && this.canShoot(c)) {
      input.buttons.primary = true;
      this.clickAcc -= 1;
    }

    // Roll out of the way of a shot, or away from a Builder about to swing.
    const hammerNear = d < 220 && hammerDanger(c.world, tuning, enemy, me) !== null && this.rng() < 0.15; // (it takes a moment to react)
    if ((c.threat || (this.smart && hammerNear)) && isReady(me, 'mobility')) {
      if (c.threat) {
        input.moveX = c.threat.sideX;
        input.moveY = c.threat.sideY;
      } else {
        input.moveX = (me.x - enemy.x) / (d || 1);
        input.moveY = (me.y - enemy.y) / (d || 1);
      }
      input.buttons.mobility = true;
      return;
    }

    const lassoOk = isReady(me, 'secondary') && c.los && d > 150 && d < g.lasso.range * 0.85 && enemy.invulnT <= 0;

    // Combo: roll a tumbleweed at them, then lasso them through it (stunned on the way = bonus damage).
    if (lassoOk && this.smart && isReady(me, 'ability1') && d > 220 && d < 600 && c.tryAbility()) {
      const ax = enemy.x;
      const ay = enemy.y;
      this.script = [
        (i) => {
          i.aimX = ax;
          i.aimY = ay;
          i.buttons.ability1 = true;
        },
        ...wait(14),
        (i) => {
          i.buttons.secondary = true;
        },
      ];
      return;
    }

    if (!c.tryAbility()) return;
    // Lasso: smart bots wait until the enemy has used their dodge.
    if (lassoOk && (!this.smart || !isReady(enemy, 'mobility') || this.rng() < 0.3)) input.buttons.secondary = true;
    // Tumbleweed: a roadblock in front of someone rushing in.
    else if (isReady(me, 'ability1') && d < 320) input.buttons.ability1 = true;
    // Horse: charge at them, or (smart, losing) ride away soaking up damage.
    else if (isReady(me, 'ability2')) {
      const escape = this.smart && me.hp < me.maxHp * 0.3 && d < 400;
      if (escape) {
        const mid = tuning.world.arenaSize / 2;
        const to = { x: mid + (mid - enemy.x) * 0.5, y: mid + (mid - enemy.y) * 0.5 };
        this.script = [point(to), (i) => { i.aimX = to.x; i.aimY = to.y; i.buttons.ability2 = true; }];
      } else if (d > 200 && d < 650) input.buttons.ability2 = true;
    }
  }

  private playBuilder(c: Ctx): void {
    const { world, me, enemy, d, input, tuning } = c;
    const bd = tuning.builder;
    const reach = me.radius + bd.hammer.range;
    const halfArc = (bd.hammer.arcDegrees * Math.PI) / 360;

    // Nail gun. Smart: only from close enough to hit (they are easy to sidestep from afar), and straight
    // through enemy structures in the way (nails break them).
    const nailRange = this.smart ? 560 : 700;
    const throughEnemyStuff = !c.los && onlyEnemyInTheWay(world, me, enemy);
    if (d < nailRange && !(me.vars.reloading > 0) && (this.canShoot(c) || (this.smart && throughEnemyStuff && this.trigger(c)))) input.buttons.primary = true;
    // Dash out of the way.
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Hammer: the enemy is (nearly) in the swing, or our furniture is (fling it at them),
    // or (smart) our wall is, with the enemy on the far side (smash it: bricks fly at them).
    if (isReady(me, 'secondary')) {
      const enemyAngle = Math.atan2(enemy.y - me.y, enemy.x - me.x);
      const inArc = (x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - me.y, x - me.x), enemyAngle)) < halfArc;
      const fling = world.objects.some((o) => o.ownerId === me.id && o.kind.startsWith('builder_furniture') && dist(o.x, o.y, me.x, me.y) < reach + o.radius && inArc(o.x, o.y) && d < 800);
      const smash =
        this.smart &&
        world.placeables.some((p) => {
          if (p.ownerId !== me.id || p.kind !== 'builder_wall' || distanceTo(p, me.x, me.y) > reach + p.radius) return false;
          return oppositeSides(p, me.x, me.y, enemy.x, enemy.y) && distanceTo(p, enemy.x, enemy.y) < bd.wall.brickRange * 0.8;
        });
      // Smart: smash an enemy structure (mirror, wall) that's in reach and in our way.
      const wreck =
        this.smart &&
        !c.los &&
        world.placeables.some((p) => !sameTeam(world, p.ownerId, me.id) && distanceTo(p, me.x, me.y) < reach + p.radius && pathHits(p, me.x, me.y, enemy.x, enemy.y, 6) >= 0);
      const near = d < reach + enemy.radius + 10;
      if ((near || fling || smash || wreck) && !me.prevButtons.secondary) {
        this.script = this.swing(tuning, near && !fling && !smash, c.skill.leadFactor);
        return;
      }
    }

    // Combo (smart): build a piece of furniture and hammer it straight at them.
    if (isReady(me, 'ability2') && isReady(me, 'secondary') && c.los && d > 180 && d < 650 && (c.tryAbility() || (this.smart && c.tryAbility()))) {
      this.script = [
        ...hold('ability2', 0.2),
        ...this.swing(tuning, false, c.skill.leadFactor, tuning.build.time + 0.1), // (it has to be built before the hammer comes down)
      ];
      return;
    }

    // Gap close (smart): dash in when they're stunned or reloading.
    const open = enemy.stunT > 0 || enemy.vars.reloading > 0 || !isReady(enemy, 'mobility'); // (they can't dodge away)
    if (this.smart && open && isReady(me, 'mobility') && d > reach + 40 && d < reach + bd.dash.distance) {
      input.moveX = (enemy.x - me.x) / d;
      input.moveY = (enemy.y - me.y) / d;
      input.buttons.mobility = true;
      return;
    }

    if (!c.tryAbility()) return;
    // Wall (smart): cover between us while reloading or under fire.
    if (this.smart && isReady(me, 'ability1') && (me.vars.reloading > 0 || c.threat) && d > 200) {
      const w = wallAcross(me, enemy, 90, bd.wall.maxLength * 0.4);
      if (canPlaceSegment(world, tuning, w.ax, w.ay, w.bx, w.by, bd.wall.thickness / 2)) {
        this.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
        return;
      }
    }
    // Furniture: build some cover towards the enemy.
    if (isReady(me, 'ability2') && d < 600) this.script = hold('ability2', 0.2);
  }

  /** Raise the hammer, wait for the moment, let go. `chase`: walk at them and only swing once they're in reach. */
  private swing(tuning: Tuning, chase: boolean, lead: number, atLeast = 0): ScriptStep[] {
    const h = tuning.builder.hammer;
    const until = Math.max(atLeast, h.windup + 0.03 + this.rng() * 0.12); // nobody lets go on the exact frame
    let t = 0;
    const aim = (i: PlayerInput, me: Fighter, enemy: Fighter) => {
      const old = this.memory[0] ?? enemy;
      const d = dist(me.x, me.y, enemy.x, enemy.y) || 1;
      // Flinging something: aim at where they'll be when it gets there.
      const time = chase ? 0 : (h.strikeTime + d / h.flingSpeed) * lead;
      i.aimX = old.x + old.vx * time;
      i.aimY = old.y + old.vy * time;
      if (!chase) return;
      i.moveX = (enemy.x - me.x) / d;
      i.moveY = (enemy.y - me.y) / d;
    };
    return [
      (i, me, enemy) => {
        aim(i, me, enemy);
        i.buttons.secondary = true;
        t += 1 / 60;
        return t >= until && (!chase || dist(me.x, me.y, enemy.x, enemy.y) < me.radius + h.range + enemy.radius * 0.6);
      },
      aim,
      ...wait(Math.ceil(h.strikeTime * 60) + 2),
    ];
  }

  private playRefractor(c: Ctx): void {
    const { world, me, enemy, d, input, tuning, skill } = c;
    const r = tuning.refractor;
    const mirrors = world.placeables.filter((p) => p.kind === 'refractor_mirror' && p.ownerId === me.id);

    // Where to shoot: straight at them, or (smart, or no clear line) banked off our own mirror,
    // which doubles the pellets.
    // A bank shot is hard to judge: it takes a while to line up, and the angle is always a bit off.
    let clear = c.los || onlyEnemyInTheWay(world, me, enemy);
    const bank = skill.bankTime > 0 && (this.smart || !c.los) ? findBankShot(world, me, c.seen, mirrors) : null;
    this.bankT = bank ? this.bankT + c.dt : Math.max(0, this.bankT - c.dt * 3);
    this.bankErrT -= c.dt;
    if (this.bankErrT <= 0) {
      this.bankErrT = 0.5 + this.rng() * 0.6;
      this.bankErr = (this.gauss() * skill.bankError * Math.PI) / 180;
    }
    if (bank && this.bankT > skill.bankTime) {
      const a = Math.atan2(bank.y - me.y, bank.x - me.x) + this.bankErr;
      const l = dist(me.x, me.y, bank.x, bank.y);
      input.aimX = me.x + Math.cos(a) * l;
      input.aimY = me.y + Math.sin(a) * l;
      clear = true;
    }

    // Mind Ray in short bursts, shotgun otherwise.
    this.rayT -= c.dt;
    if (this.rayT > 0) {
      // It has to follow you with the crosshair like anyone else, so quick turns shake the beam off.
      if (clear || skill.lineOfSight < 1) input.buttons.secondary = true;
    } else if (d < 700 && (clear || skill.lineOfSight < 1) && this.trigger(c)) input.buttons.primary = true;
    if (this.rayT <= 0 && d < 800 && (me.vars.rayPool ?? r.ray.pool) > 50 && this.rng() < 0.6 * c.dt) this.rayT = 0.6 + this.rng() * 0.6;

    // Dash out of the way, or (smart) away from a Builder about to swing.
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;
    else if (this.smart && d < 220 && isReady(me, 'mobility') && hammerDanger(world, tuning, enemy, me) !== null && this.rng() < 0.15) {
      input.moveX = (me.x - enemy.x) / (d || 1);
      input.moveY = (me.y - enemy.y) / (d || 1);
      input.buttons.mobility = true;
    }

    // Our own mirror is between us: shoot through it. (And make it solid again once there's something to bounce off.)
    const inTheWay = mirrors.some((m) => pathHits(m, me.x, me.y, enemy.x, enemy.y, 6) >= 0);
    if (!me.prevButtons.ability2 && (me.vars.phaseT > 0 ? !inTheWay && !!bank && this.smart : inTheWay && isReady(me, 'ability2') && c.tryAbility())) {
      input.buttons.ability2 = true;
      return;
    }

    if (!isReady(me, 'ability1') || !c.tryAbility()) return;
    const half = r.mirror.maxLength * 0.4;
    const thick = r.mirror.thickness / 2;

    if (mirrors.length >= 2) return;
    // Smart: a bank mirror off to the side, angled so shots off it fly at the enemy.
    if (this.smart && d < 700) {
      for (const side of this.rng() < 0.5 ? [1, -1] : [-1, 1]) {
        const w = bankMirror(me, c.seen, side, half, (this.gauss() * skill.bankError * Math.PI) / 180);
        if (w && canPlaceSegment(world, tuning, w.ax, w.ay, w.bx, w.by, thick) && inArena(tuning, w.ax, w.ay, 40) && inArena(tuning, w.bx, w.by, 40)) {
          this.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
          return;
        }
      }
    }
    // Otherwise: a mirror across the line between us (a shield).
    const tilt = (this.rng() - 0.5) * 1.2;
    const w = wallAcross(me, enemy, 140, half, tilt);
    this.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
  }

  private playConductor(c: Ctx): void {
    const { world, me, enemy, d, input, tuning } = c;
    const t = tuning.conductor;
    const tracks = ownTracks(world, me);
    // Coal: keep shovelling.
    if (d < 720 && this.canShoot(c)) input.buttons.primary = true;

    // Dash out of the way.
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Caught them: get the train going while they're tied up.
    const caught = enemy.pullById === me.id || enemy.vars.tiedT > 0;
    const trainReady = isReady(me, 'ability2') && !me.prevButtons.ability2;
    const callOn = (z: Zone) => {
      const at = closestOnSegment(enemy.x, enemy.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
      this.script = [point(at, 400), (i) => { i.aimX = at.x; i.aimY = at.y; i.buttons.ability2 = true; }];
    };
    if (caught && trainReady && tracks.length && (this.smart || this.rng() < 0.05)) {
      const z = tracks.reduce((a, b) => (distToZone(b, enemy.x, enemy.y) < distToZone(a, enemy.x, enemy.y) ? b : a));
      if (!trainOn(z)) return callOn(z);
    }

    // Tie Down: best with a track down and the train ready. Smart: once their dodge is gone.
    const chain = t.tie;
    if (isReady(me, 'secondary') && !me.prevButtons.secondary && c.los && !caught && enemy.invulnT <= 0 && enemy.stunT <= 0 && d < chain.range * 0.8 && c.tryAbility()) {
      const set = tracks.length > 0 && isReady(me, 'ability2');
      if (!this.smart || (set && (!isReady(enemy, 'mobility') || d < 280 || this.rng() < 0.4))) {
        input.aimX = c.seen.x + enemy.vx * (d / chain.speed) * c.skill.leadFactor;
        input.aimY = c.seen.y + enemy.vy * (d / chain.speed) * c.skill.leadFactor;
        input.buttons.secondary = true;
        return;
      }
    }

    // Train: when they're standing on (or walking onto) one of our tracks.
    if (trainReady && !caught) {
      const when = t.train.warning + 0.1;
      const ex = enemy.x + enemy.vx * when;
      const ey = enemy.y + enemy.vy * when;
      const z = tracks.find((k) => !trainOn(k) && distToZone(k, this.smart ? ex : enemy.x, this.smart ? ey : enemy.y) < t.train.halfWidth + 25);
      // (Smart: rather save it for the chain if that's ready.)
      if (z && (!this.smart || !isReady(me, 'secondary') || enemy.stunT > 0) && (!this.smart || !isReady(enemy, 'mobility') || c.tryAbility())) return callOn(z);
    }

    // Track: straight through them, unless one already is.
    const covered = tracks.some((z) => distToZone(z, enemy.x, enemy.y) < 70 || trainOn(z));
    if (isReady(me, 'ability1') && !me.prevButtons.ability1 && !covered && c.tryAbility()) this.script = hold('ability1', 0.25);
  }

  private playSlugger(c: Ctx): void {
    const { world, me, enemy, d, input, tuning, skill } = c;
    const s = tuning.slugger;
    const v = me.vars;
    const ball = ownBall(world, me);

    // Holding the ball: pitch it, around whichever side is open.
    if (v.hand > 0) {
      const time = curvePath(tuning, me, c.seen.x, c.seen.y, 1).time + 0.05; // (the long way round)
      const spot = { x: c.seen.x + enemy.vx * time * skill.leadFactor, y: c.seen.y + enemy.vy * time * skill.leadFactor };
      const slot = this.rng() < 0.5 ? 'primary' : 'secondary';
      this.script = [point(spot, 45), (i) => { i.aimX = spot.x; i.aimY = spot.y; i.buttons[slot] = true; }, ...wait(3)];
      return;
    }

    // Glove up: just keep facing them (the throw goes out by itself).
    if (v.gloveT > 0 || v.gloveThrowT > 0) return;
    const incoming = world.projectiles.filter((p) => !sameTeam(world, p.ownerId, me.id) && (me.x - p.x) * p.vx + (me.y - p.y) * p.vy > 0 && dist(p.x, p.y, me.x, me.y) < 420).length;
    if (isReady(me, 'ability1') && !me.prevButtons.ability1 && !v.batId && d > 170 && ((c.threat && this.rng() < 0.12) || (this.smart && incoming >= 3 && c.tryAbility()))) {
      input.buttons.ability1 = true;
      return;
    }
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // The bat: hit a ball that's in reach (theirs too), or them.
    const canSwing = !v.batId && isReady(me, 'primary') && !me.prevButtons.primary;
    const reach = me.radius + s.bat.range;
    const homing = !!ball && ball.ownerId === me.id && (ball.armed > 0 || (ball.curveT > 0 && ball.curve === 0)); // still in play
    const coming = !!ball && homing && (me.x - ball.x) * ball.vx + (me.y - ball.y) * ball.vy > 0;
    const eager = this.restT <= 0 || !!c.threat || coming;
    if (canSwing && eager) {
      const near = world.objects.find((o) => {
        if (o.kind !== BALL) return false;
        const soon = 0.08; // (it takes a moment to click)
        const bx = o.x + o.vx * soon - me.x;
        const by = o.y + o.vy * soon - me.y;
        const l = Math.hypot(bx, by);
        if (l > 20 && (bx * (enemy.x - me.x) + by * (enemy.y - me.y)) / (l * d) < -0.35) return false; // behind us: the swing would miss it
        return l < reach + (o.air > 0 ? 0 : -10) && (o.ownerId !== me.id || Math.hypot(o.vx, o.vy) < 200 || (me.x - o.x) * o.vx + (me.y - o.y) * o.vy > 0); // (not our own on its way out)
      });
      // Combo (smart): throw the bat through the ball, so both fly at them.
      const ex = (enemy.x - me.x) / d;
      const ey = (enemy.y - me.y) / d;
      const lined = near && Math.abs((near.x - me.x) * ey - (near.y - me.y) * ex) < 40 && (near.x - me.x) * ex + (near.y - me.y) * ey > 0;
      if (near && lined && near.air === 0 && Math.hypot(near.vx, near.vy) < 80 && this.smart && d > 180 && d < s.bat.throwDistance && c.los && this.rng() < 0.05) {
        this.script = this.batHold(tuning, skill.leadFactor);
        return;
      }
      if ((near && (c.los || !this.smart)) || d < reach + enemy.radius - 4) {
        if (this.rng() < skill.clickRate * c.dt * 2.5) this.script = this.tapSwing(near ? nextSpeed(tuning, near) : 0, skill.leadFactor);
        return;
      }
    }

    // No ball around: pop it up, and be ready.
    const away = ball ? dist(ball.x, ball.y, me.x, me.y) : 0;
    const keep = !!ball && ball.ownerId === me.id && ball.power > 2; // it has got fast: don't start over for nothing
    // On its way back: get in line with it, a little ahead of where it is now.
    if (ball && coming && !c.threat) {
      const speed = Math.hypot(ball.vx, ball.vy);
      const along = ((me.x - ball.x) * ball.vx + (me.y - ball.y) * ball.vy) / speed;
      const t = Math.max(0, along - 40) / speed;
      if (t < 0.9) this.getBehind({ x: ball.x + ball.vx * t, y: ball.y + ball.vy * t }, enemy, me, input);
    }
    // Flying off to nowhere: it went past them, and past us. Start over.
    const lost = !!ball && homing && !coming && !keep && away > 250 && (enemy.x - ball.x) * ball.vx + (enemy.y - ball.y) * ball.vy < 0;
    if (ball && !(v.popT > 0) && (!homing || lost) && away > reach && d < 800 && this.restT <= 0) {
      if ((!keep || away > 380) && isReady(me, 'secondary') && !me.prevButtons.secondary && !v.batId) input.buttons.secondary = true;
      // Waiting for that: it's quicker to walk over if it's lying close by.
      else if (!ball.armed && away < (keep ? 380 : 260) && !c.threat) this.getBehind(ball, enemy, me, input);
    }
    // It's at our feet but on the wrong side: step around it.
    else if (ball && ball.air === 0 && away <= reach && !c.threat) this.getBehind(ball, enemy, me, input);

    if (!c.tryAbility()) return;
    // Curveball: at range, and especially when there's something between us. (Smart: not while the ball is doing something useful.)
    if (isReady(me, 'ability2') && !me.prevButtons.ability2 && d > 180 && d < 780 && (!this.smart || (!ball?.armed && !homing && (!keep || !c.los)))) input.buttons.ability2 = true;
    // Throw the bat when they're a bit too far to hit. (Smart: not when we need it for the ball.)
    else if (canSwing && (!this.smart || (!coming && !keep)) && c.los && d > reach + 40 && d < s.bat.throwDistance + 30) this.script = this.batHold(tuning, skill.leadFactor);
  }

  /** Walk to the far side of the ball, so that hitting it sends it at the enemy. */
  private getBehind(ball: { x: number; y: number }, enemy: Fighter, me: Fighter, input: PlayerInput): void {
    const l = dist(ball.x, ball.y, enemy.x, enemy.y) || 1;
    const dx = ball.x - ((enemy.x - ball.x) / l) * 45 - me.x;
    const dy = ball.y - ((enemy.y - ball.y) / l) * 45 - me.y;
    const far = Math.hypot(dx, dy);
    if (far < 25) return;
    input.moveX = dx / far;
    input.moveY = dy / far;
  }

  /** Click: swing the bat, leading them for a ball flying at `speed` (0 = just hit them). */
  private tapSwing(speed: number, lead: number): ScriptStep[] {
    const aim = (i: PlayerInput, me: Fighter, enemy: Fighter) => this.aimAhead(i, me, enemy, speed, lead);
    let t = 0;
    return [
      (i, me, enemy) => {
        aim(i, me, enemy);
        i.buttons.primary = true;
        return ++t >= 3;
      },
      aim,
      aim,
    ];
  }

  /** Hold the bat back, then let go: throw it. */
  private batHold(tuning: Tuning, lead: number): ScriptStep[] {
    const b = tuning.slugger.bat;
    const until = b.holdTime + 0.03 + this.rng() * 0.1;
    let t = 0;
    return [
      (i, me, enemy) => {
        this.aimAhead(i, me, enemy, b.throwSpeed, lead);
        i.buttons.primary = true;
        t += 1 / 60;
        return t >= until;
      },
      (i, me, enemy) => this.aimAhead(i, me, enemy, b.throwSpeed, lead),
    ];
  }

  /** Aim at where they'll be when something flying at `speed` gets there. */
  private aimAhead(i: PlayerInput, me: Fighter, enemy: Fighter, speed: number, lead: number): void {
    const old = this.memory[0] ?? enemy;
    const time = speed ? (dist(me.x, me.y, enemy.x, enemy.y) / speed) * lead : 0;
    i.aimX = old.x + old.vx * time;
    i.aimY = old.y + old.vy * time;
    i.moveX = this.keyX;
    i.moveY = this.keyY;
  }

  /** Always on top of them: step in, punch, and wind up the big one while they can't get away. */
  private playBoxer(c: Ctx): void {
    const { me, enemy, d, input, tuning } = c;
    const b = tuning.boxer;
    const v = me.vars;
    const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
    const gap = d - me.radius - enemy.radius;
    const caged = v.fists > 0;
    if (caged) {
      // One punch per click, about as fast as a person clicks.
      this.clickAcc = Math.min(1.5, this.clickAcc + (3 + c.skill.clickRate * 0.5) * c.dt * (0.5 + this.rng()));
      if (gap < b.punch.range * 0.9 && this.clickAcc >= 1 && !me.prevButtons.primary) {
        input.buttons.primary = true;
        this.clickAcc -= 1;
      }
    } else if (d < b.spring.range * 0.8 && this.canShoot(c)) input.buttons.primary = true;

    // About to be hit: back out if he can, otherwise dash.
    if (c.threat && v.outT > 0 && !me.prevButtons.secondary && d < 200) return void (input.buttons.secondary = true);
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Haymaker: next to them, best with ropes behind them or while they can't move.
    if (ready('ability1') && gap < b.haymaker.range && enemy.invulnT <= 0 && (caged || enemy.stunT > 0.25 || c.tryAbility())) {
      let t = 0;
      const until = b.haymaker.windup + 0.05 + this.rng() * (enemy.stunT > 0.25 ? 0.1 : 0.45);
      this.script = [
        (i, _me, foe) => {
          i.buttons.ability1 = true;
          [i.aimX, i.aimY] = [foe.x, foe.y];
          return (t += c.dt) >= until && dist(me.x, me.y, foe.x, foe.y) < me.radius + foe.radius + b.haymaker.range;
        },
        (i, _me, foe) => { [i.aimX, i.aimY] = [foe.x, foe.y]; },
      ];
      return;
    }
    // Getting there.
    if (ready('secondary') && !(v.outT > 0) && c.los && d > 130 && (caged || ready('ability2') || this.rng() < c.dt) && d < b.stepIn.distance + 40 && enemy.invulnT <= 0 && this.off < 60 && (caged || c.tryAbility())) return void (input.buttons.secondary = true);
    if (gap > 150 && isReady(me, 'mobility') && this.rng() < (this.smart ? 2 : 0.8) * c.dt) {
      [input.moveX, input.moveY] = [(enemy.x - me.x) / d, (enemy.y - me.y) / d];
      input.buttons.mobility = true;
    }
    const n = b.ring;
    if (ready('ability2') && !caged && enemy.invulnT <= 0 && d < n.half * (this.smart ? 0.75 : 1.2) + n.reach && c.tryAbility()) input.buttons.ability2 = true;
  }

  private playFencer(c: Ctx): void {
    const { me, enemy, d, input, tuning, skill } = c;
    const l = tuning.fencer.lunge;
    if (d < tuning.fencer.cut.edgeRange * 0.9 && this.canShoot(c)) input.buttons.primary = true;

    // About to be hit: hop out of the way, as late as it dares (that charges the next lunge). Otherwise dash.
    if (c.threat && isReady(me, 'ability1') && !me.prevButtons.ability1) {
      input.moveX = c.threat.sideX;
      input.moveY = c.threat.sideY;
      input.buttons.ability1 = !this.smart || c.threat.time < 0.2;
      return;
    }
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Lunge: at someone with the dagger in them, or who can't move; otherwise now and then, when they're close enough.
    const open = enemy.vars.daggerT > 0.3 || enemy.stunT > 0.3 || enemy.vars.recoverT > 0.3 || me.vars.riposteT > 0;
    const reach = enemy.vars.daggerT > 0.3 ? 900 : l.maxRange * 0.9;
    if (isReady(me, 'secondary') && !me.prevButtons.secondary && c.los && d < reach && enemy.invulnT <= 0 && (open || (!this.smart && c.tryAbility()) || (d < 330 && c.tryAbility()))) {
      this.script = this.chargeLunge(tuning, skill.leadFactor, d, enemy.vars.daggerT > 0);
      return;
    }
    // Dagger, when a lunge can follow it.
    if (isReady(me, 'ability2') && !me.prevButtons.ability2 && c.los && d < 650 && enemy.invulnT <= 0 && this.off < 60 && me.cooldowns.secondary < 0.4 && c.tryAbility()) {
      this.aimAhead(input, me, enemy, tuning.fencer.dagger.speed, skill.leadFactor);
      input.buttons.ability2 = true;
    }
  }

  /** Hold the lunge until it's long enough to get there (or full, if they can't get away), then let go. */
  private chargeLunge(tuning: Tuning, lead: number, d: number, full: boolean): ScriptStep[] {
    const l = tuning.fencer.lunge;
    const far = clamp((d + 50 - l.minRange) / (l.maxRange - l.minRange), 0.25, 1);
    let until = (full ? 1 : far) * l.chargeTime + 0.02 + this.rng() * 0.1;
    let t = 0;
    // Sometimes a feint first, and then a moment to see what they do.
    const feintAt = this.smart && d > 170 && this.rng() < 0.4 ? until : 0;
    if (feintAt) until += 0.25;
    return [
      (i, me, enemy) => {
        this.aimAhead(i, me, enemy, l.speed, lead);
        i.buttons.secondary = true;
        if (feintAt && t < feintAt && t + 1 / 60 >= feintAt) i.buttons.primary = true;
        t += 1 / 60;
        return t >= until && enemy.invulnT <= 0;
      },
      (i, me, enemy) => this.aimAhead(i, me, enemy, l.speed, lead),
    ];
  }

  private playDealer(c: Ctx): void {
    const { world, me, enemy, d, input, tuning, skill } = c;
    const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
    const aces = enemy.vars.flushT > 0 ? FLUSH : (enemy.vars.aces ?? 0);
    if (d < tuning.dealer.ace.range && this.canShoot(c)) input.buttons.primary = true;
    if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Four at once: to finish a flush, or when they're close enough for most of them to hit.
    const held = enemy.vars.pinnedT > 0.1 || enemy.stunT > 0.1;
    if (ready('secondary') && c.los && d < 480 && enemy.invulnT <= 0 && aces < FLUSH && this.off < 50 && (held || (aces >= 1 && (this.smart || c.tryAbility())))) input.buttons.secondary = true;

    // Call the cards back when enough of them would come through the enemy.
    if (ready('ability1') && aces < FLUSH) {
      const through = world.zones.filter((z) => z.kind === FLOOR_CARD && z.ownerId === me.id && distToSegment(enemy.x, enemy.y, z.x, z.y, me.x, me.y) < enemy.radius + 25).length;
      if (through >= (this.smart ? Math.min(2, FLUSH - aces) : 1) && c.tryAbility()) input.buttons.ability1 = true;
    }

    // The hole card: where they're walking.
    if (ready('ability2') && d < 620 && c.tryAbility()) {
      const t = 0.6 * skill.leadFactor;
      this.script = placeAt('ability2', { x: c.seen.x + enemy.vx * t, y: c.seen.y + enemy.vy * t });
    }
  }

  private playShinobi(c: Ctx): void {
    const { me, enemy, d, input, tuning, threat } = c;
    const n = tuning.shinobi;
    const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
    if (me.vars.vanishT > 0) {
      // Come back right next to them, on the side they aren't looking.
      input.aimX = enemy.x - Math.cos(enemy.aimAngle) * 110;
      input.aimY = enemy.y - Math.sin(enemy.aimAngle) * 110;
      return;
    }
    if (me.vars.bladeT > 0) return; // (it keeps aiming at them)
    if (d < n.shuriken.range * 0.85 && this.canShoot(c)) input.buttons.primary = true;

    // Something is coming: sword or dash. A full volley is worth the sword.
    if (threat && ready('ability2') && (enemy.classId !== 'refractor' || !enemy.vars.rayOn)) {
      input.buttons.ability2 = true;
      return;
    }
    if (threat && isReady(me, 'mobility')) input.buttons.mobility = true;

    // Close enough for the sickle. (That's what the smoke was for, so it doesn't think about it for long.)
    if (ready('secondary') && c.los && d < n.kusarigama.reach && enemy.invulnT <= 0 && this.rng() < (this.smart ? 12 : 5) * c.dt) {
      input.buttons.secondary = true;
      return;
    }
    // Smoke: in when the sickle can follow, out when it's going badly.
    const losing = me.hp < me.maxHp * 0.3 && d < 220;
    if (ready('ability1') && d > 200 && d < n.smoke.range + 60 && !losing && me.cooldowns.secondary < 0.5 && c.tryAbility()) input.buttons.ability1 = true;
  }

  private playShifter(c: Ctx): void {
    const { world, me, enemy, d, input, tuning, threat } = c;
    const s = tuning.shifter;
    const v = me.vars;
    const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
    const gap = d - me.radius - enemy.radius;
    const animal = v.animal ?? PANDA;
    const back = (of: number, slot: ActionName) => (v[`ready${of}${slot}`] ?? 0) <= world.time; // is that animal's ability ready?
    const weak = me.hp < me.maxHp * 0.4;
    if (v.leapT > 0 || v.coilT > 0 || v.digT > 0) return;
    const poisoned = enemy.vars.venomT > 0.5 && enemy.vars.venomBy === me.id;
    const hole = world.zones.find((z) => z.kind === HOLE && z.ownerId === me.id);
    const atHole = !!hole && dist(hole.x, hole.y, me.x, me.y) < hole.radius + s.cobra.coil.holeReach * 0.8;
    if (v.rollingT > 0) {
      // Fast enough: out of the roll as the Gorilla, with a big leap. Otherwise bend it into them, or towards some bamboo if it needs the health.
      if (this.smart && !weak && !poisoned && ready('ability2') && d > 200 && v.rollV > s.panda.roll.speed * 1.4 && back(GORILLA, 'ability1')) return void (input.buttons.ability2 = true);
      const food = me.hp < me.maxHp * 0.6 ? world.placeables.find((p) => p.kind === BAMBOO && p.ownerId === me.id) : undefined;
      const to = food ?? enemy;
      [input.moveX, input.moveY] = [Math.sign(Math.round((to.x - me.x) / 60)), Math.sign(Math.round((to.y - me.y) / 60))];
      return;
    }

    const caught = enemy.stunT > 0.35;
    if (ready('ability2') && !busyShifting(me)) {
      // On to the next one when this one has done its part.
      const done =
        animal === PANDA ? !weak && !poisoned && !ready('secondary') && back(GORILLA, 'ability1')
        : animal === GORILLA ? (atHole && back(COBRA, 'secondary')) || (!ready('secondary') && !ready('ability1'))
        : (poisoned && back(PANDA, 'secondary')) || (!ready('secondary') && (weak || d < 280 || d > 520));
      if (done && (this.smart || caught || c.tryAbility())) return void (input.buttons.ability2 = true);
    }

    if (animal === GORILLA) {
      if (gap < s.gorilla.swing.range && this.trigger(c)) input.buttons.primary = true;
      if (ready('secondary') && c.los && d < s.gorilla.clap.range * 0.85 && (caught || c.tryAbility())) {
        let t = 0;
        const until = s.gorilla.clap.windup + 0.04 + this.rng() * 0.15;
        this.script = [(i, _me, foe) => { i.buttons.secondary = true; i.aimX = foe.x; i.aimY = foe.y; return (t += c.dt) >= until; }, (i, _me, foe) => { i.aimX = foe.x; i.aimY = foe.y; }];
        return;
      }
      if (ready('ability1') && d > 220 && c.tryAbility()) {
        input.aimX = c.seen.x + enemy.vx * s.gorilla.leap.time * 0.5;
        input.aimY = c.seen.y + enemy.vy * s.gorilla.leap.time * 0.5;
        input.buttons.ability1 = true;
      }
    } else if (animal === PANDA) {
      if (d < s.panda.dart.range * 0.9 && this.canShoot(c)) input.buttons.primary = true;
      if (ready('secondary') && (poisoned || ((me.hp < me.maxHp * 0.75 || d < 200) && c.tryAbility()))) input.buttons.secondary = true;
      if (ready('ability1') && d > 200 && c.tryAbility()) {
        const a = Math.atan2(enemy.y - me.y, enemy.x - me.x) + (this.rng() - 0.5);
        this.script = placeAt('ability1', { x: me.x + Math.cos(a) * 130, y: me.y + Math.sin(a) * 130 });
        return;
      }
    } else {
      if (gap < s.cobra.bite.range && this.trigger(c)) input.buttons.primary = true;
      if (ready('secondary') && atHole && d < s.cobra.coil.digRange && enemy.invulnT <= 0) {
        const t = d / s.cobra.coil.digSpeed;
        [input.aimX, input.aimY] = [c.seen.x + enemy.vx * t * 0.7, c.seen.y + enemy.vy * t * 0.7];
        input.buttons.secondary = true;
      } else if (ready('secondary') && c.los && d < s.cobra.coil.distance && enemy.invulnT <= 0 && !caught && this.off < 60 && c.tryAbility()) input.buttons.secondary = true;
      if (ready('ability1') && (threat || me.pullById > 0) && (me.pullById > 0 || c.tryAbility() || this.smart)) return void (input.buttons.ability1 = true);
    }
    if (threat && isReady(me, 'mobility')) input.buttons.mobility = true;
  }

  private playFrog(c: Ctx): void {
    const { me, enemy, d, input, tuning, threat } = c;
    const fr = tuning.frog;
    const slime = me.vars.slime ?? fr.slime.pool;
    const reach = me.radius + fr.tongue.range + enemy.radius;
    // Tongue when they're in reach (one lash per click: let go while it cools down).
    if (d < reach && isReady(me, 'primary')) input.buttons.primary = true;
    // Belch: hold for a random time when they're out of tongue reach.
    this.belchT -= c.dt;
    if (this.belchT > 0) input.buttons.secondary = true;
    else if (isReady(me, 'secondary') && d > reach && d < 750 && slime > 25 && this.rng() < 2 * c.dt) this.belchT = 0.2 + this.rng() * 0.8;
    // Swallow incoming shots; spit the glob back when there is something stored.
    if (me.vars.stored > 0 && !(me.vars.mouthT > 0) && d < 700) input.buttons.ability2 = !me.prevButtons.ability2; // tap (a fresh press) to spit
    else if (threat && isReady(me, 'ability2') && !(me.vars.mouthT > 0)) input.buttons.ability2 = true;
    else if (threat && isReady(me, 'mobility')) {
      input.moveX = threat.sideX; // hop sideways out of the shot's path
      input.moveY = threat.sideY;
      input.buttons.mobility = true;
    }
    // Close the gap: hop at them when just out of tongue reach.
    if (!threat && d > reach && d < reach + fr.hop.distance && isReady(me, 'mobility') && c.tryAbility()) {
      input.moveX = (enemy.x - me.x) / d;
      input.moveY = (enemy.y - me.y) / d;
      input.buttons.mobility = true;
    }
    // Acid Goop: glide in when far away with slime to spare; stop once in reach.
    if (!me.vars.goopOn && slime > 50 && d > 320 && isReady(me, 'ability1')) input.buttons.ability1 = true;
    else if (me.vars.goopOn && (slime < 20 || d < reach)) input.buttons.ability1 = true;
    if (me.vars.goopOn) {
      const len = Math.hypot(input.moveX, input.moveY) || 1;
      input.moveX /= len; // glide at full tilt
      input.moveY /= len;
    }
  }

  // ------------------------------------------------------------- helpers ----

  /** Make a yes/no decision once per id, then stick to it. */
  private decide(memory: Map<number, boolean>, id: number, chance: number): boolean {
    let yes = memory.get(id);
    if (yes === undefined) {
      yes = this.rng() < chance;
      memory.set(id, yes);
      if (memory.size > 200) memory.delete(memory.keys().next().value!);
    }
    return yes;
  }

  /**
   * The dangerous thing that will pass closest to us soon, if it would hit:
   * enemy shots, and (with avoidHazards) flung furniture, rolling tumbleweeds,
   * a charging horse and a Mind Ray that's on us.
   */
  private findThreat(world: World, tuning: Tuning, me: Fighter, enemy: Fighter, skill: Skill): Threat | null {
    const movers: { id: number; x: number; y: number; vx: number; vy: number; r: number }[] = [];
    for (const p of world.projectiles) {
      if (sameTeam(world, p.ownerId, me.id)) continue;
      movers.push({ id: p.id, x: p.x, y: p.y, vx: p.vx, vy: p.vy, r: tuning.player.projectileHitRadius + p.radius * tuning.projectiles.hitboxScale - me.radius });
    }
    if (skill.avoidHazards >= 1) {
      for (const o of world.objects) {
        if (sameTeam(world, o.ownerId, me.id) || (!o.armed && o.kind !== 'sheriff_bramble')) continue;
        if (Math.hypot(o.vx, o.vy) < 150) continue;
        movers.push({ id: o.id, x: o.x, y: o.y, vx: o.vx, vy: o.vy, r: o.radius });
      }
      if (enemy.vars.mountT > 0) {
        const hs = tuning.sheriff.horse.speed;
        movers.push({ id: -enemy.id, x: enemy.x, y: enemy.y, vx: enemy.vars.mountDX * hs, vy: enemy.vars.mountDY * hs, r: enemy.radius });
      }
    }

    // Forget things that no longer exist.
    for (const id of this.firstSeen.keys()) if (!movers.some((m) => m.id === id) && id !== BEAM_ID && !world.zones.some((z) => -z.id - 10 === id)) {
      this.firstSeen.delete(id);
      this.headings.delete(id);
    }

    let best: Threat | null = null;
    for (const m of movers) {
      // Reaction time: ignored until the bot has 'seen' it for long enough.
      // After a bounce it starts over: nobody reads a ricochet instantly.
      const heading = Math.atan2(m.vy, m.vx);
      if (!this.firstSeen.has(m.id) || Math.abs(angleDiff(heading, this.headings.get(m.id) ?? heading)) > 0.3) this.firstSeen.set(m.id, world.time);
      this.headings.set(m.id, heading);
      if (world.time - this.firstSeen.get(m.id)! < skill.reactionTime) continue;
      const speed2 = m.vx * m.vx + m.vy * m.vy;
      if (speed2 < 1) continue;
      const rx = me.x - m.x;
      const ry = me.y - m.y;
      const t = (rx * m.vx + ry * m.vy) / speed2; // time of closest approach
      if (t <= 0 || t > 0.7) continue;
      const cx = m.x + m.vx * t - me.x;
      const cy = m.y + m.vy * t - me.y;
      if (Math.hypot(cx, cy) > me.radius + m.r + 18) continue;
      if (best && best.time <= t) continue;
      // Step sideways, away from where it will pass.
      const sp = Math.sqrt(speed2);
      let sx = -m.vy / sp;
      let sy = m.vx / sp;
      if (sx * cx + sy * cy > 0) {
        sx = -sx;
        sy = -sy;
      }
      // Now and then it reads the shot wrong and steps the wrong way.
      if (this.decide(this.misreads, m.id, (1 - skill.dodgeChance) * 0.35)) {
        sx = -sx;
        sy = -sy;
      }
      best = { id: m.id, time: t, ...this.safeSide(tuning, me, sx, sy) };
    }

    // A train is coming down rails we're standing on: get off them, whatever else is going on.
    if (skill.avoidHazards >= 1) {
      for (const z of world.zones) {
        const eta = sameTeam(world, z.ownerId, me.id) ? Infinity : trainArrival(z, tuning, me);
        const id = -z.id - 10;
        if (eta === Infinity) {
          this.firstSeen.delete(id);
          continue;
        }
        if (!this.firstSeen.has(id)) this.firstSeen.set(id, world.time);
        if (world.time - this.firstSeen.get(id)! < skill.reactionTime + 0.1 || (best && best.time < eta - 0.3)) continue;
        const on = closestOnSegment(me.x, me.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
        const along = norm((z.x2 ?? z.x) - z.x, (z.y2 ?? z.y) - z.y);
        const s = (me.x - on.x) * -along.y + (me.y - on.y) * along.x >= 0 ? 1 : -1;
        best = { id, time: eta, ...this.safeSide(tuning, me, -along.y * s, along.x * s) };
      }
    }

    // A Fencer is drawing back and we're standing in the lane.
    const lane = enemy.vars.lungeT > 0 ? lungePlan(world, tuning, enemy, enemy.aimAngle) : null;
    if (!best && lane && skill.avoidHazards >= 1) {
      const [lx, ly] = [Math.cos(lane.angle), Math.sin(lane.angle)];
      const wide = distToSegment(me.x, me.y, enemy.x, enemy.y, enemy.x + lx * lane.reach, enemy.y + ly * lane.reach) < me.radius * 2 + 20;
      if (wide && enemy.vars.lungeT > skill.reactionTime + 0.1) {
        const s = (me.x - enemy.x) * -ly + (me.y - enemy.y) * lx >= 0 ? 1 : -1;
        best = { id: LANE_ID - Math.floor(world.time), time: 0.25, ...this.safeSide(tuning, me, -ly * s, lx * s) };
      }
    }

    // The Mind Ray is a beam, not a projectile: step out of it sideways.
    if (!best && skill.avoidHazards >= 1 && enemy.vars.rayOn && traceRay(world, tuning, enemy, enemy.aimAngle).hitFighterId === me.id) {
      if (!this.firstSeen.has(BEAM_ID)) this.firstSeen.set(BEAM_ID, world.time);
      if (world.time - this.firstSeen.get(BEAM_ID)! >= skill.reactionTime) {
        const a = enemy.aimAngle;
        best = { id: BEAM_ID - Math.floor(world.time), time: 0.2, ...this.safeSide(tuning, me, -Math.sin(a) * this.strafeSign(), Math.cos(a) * this.strafeSign()) };
      }
    } else if (!enemy.vars.rayOn) this.firstSeen.delete(BEAM_ID);
    return best;
  }

  private strafeSign(): number {
    return this.strafeDir === 0 ? 1 : this.strafeDir;
  }

  /** Dodge direction, flipped if it would run us into the arena wall. */
  private safeSide(tuning: Tuning, me: Fighter, sx: number, sy: number): { sideX: number; sideY: number } {
    if (!inArena(tuning, me.x + sx * 120, me.y + sy * 120, 30)) return { sideX: -sx, sideY: -sy };
    return { sideX: sx, sideY: sy };
  }
}

/** Abilities that take more than one press, so the network can't just press them. */
const NOT_INSTANT = new Set(['buildersecondary', 'refractorability1', 'builderability1', 'refractorsecondary', 'boxersecondary', 'boxerability1', 'boxerability2', 'frogsecondary', 'conductorability1', 'builderability2', 'sluggerability2', 'sluggersecondary', 'fencersecondary', 'dealerability2', 'shiftersecondary', 'shifterability1', 'shifterability2']);

/** Seconds until an enemy train gets to us (Infinity = it won't hit us). */
function trainArrival(z: Zone, tuning: Tuning, me: Fighter): number {
  if (z.kind !== 'conductor_track' || !trainOn(z)) return Infinity;
  const t = tuning.conductor.train;
  if (distToZone(z, me.x, me.y) > t.halfWidth + me.radius + 14) return Infinity;
  const len = trackLength(z) || 1;
  const along = ((me.x - z.x) * ((z.x2 ?? z.x) - z.x) + (me.y - z.y) * ((z.y2 ?? z.y) - z.y)) / len;
  if (z.vars!.head - t.length > along + me.radius) return Infinity; // gone past
  return Math.max(0, z.vars!.warnT) + Math.max(0, along - z.vars!.head) / t.speed;
}

const BEAM_ID = -1_000_000; // threat id used for an enemy Mind Ray
const LANE_ID = -2_000_000; // ...and for a Fencer's lunge

/** Do-nothing ticks in a script. */
function wait(n: number): ScriptStep[] {
  return Array.from({ length: n }, () => () => {});
}

/** Move the crosshair to a spot, and wait until it's (about) there. */
function point(p: Point, close = 25): ScriptStep {
  const { x, y } = p;
  return (i, _m, _e, hand) => {
    i.aimX = x;
    i.aimY = y;
    return dist(hand.x, hand.y, x, y) < close;
  };
}

/** Aim at a spot, hold the ability's button there for a moment, let go: something is placed. */
function placeAt(slot: 'ability1' | 'ability2', at: Point): ScriptStep[] {
  const press: ScriptStep = (i) => {
    i.aimX = at.x;
    i.aimY = at.y;
    i.buttons[slot] = true;
  };
  return [point(at, 40), press, press, press, press, press, press, (i) => { i.aimX = at.x; i.aimY = at.y; }];
}

/** Hold an ability's button for a bit (so the other player sees the preview), then let go. */
function hold(slot: 'ability1' | 'ability2', seconds: number): ScriptStep[] {
  let t = 0;
  return [
    (i) => {
      i.buttons[slot] = true;
      t += 1 / 60;
      return t >= seconds;
    },
    () => {},
  ];
}

/** The steps for dragging out a wall or mirror (enter placing mode, drag A -> B by hand, let go). */
function dragPlace(slot: 'ability1', ax: number, ay: number, bx: number, by: number): ScriptStep[] {
  return [
    (i) => {
      i.aimX = ax;
      i.aimY = ay;
      i.buttons[slot] = true;
    },
    point({ x: ax, y: ay }, 35),
    (i, _m, _e, hand) => {
      i.aimX = bx;
      i.aimY = by;
      i.buttons.primary = true;
      return dist(hand.x, hand.y, bx, by) < 30;
    },
    (i) => {
      i.aimX = bx;
      i.aimY = by;
    },
    (i, m) => {
      if (m.placing) i.buttons[slot] = true; // leave placing mode (also if the spot was blocked)
    },
    () => {},
  ];
}

/** A segment across the line from `a` towards `b`, `ahead` units out from `a`, `half` long each way (optionally tilted). */
function wallAcross(a: { x: number; y: number }, b: { x: number; y: number }, ahead: number, half: number, tilt = 0) {
  const d = dist(a.x, a.y, b.x, b.y) || 1;
  const mx = a.x + ((b.x - a.x) / d) * ahead;
  const my = a.y + ((b.y - a.y) / d) * ahead;
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2 + tilt;
  return { ax: mx + Math.cos(ang) * half, ay: my + Math.sin(ang) * half, bx: mx - Math.cos(ang) * half, by: my - Math.sin(ang) * half };
}

/**
 * A mirror off to one side of the line between us, angled so a shot from `me` that hits
 * its middle bounces straight at `enemy` (its surface faces halfway between the two).
 */
function bankMirror(me: Point, enemy: Point, side: number, half: number, error: number) {
  const d = dist(me.x, me.y, enemy.x, enemy.y) || 1;
  const px = (-(enemy.y - me.y) / d) * side;
  const py = ((enemy.x - me.x) / d) * side;
  const off = clamp(d * 0.45, 120, 220);
  const mx = (me.x + enemy.x) / 2 + px * off;
  const my = (me.y + enemy.y) / 2 + py * off;
  const u1 = norm(me.x - mx, me.y - my);
  const u2 = norm(enemy.x - mx, enemy.y - my);
  const n = norm(u1.x + u2.x, u1.y + u2.y); // the mirror's surface faces this way
  if (!Number.isFinite(n.x)) return null;
  const turn = Math.atan2(n.x, -n.y) + error; // along the mirror (never quite the right angle)
  const dx = Math.cos(turn);
  const dy = Math.sin(turn);
  return { ax: mx + dx * half, ay: my + dy * half, bx: mx - dx * half, by: my - dy * half };
}

/**
 * A shot off one of our mirrors that bounces into the enemy: aim at the enemy's
 * reflection in the mirror. Returns the aim point, or null if no mirror works.
 */
function findBankShot(world: World, me: Point, enemy: Point, mirrors: Placeable[]): { x: number; y: number } | null {
  for (const m of mirrors) {
    if (m.shape !== 'segment') continue;
    // Both of us have to be on the mirror's shiny side... well, the same side.
    if (!sameSide(m, me.x, me.y, enemy.x, enemy.y)) continue;
    const img = reflectPoint(m, enemy.x, enemy.y);
    const t = segmentIntersect(me.x, me.y, img.x, img.y, m.x1, m.y1, m.x2, m.y2);
    if (t < 0) continue;
    const hx = me.x + (img.x - me.x) * t;
    const hy = me.y + (img.y - me.y) * t;
    // Keep away from the very ends of the mirror.
    if (Math.min(dist(hx, hy, m.x1, m.y1), dist(hx, hy, m.x2, m.y2)) < 12) continue;
    // Pull the two legs back from the mirror a little so the mirror itself doesn't count as "in the way".
    const back = norm(me.x - hx, me.y - hy);
    const out = norm(enemy.x - hx, enemy.y - hy);
    if (lineBlocked(world, me.x, me.y, hx + back.x * 16, hy + back.y * 16)) continue;
    if (lineBlocked(world, hx + out.x * 16, hy + out.y * 16, enemy.x, enemy.y)) continue;
    return { x: hx, y: hy };
  }
  return null;
}

/** Is the straight line A -> B blocked by a structure or a physics object? */
function lineBlocked(world: World, ax: number, ay: number, bx: number, by: number, pad = 6, ignore?: Placeable): boolean {
  for (const p of world.placeables) if (p !== ignore && !isPhased(world, p) && pathHits(p, ax, ay, bx, by, pad) >= 0) return true;
  for (const o of world.objects) if (!o.kind.startsWith('slugger_') && segmentCircle(ax, ay, bx, by, o.x, o.y, o.radius + pad) >= 0) return true; // (a baseball isn't cover)
  return false;
}

/** Is everything on the straight line between us the enemy's (breakable for us), and is there something? */
function onlyEnemyInTheWay(world: World, me: Fighter, enemy: Fighter): boolean {
  let any = false;
  for (const p of world.placeables) {
    if (pathHits(p, me.x, me.y, enemy.x, enemy.y, 6) < 0) continue;
    if (sameTeam(world, p.ownerId, me.id)) return false;
    any = true;
  }
  for (const o of world.objects) {
    if (segmentCircle(me.x, me.y, enemy.x, enemy.y, o.x, o.y, o.radius + 6) < 0) continue;
    if (sameTeam(world, o.ownerId, me.id)) return false;
    any = true;
  }
  return any;
}

/** A push away from nearby enemy tumbleweeds, slime, hole cards and rails with a train coming. */
function hazardPush(world: World, me: Fighter, trackFear: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  const away = (hx: number, hy: number, reach: number, strength: number) => {
    const d = dist(me.x, me.y, hx, hy);
    if (d >= reach || d < 0.01) return;
    const k = (1 - d / reach) * strength;
    x += ((me.x - hx) / d) * k;
    y += ((me.y - hy) / d) * k;
  };
  for (const o of world.objects) if (o.kind === 'sheriff_bramble' && !sameTeam(world, o.ownerId, me.id)) away(o.x, o.y, o.radius + me.radius + 90, 2);
  for (const z of world.zones) {
    if (z.kind === PIT || z.ownerId === 0) {
      away(z.x, z.y, z.radius + me.radius + 60, 3); // a pit, or something about to come up
      continue;
    }
    if (sameTeam(world, z.ownerId, me.id) || z.kind === FLOOR_CARD) continue; // (aces that missed are harmless)
    if (z.kind !== 'conductor_track') away(z.x, z.y, z.radius + me.radius + 20, 1.5);
    else if (trainOn(z)) {
      const on = closestOnSegment(me.x, me.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
      away(on.x, on.y, trackFear + me.radius, 3);
    }
  }
  return { x, y };
}

/** Seconds until a shot at `speed` from me would meet the target, if they keep moving the same way. */
function interceptTime(me: Point, target: Point & { vx: number; vy: number }, speed: number): number {
  if (!Number.isFinite(speed)) return 0; // instant (a beam)
  const rx = target.x - me.x;
  const ry = target.y - me.y;
  const a = target.vx * target.vx + target.vy * target.vy - speed * speed;
  const b = 2 * (rx * target.vx + ry * target.vy);
  const c = rx * rx + ry * ry;
  const fallback = Math.sqrt(c) / speed;
  if (Math.abs(a) < 1e-6) return b < 0 ? -c / b : fallback;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return fallback;
  const s = Math.sqrt(disc);
  const t1 = (-b - s) / (2 * a);
  const t2 = (-b + s) / (2 * a);
  const t = Math.min(t1 > 0 ? t1 : Infinity, t2 > 0 ? t2 : Infinity);
  return Number.isFinite(t) ? Math.min(t, 2) : fallback;
}

function norm(x: number, y: number): { x: number; y: number } {
  const l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
}

function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

function inArena(t: Tuning, x: number, y: number, margin: number): boolean {
  const s = t.world.arenaSize;
  return x >= margin && y >= margin && x <= s - margin && y <= s - margin;
}

/** Which side of a segment structure's line a point is on (+ or -). */
function sideOf(p: Placeable, x: number, y: number): number {
  return (p.x2 - p.x1) * (y - p.y1) - (p.y2 - p.y1) * (x - p.x1);
}

function sameSide(p: Placeable, ax: number, ay: number, bx: number, by: number): boolean {
  return sideOf(p, ax, ay) * sideOf(p, bx, by) > 0;
}

function oppositeSides(p: Placeable, ax: number, ay: number, bx: number, by: number): boolean {
  return p.shape === 'segment' && sideOf(p, ax, ay) * sideOf(p, bx, by) < 0;
}

/** A point mirrored across a segment structure's line. */
function reflectPoint(p: Placeable, x: number, y: number): { x: number; y: number } {
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = ((x - p.x1) * dx + (y - p.y1) * dy) / len2;
  const fx = p.x1 + dx * t;
  const fy = p.y1 + dy * t;
  return { x: 2 * fx - x, y: 2 * fy - y };
}

function preferredRange({ classId, vars }: Fighter, t: Tuning): number {
  if (classId === 'shifter') return [t.bot.rangePanda, t.bot.rangeGorilla, t.bot.rangeCobra][vars.animal ?? 0];
  if (classId === 'boxer') return vars.fists ? 60 : t.bot.rangeBoxer;
  if (classId === 'fencer') return t.bot.rangeFencer;
  if (classId === 'dealer') return t.bot.rangeDealer;
  if (classId === 'shinobi') return t.bot.rangeShinobi;
  if (classId === 'sheriff') return t.bot.rangeSheriff;
  if (classId === 'builder') return t.bot.rangeBuilder;
  if (classId === 'frog') return t.bot.rangeFrog;
  if (classId === 'conductor') return t.bot.rangeConductor;
  if (classId === 'slugger') return t.bot.rangeSlugger;
  return t.bot.rangeRefractor;
}

/** How fast this fighter's main weapon flies right now (for leading shots). Infinity = instant. */
function weaponSpeed(f: Fighter, t: Tuning): number {
  if (f.classId === 'boxer') return f.vars.fists ? Infinity : t.boxer.spring.speed * 0.7; // (it slows down)
  if (f.classId === 'fencer') return t.fencer.cut.edgeSpeed * 0.8; // (it slows down)
  if (f.classId === 'dealer') return t.dealer.ace.speed;
  if (f.classId === 'shinobi') return t.shinobi.shuriken.speed;
  if (f.classId === 'shifter') return (f.vars.animal ?? PANDA) === PANDA ? t.shifter.panda.dart.speed : Infinity;
  if (f.classId === 'sheriff') return t.sheriff.gun.speed;
  if (f.classId === 'builder') return t.builder.nailgun.speed;
  if (f.classId === 'frog') return (t.frog.belch.minSpeed + t.frog.belch.maxSpeed) / 2;
  if (f.classId === 'conductor') return t.conductor.coal.speed;
  if (f.classId === 'slugger') return f.vars.gloveThrowT > 0 ? t.slugger.glove.throwSpeed : t.slugger.ball.hitSpeed;
  if (f.vars.rayOn) return Infinity;
  return t.refractor.shotgun.speed;
}
