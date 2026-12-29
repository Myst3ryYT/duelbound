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
 *  - kicks you when you get right up close, to stop your heavy moves, and to send back what you throw at it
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
 *
 * This file is the brain every bot shares. How each class is played: bot/plays.ts. Little helpers: bot/tools.ts.
 */
import type { Tuning } from '../config/tuning.ts';
import { isReady } from './abilities.ts';
import { type Advice, look, run, trainedNet } from './botNet.ts';
import { lungePlan } from './classes/fencer/lunge.ts';
import { traceRay } from './classes/refractor/ray.ts';
import { getObjectKind } from './classes/registry.ts';
import { winding } from './heavy.ts';
import { clamp, closestOnSegment, dist, distToSegment } from './math.ts';
import { PIT } from './stage.ts';
import { canHit, isDown, sameTeam } from './teams.ts';
import { nextThreat } from './threats.ts';
import { ACTIONS, type ActionName, type Fighter, type PlayerInput, type World, emptyInput, perButton } from './types.ts';
import { PLAYS } from './bot/plays.ts';
import { BEAM_ID, type Ctx, LANE_ID, NOT_INSTANT, type Point, type ScriptStep, type Skill, type Threat, angleDiff, hazardPush, inArena, interceptTime, lineBlocked, norm, onlyEnemyInTheWay, preferredRange, trainArrival, weaponSpeed } from './bot/tools.ts';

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

/** What a bot in a friendly match is like. */
export interface BotSetup {
  skill: BotDifficulty;
  plays: string; // a class id, or 'random'
}

/** The difficulties in menu order, with their names. */
export const BOT_DIFFICULTIES: { id: BotDifficulty; name: string }[] = [
  { id: 'easy', name: 'Easy' },
  { id: 'normal', name: 'Normal' },
  { id: 'hard', name: 'Hard' },
  { id: 'expert', name: 'Expert' },
  { id: 'insane', name: 'Insane' },
];






export class BotBrain {
  rng: () => number;
  private seq = 0;
  private strafeDir = 1;
  private strafeT = 0;
  smart = false; // playing smart right now? (re-rolled from skill.tactics)
  private hand: Point | null = null; // where its crosshair really is
  private handV: Point = { x: 0, y: 0 };
  private wobble: Point = { x: 0, y: 0 }; // a slowly drifting aim error
  private lastWant: Point = { x: 0, y: 0 };
  off = 0; // how far the crosshair was from where the bot wanted it, last tick
  memory: { x: number; y: number; vx: number; vy: number }[] = []; // where the enemy was, newest last
  private burstT = 0.5; // seconds left of this burst of shooting
  restT = 0; // then: seconds left of the break
  private panicT = 0; // rattled: seconds left of worse aim
  private hpWas = 0; // our HP, following the real value with a delay (to notice a big hit)
  bankT = 0; // seconds spent lining up the current ricochet
  bankErr = 0; // how far off its angle is (radians)
  bankErrT = 0;
  private counterDecisions = new Map<number, boolean>(); // heavy move or thing flying at us -> kick it?
  private counterSeen = new Map<number, number>(); // -> when the bot first saw it coming
  keyX = 0; // movement keys held right now
  keyY = 0;
  private keyT = 0;
  private pressedAt: Partial<Record<ActionName, number>> = {}; // when it last pressed each ability
  private readyT: Partial<Record<ActionName, number>> = {}; // how long each ability has been ready
  private scriptT = 0; // seconds spent on the current script step
  clickAcc = 0; // Sheriff: clicks "owed" at the bot's click rate
  rayT = 0; // Refractor: seconds left of the current beam burst
  belchT = 0; // Frog: seconds left of holding the belch
  private spot: { x: number; y: number } | null = null; // where it's walking to get a clear shot
  private spotT = 0;
  script: ScriptStep[] = [];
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
  gauss(): number {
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

    // ---- Kick what's coming, if it sees it in time and has the nerve ----
    if (this.counter(world, tuning, me, skill)) {
      input.buttons.kick = true;
      input.aimX = seen.x;
      input.aimY = seen.y;
      if (!me.placing) return input;
    }

    // ---- A planned multi-tick move (placing a structure, a combo) takes over ----
    const step = this.script[0];
    const fakes = winding(tuning, me) >= this.fake && !me.prevButtons.kick && !(me.vars.strikeT > 0);
    if (step && me.stunT <= 0 && !fakes) {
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
    PLAYS[me.classId]?.(this, c);
    this.maybeKick(c);
    this.maybeFake(c);
    if (ad) this.applyGates(ad, input, me, skill.brain, dt);
    // Don't mash: if a press did nothing, wait a moment before trying again.
    for (const slot of ACTIONS) {
      if (slot === 'primary' || !input.buttons[slot] || me.prevButtons[slot]) continue;
      if (world.time - (this.pressedAt[slot] ?? -9) < 0.5) input.buttons[slot] = false;
      else this.pressedAt[slot] = world.time;
    }
    return input;
  }

  /** Kick now, against something about to hit us? It has to have seen it coming, and only tries some of the time. A fake can fool it. */
  private counter(world: World, tuning: Tuning, me: Fighter, skill: Skill): boolean {
    if (me.stunT > 0 || me.placing || winding(tuning, me) > 0) return false;
    const cue = nextThreat(world, tuning, me, tuning.bot.counterLook);
    if (!cue) {
      this.counterSeen.clear(); // (a hammer is a new decision each time it goes up)
      this.counterDecisions.clear();
      return false;
    }
    if (!this.counterSeen.has(cue.id)) this.counterSeen.set(cue.id, world.time);
    if (me.prevButtons.kick || me.kickCd > 0) return false;
    if (world.time - this.counterSeen.get(cue.id)! < skill.reactionTime * 0.8 || cue.t > tuning.kick.catchTime * 0.5) return false;
    return this.decide(this.counterDecisions, cue.id, skill.counterChance);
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
    if (enemy.stunT > 0 || enemy.pullById === me.id || enemy.vars.reloading > 0) range = Math.min(range, b.pushRange);
    return range;
  }

  /** Kick (F) to get them away from us or stop what they're winding up, or to send something that's standing around at them. */
  private maybeKick(c: Ctx): void {
    const { me, enemy, d, input, tuning, world } = c;
    const k = tuning.kick;
    if (me.kickCd > 0 || me.prevButtons.kick || me.placing || winding(tuning, me) > 0) return;
    const loose = c.los && d > 160 && world.objects.some((o) => {
      const far = dist(o.x, o.y, me.x, me.y);
      if (!getObjectKind(o.kind)?.big || far > me.radius + k.range || Math.hypot(o.vx, o.vy) > k.standing) return false;
      return ((o.x - me.x) * (enemy.x - me.x) + (o.y - me.y) * (enemy.y - me.y)) / (far * d) > 0.75; // (roughly between us and them)
    });
    const close = enemy.invulnT <= 0 && d < me.radius + k.range + enemy.radius - 15 && (d < 130 || winding(tuning, enemy) > 0) && !(me.classId === 'builder' && isReady(me, 'secondary')); // (the hammer is better)
    if (!loose && !close) return;
    if (!this.decide(this.kickDecisions, Math.floor(world.time * 2), c.skill.kickChance)) return; // one decision every half second
    input.aimX = c.seen.x;
    input.aimY = c.seen.y;
    input.buttons.kick = true;
  }

  /** Good bots call off a heavy move now and then, to bait a kick (or a dash) out of you. */
  private maybeFake(c: Ctx): void {
    const { me, input, tuning } = c;
    const k = winding(tuning, me);
    if (!k) return void (this.fake = this.rng() < c.skill.counterChance * 0.35 ? 0.5 + this.rng() * 0.4 : 2);
    if (k < this.fake || me.prevButtons.kick || me.vars.strikeT > 0 || me.classId === 'refractor') return;
    this.fake = 2;
    this.script = [];
    input.buttons = perButton(false);
    input.buttons.kick = true;
  }
  private fake = 2; // how far into the wind-up it lets go of it (2 = it doesn't)

  /** May we spend a shot now? (Not into a wall, and not into a dodge roll when playing smart.) */
  canShoot(c: Ctx): boolean {
    if (!this.trigger(c)) return false;
    if (c.skill.lineOfSight >= 1 && !c.los && !onlyEnemyInTheWay(c.world, c.me, c.enemy)) return false; // (their stuff can be shot down)
    if (this.smart && c.enemy.invulnT > 0) return false;
    if (this.smart && c.enemy.vars.bladeT > 0) return false; // it would only come back
    return true;
  }

  /** Is it shooting right now (not on a break), with the crosshair about where it wants it? */
  trigger(c: Ctx): boolean {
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
