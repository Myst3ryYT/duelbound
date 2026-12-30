/**
 * How a bot plays each class: which weapon and ability to use now, and the combos.
 * `bot` = the brain (../bot.ts): its hands, its memory and its dice. `c` = everything about this tick.
 */
import type { Tuning } from '../../config/tuning.ts';
import { isReady } from '../abilities.ts';
import { hammerDanger } from '../classes/builder/hammer.ts';
import { ownTracks } from '../classes/conductor/track.ts';
import { trainOn } from '../classes/conductor/train.ts';
import { FLOOR_CARD, FLUSH } from '../classes/dealer/aces.ts';
import { BAMBOO, COBRA, GORILLA, HOLE, PANDA, busy as busyShifting } from '../classes/shifter/names.ts';
import { BALL, nextSpeed, ownBall } from '../classes/slugger/ball.ts';
import { curvePath } from '../classes/slugger/curveball.ts';
import { clamp, closestOnSegment, dist, distToSegment, stepTime } from '../math.ts';
import { canPlaceSegment, distanceTo, pathHits } from '../placeables.ts';
import { sameTeam } from '../teams.ts';
import type { ActionName, Fighter, PlayerInput, Zone } from '../types.ts';
import { distToZone } from '../zones.ts';
import type { BotBrain } from '../bot.ts';
import { type Ctx, type ScriptStep, angleDiff, bankMirror, dragPlace, findBankShot, hold, inArena, onlyEnemyInTheWay, oppositeSides, placeAt, point, wallAcross, wait } from './tools.ts';

function playSheriff(bot: BotBrain, c: Ctx): void {
  const { me, enemy, d, input, tuning, skill } = c;
  const g = tuning.sheriff;

  // On the horse: fire a burst whenever it's ready.
  if (me.vars.mountT > 0) {
    if (isReady(me, 'primary') && !me.prevButtons.primary && d < 750 && bot.canShoot(c)) input.buttons.primary = true;
    return;
  }

  // Revolver: one shot per click, so click at the bot's click rate (a fresh press each time).
  bot.clickAcc = Math.min(2, bot.clickAcc + skill.clickRate * c.dt * (0.4 + bot.rng() * 1.2));
  if (bot.clickAcc >= 1 && !me.prevButtons.primary && d < 750 && !(me.vars.reloading > 0) && bot.canShoot(c)) {
    input.buttons.primary = true;
    bot.clickAcc -= 1;
  }

  // Roll out of the way of a shot, or away from a Builder about to swing.
  const hammerNear = d < 220 && hammerDanger(c.world, tuning, enemy, me) !== null && bot.rng() < 0.15; // (it takes a moment to react)
  if ((c.threat || (bot.smart && hammerNear)) && isReady(me, 'mobility')) {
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
  if (lassoOk && bot.smart && isReady(me, 'ability1') && d > 220 && d < 600 && c.tryAbility()) {
    const ax = enemy.x;
    const ay = enemy.y;
    bot.script = [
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
  if (lassoOk && (!bot.smart || !isReady(enemy, 'mobility') || bot.rng() < 0.3)) input.buttons.secondary = true;
  // Tumbleweed: a roadblock in front of someone rushing in.
  else if (isReady(me, 'ability1') && d < 320) input.buttons.ability1 = true;
  // Horse: charge at them, or (smart, losing) ride away soaking up damage.
  else if (isReady(me, 'ability2')) {
    const escape = bot.smart && me.hp < me.maxHp * 0.3 && d < 400;
    if (escape) {
      const mid = tuning.world.arenaSize / 2;
      const to = { x: mid + (mid - enemy.x) * 0.5, y: mid + (mid - enemy.y) * 0.5 };
      bot.script = [point(to), (i) => { i.aimX = to.x; i.aimY = to.y; i.buttons.ability2 = true; }];
    } else if (d > 200 && d < 650) input.buttons.ability2 = true;
  }
}

function playBuilder(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning } = c;
  const bd = tuning.builder;
  const reach = me.radius + bd.hammer.range;
  const halfArc = (bd.hammer.arcDegrees * Math.PI) / 360;

  // Nail gun. Smart: only from close enough to hit (they are easy to sidestep from afar), and straight
  // through enemy structures in the way (nails break them).
  const nailRange = bot.smart ? 560 : 700;
  const throughEnemyStuff = !c.los && onlyEnemyInTheWay(world, me, enemy);
  if (d < nailRange && !(me.vars.reloading > 0) && (bot.canShoot(c) || (bot.smart && throughEnemyStuff && bot.trigger(c)))) input.buttons.primary = true;
  // Dash out of the way.
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

  // Hammer: the enemy is (nearly) in the swing, or our furniture is (fling it at them),
  // or (smart) our wall is, with the enemy on the far side (smash it: bricks fly at them).
  if (isReady(me, 'secondary')) {
    const enemyAngle = Math.atan2(enemy.y - me.y, enemy.x - me.x);
    const inArc = (x: number, y: number) => Math.abs(angleDiff(Math.atan2(y - me.y, x - me.x), enemyAngle)) < halfArc;
    const fling = world.objects.some((o) => o.ownerId === me.id && o.kind.startsWith('builder_furniture') && dist(o.x, o.y, me.x, me.y) < reach + o.radius && inArc(o.x, o.y) && d < 800);
    const smash =
      bot.smart &&
      world.placeables.some((p) => {
        if (p.ownerId !== me.id || p.kind !== 'builder_wall' || distanceTo(p, me.x, me.y) > reach + p.radius) return false;
        return oppositeSides(p, me.x, me.y, enemy.x, enemy.y) && distanceTo(p, enemy.x, enemy.y) < bd.wall.brickRange * 0.8;
      });
    // Smart: smash an enemy structure (mirror, wall) that's in reach and in our way.
    const wreck =
      bot.smart &&
      !c.los &&
      world.placeables.some((p) => !sameTeam(world, p.ownerId, me.id) && distanceTo(p, me.x, me.y) < reach + p.radius && pathHits(p, me.x, me.y, enemy.x, enemy.y, 6) >= 0);
    const near = d < reach + enemy.radius + 10;
    if ((near || fling || smash || wreck) && !me.prevButtons.secondary) {
      bot.script = swing(bot, tuning, near && !fling && !smash, c.skill.leadFactor);
      return;
    }
  }

  // Combo (smart): build a piece of furniture and hammer it straight at them.
  if (isReady(me, 'ability2') && isReady(me, 'secondary') && c.los && d > 180 && d < 650 && (c.tryAbility() || (bot.smart && c.tryAbility()))) {
    bot.script = [
      ...hold('ability2', 0.2),
      ...swing(bot, tuning, false, c.skill.leadFactor, tuning.build.time + 0.1), // (it has to be built before the hammer comes down)
    ];
    return;
  }

  // Gap close (smart): dash in when they're stunned or reloading.
  const open = enemy.stunT > 0 || enemy.vars.reloading > 0 || !isReady(enemy, 'mobility'); // (they can't dodge away)
  if (bot.smart && open && isReady(me, 'mobility') && d > reach + 40 && d < reach + bd.dash.distance) {
    input.moveX = (enemy.x - me.x) / d;
    input.moveY = (enemy.y - me.y) / d;
    input.buttons.mobility = true;
    return;
  }

  if (!c.tryAbility()) return;
  // Wall (smart): cover between us while reloading or under fire.
  if (bot.smart && isReady(me, 'ability1') && (me.vars.reloading > 0 || c.threat) && d > 200) {
    const w = wallAcross(me, enemy, 90, bd.wall.maxLength * 0.4);
    if (canPlaceSegment(world, tuning, w.ax, w.ay, w.bx, w.by, bd.wall.thickness / 2)) {
      bot.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
      return;
    }
  }
  // Furniture: build some cover towards the enemy.
  if (isReady(me, 'ability2') && d < 600) bot.script = hold('ability2', 0.2);
}

/** Raise the hammer, wait for the moment, let go. `chase`: walk at them and only swing once they're in reach. */
function swing(bot: BotBrain, tuning: Tuning, chase: boolean, lead: number, atLeast = 0): ScriptStep[] {
  const h = tuning.builder.hammer;
  const until = Math.max(atLeast, h.windup + 0.03 + bot.rng() * 0.12); // nobody lets go on the exact frame
  let t = 0;
  const aim = (i: PlayerInput, me: Fighter, enemy: Fighter) => {
    const old = bot.memory[0] ?? enemy;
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
      t += stepTime(tuning);
      return t >= until && (!chase || dist(me.x, me.y, enemy.x, enemy.y) < me.radius + h.range + enemy.radius * 0.6);
    },
    aim,
    ...wait(Math.ceil(h.strikeTime / stepTime(tuning)) + 2),
  ];
}

function playRefractor(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning, skill } = c;
  const r = tuning.refractor;
  const mirrors = world.placeables.filter((p) => p.kind === 'refractor_mirror' && p.ownerId === me.id);

  // Where to shoot: straight at them, or (smart, or no clear line) banked off our own mirror,
  // which doubles the pellets.
  // A bank shot is hard to judge: it takes a while to line up, and the angle is always a bit off.
  let clear = c.los || onlyEnemyInTheWay(world, me, enemy);
  const bank = skill.bankTime > 0 && (bot.smart || !c.los) ? findBankShot(world, me, c.seen, mirrors) : null;
  bot.bankT = bank ? bot.bankT + c.dt : Math.max(0, bot.bankT - c.dt * 3);
  bot.bankErrT -= c.dt;
  if (bot.bankErrT <= 0) {
    bot.bankErrT = 0.5 + bot.rng() * 0.6;
    bot.bankErr = (bot.gauss() * skill.bankError * Math.PI) / 180;
  }
  if (bank && bot.bankT > skill.bankTime) {
    const a = Math.atan2(bank.y - me.y, bank.x - me.x) + bot.bankErr;
    const l = dist(me.x, me.y, bank.x, bank.y);
    input.aimX = me.x + Math.cos(a) * l;
    input.aimY = me.y + Math.sin(a) * l;
    clear = true;
  }

  // Mind Ray in short bursts, shotgun otherwise.
  bot.rayT -= c.dt;
  if (bot.rayT > 0) {
    // It has to follow you with the crosshair like anyone else, so quick turns shake the beam off.
    if (clear || skill.lineOfSight < 1) input.buttons.secondary = true;
  } else if (d < 700 && (clear || skill.lineOfSight < 1) && bot.trigger(c)) input.buttons.primary = true;
  if (bot.rayT <= 0 && d < 800 && (me.vars.rayPool ?? r.ray.pool) > 50 && bot.rng() < 0.6 * c.dt) bot.rayT = 0.6 + bot.rng() * 0.6;

  // Dash out of the way, or (smart) away from a Builder about to swing.
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;
  else if (bot.smart && d < 220 && isReady(me, 'mobility') && hammerDanger(world, tuning, enemy, me) !== null && bot.rng() < 0.15) {
    input.moveX = (me.x - enemy.x) / (d || 1);
    input.moveY = (me.y - enemy.y) / (d || 1);
    input.buttons.mobility = true;
  }

  // Our own mirror is between us: shoot through it. (And make it solid again once there's something to bounce off.)
  const inTheWay = mirrors.some((m) => pathHits(m, me.x, me.y, enemy.x, enemy.y, 6) >= 0);
  if (!me.prevButtons.ability2 && (me.vars.phaseT > 0 ? !inTheWay && !!bank && bot.smart : inTheWay && isReady(me, 'ability2') && c.tryAbility())) {
    input.buttons.ability2 = true;
    return;
  }

  if (!isReady(me, 'ability1') || !c.tryAbility()) return;
  const half = r.mirror.maxLength * 0.4;
  const thick = r.mirror.thickness / 2;

  if (mirrors.length >= 2) return;
  // Smart: a bank mirror off to the side, angled so shots off it fly at the enemy.
  if (bot.smart && d < 700) {
    for (const side of bot.rng() < 0.5 ? [1, -1] : [-1, 1]) {
      const w = bankMirror(me, c.seen, side, half, (bot.gauss() * skill.bankError * Math.PI) / 180);
      if (w && canPlaceSegment(world, tuning, w.ax, w.ay, w.bx, w.by, thick) && inArena(tuning, w.ax, w.ay, 40) && inArena(tuning, w.bx, w.by, 40)) {
        bot.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
        return;
      }
    }
  }
  // Otherwise: a mirror across the line between us (a shield).
  const tilt = (bot.rng() - 0.5) * 1.2;
  const w = wallAcross(me, enemy, 140, half, tilt);
  bot.script = dragPlace('ability1', w.ax, w.ay, w.bx, w.by);
}

function playConductor(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning } = c;
  const t = tuning.conductor;
  const tracks = ownTracks(world, me);
  // Coal: keep shovelling.
  if (d < 720 && bot.canShoot(c)) input.buttons.primary = true;

  // Dash out of the way.
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

  // Right next to his own track, and nothing coming: dash across it, that sets him on fire.
  const near = me.vars.burning || c.threat || !isReady(me, 'mobility') ? undefined : tracks.find((z) => distToZone(z, me.x, me.y) < t.dash.distance * 0.7);
  if (near && (bot.smart || c.tryAbility())) {
    const at = closestOnSegment(me.x, me.y, near.x, near.y, near.x2 ?? near.x, near.y2 ?? near.y);
    const far = dist(at.x, at.y, me.x, me.y);
    const [ax, ay] = [(near.x2 ?? near.x) - near.x, (near.y2 ?? near.y) - near.y];
    const len = Math.hypot(ax, ay) || 1;
    input.moveX = far > 6 ? (at.x - me.x) / far : -ay / len; // (standing on it: straight off it)
    input.moveY = far > 6 ? (at.y - me.y) / far : ax / len;
    input.buttons.mobility = true;
  }

  // Caught them: get the train going while they're tied up.
  const caught = enemy.pullById === me.id || enemy.vars.tiedT > 0;
  const trainReady = isReady(me, 'ability2') && !me.prevButtons.ability2;
  const callOn = (z: Zone) => {
    const at = closestOnSegment(enemy.x, enemy.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
    bot.script = [point(at, 400), (i) => { i.aimX = at.x; i.aimY = at.y; i.buttons.ability2 = true; }];
  };
  if (caught && trainReady && tracks.length && (bot.smart || bot.rng() < 0.05)) {
    const z = tracks.reduce((a, b) => (distToZone(b, enemy.x, enemy.y) < distToZone(a, enemy.x, enemy.y) ? b : a));
    if (!trainOn(z)) return callOn(z);
  }

  // Tie Down: best with a track down and the train ready. Smart: once their dodge is gone.
  const chain = t.tie;
  if (isReady(me, 'secondary') && !me.prevButtons.secondary && c.los && !caught && enemy.invulnT <= 0 && enemy.stunT <= 0 && d < chain.range * 0.8 && c.tryAbility()) {
    const set = tracks.length > 0 && isReady(me, 'ability2');
    if (!bot.smart || (set && (!isReady(enemy, 'mobility') || d < 280 || bot.rng() < 0.4))) {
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
    const z = tracks.find((k) => !trainOn(k) && distToZone(k, bot.smart ? ex : enemy.x, bot.smart ? ey : enemy.y) < t.train.halfWidth + 25);
    // (Smart: rather save it for the chain if that's ready.)
    if (z && (!bot.smart || !isReady(me, 'secondary') || enemy.stunT > 0) && (!bot.smart || !isReady(enemy, 'mobility') || c.tryAbility())) return callOn(z);
  }

  // Track: straight through them, unless one already is.
  const covered = tracks.some((z) => distToZone(z, enemy.x, enemy.y) < 70 || trainOn(z));
  if (isReady(me, 'ability1') && !me.prevButtons.ability1 && !covered && c.tryAbility()) bot.script = hold('ability1', 0.25);
}

function playSlugger(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning, skill } = c;
  const s = tuning.slugger;
  const v = me.vars;
  const ball = ownBall(world, me);

  // Holding the ball: pitch it, around whichever side is open.
  if (v.hand > 0) {
    const time = curvePath(tuning, me, c.seen.x, c.seen.y, 1).time + 0.05; // (the long way round)
    const spot = { x: c.seen.x + enemy.vx * time * skill.leadFactor, y: c.seen.y + enemy.vy * time * skill.leadFactor };
    const slot = bot.rng() < 0.5 ? 'primary' : 'secondary';
    bot.script = [point(spot, 45), (i) => { i.aimX = spot.x; i.aimY = spot.y; i.buttons[slot] = true; }, ...wait(3)];
    return;
  }

  // Glove up: just keep facing them (the throw goes out by itself).
  if (v.gloveT > 0 || v.gloveThrowT > 0) return;
  const incoming = world.projectiles.filter((p) => !sameTeam(world, p.ownerId, me.id) && (me.x - p.x) * p.vx + (me.y - p.y) * p.vy > 0 && dist(p.x, p.y, me.x, me.y) < 420).length;
  if (isReady(me, 'ability1') && !me.prevButtons.ability1 && !v.batId && d > 170 && ((c.threat && bot.rng() < 0.12) || (bot.smart && incoming >= 3 && c.tryAbility()))) {
    input.buttons.ability1 = true;
    return;
  }
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

  // The bat: hit a ball that's in reach (theirs too), or them.
  const canSwing = !v.batId && isReady(me, 'primary') && !me.prevButtons.primary;
  const reach = me.radius + s.bat.range;
  const homing = !!ball && ball.ownerId === me.id && (ball.armed > 0 || (ball.curveT > 0 && ball.curve === 0)); // still in play
  const coming = !!ball && homing && (me.x - ball.x) * ball.vx + (me.y - ball.y) * ball.vy > 0;
  const eager = bot.restT <= 0 || !!c.threat || coming;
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
    if (near && lined && near.air === 0 && Math.hypot(near.vx, near.vy) < 80 && bot.smart && d > 180 && d < s.bat.throwDistance && c.los && bot.rng() < 0.05) {
      bot.script = batHold(bot, tuning, skill.leadFactor);
      return;
    }
    if ((near && (c.los || !bot.smart)) || d < reach + enemy.radius - 4) {
      if (bot.rng() < skill.clickRate * c.dt * 2.5) bot.script = tapSwing(bot, near ? nextSpeed(tuning, near) : 0, skill.leadFactor);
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
    if (t < 0.9) getBehind({ x: ball.x + ball.vx * t, y: ball.y + ball.vy * t }, enemy, me, input);
  }
  // Flying off to nowhere: it went past them, and past us. Start over.
  const lost = !!ball && homing && !coming && !keep && away > 250 && (enemy.x - ball.x) * ball.vx + (enemy.y - ball.y) * ball.vy < 0;
  if (ball && !(v.popT > 0) && (!homing || lost) && away > reach && d < 800 && bot.restT <= 0) {
    if ((!keep || away > 380) && isReady(me, 'secondary') && !me.prevButtons.secondary && !v.batId) input.buttons.secondary = true;
    // Waiting for that: it's quicker to walk over if it's lying close by.
    else if (!ball.armed && away < (keep ? 380 : 260) && !c.threat) getBehind(ball, enemy, me, input);
  }
  // It's at our feet but on the wrong side: step around it.
  else if (ball && ball.air === 0 && away <= reach && !c.threat) getBehind(ball, enemy, me, input);

  if (!c.tryAbility()) return;
  // Curveball: at range, and especially when there's something between us. (Smart: not while the ball is doing something useful.)
  if (isReady(me, 'ability2') && !me.prevButtons.ability2 && d > 180 && d < 780 && (!bot.smart || (!ball?.armed && !homing && (!keep || !c.los)))) input.buttons.ability2 = true;
  // Throw the bat when they're a bit too far to hit. (Smart: not when we need it for the ball.)
  else if (canSwing && (!bot.smart || (!coming && !keep)) && c.los && d > reach + 40 && d < s.bat.throwDistance + 30) bot.script = batHold(bot, tuning, skill.leadFactor);
}

/** Walk to the far side of the ball, so that hitting it sends it at the enemy. */
function getBehind(ball: { x: number; y: number }, enemy: Fighter, me: Fighter, input: PlayerInput): void {
  const l = dist(ball.x, ball.y, enemy.x, enemy.y) || 1;
  const dx = ball.x - ((enemy.x - ball.x) / l) * 45 - me.x;
  const dy = ball.y - ((enemy.y - ball.y) / l) * 45 - me.y;
  const far = Math.hypot(dx, dy);
  if (far < 25) return;
  input.moveX = dx / far;
  input.moveY = dy / far;
}

/** Click: swing the bat, leading them for a ball flying at `speed` (0 = just hit them). */
function tapSwing(bot: BotBrain, speed: number, lead: number): ScriptStep[] {
  const aim = (i: PlayerInput, me: Fighter, enemy: Fighter) => aimAhead(bot, i, me, enemy, speed, lead);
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
function batHold(bot: BotBrain, tuning: Tuning, lead: number): ScriptStep[] {
  const b = tuning.slugger.bat;
  const until = b.holdTime + 0.03 + bot.rng() * 0.1;
  let t = 0;
  return [
    (i, me, enemy) => {
      aimAhead(bot, i, me, enemy, b.throwSpeed, lead);
      i.buttons.primary = true;
      t += stepTime(tuning);
      return t >= until;
    },
    (i, me, enemy) => aimAhead(bot, i, me, enemy, b.throwSpeed, lead),
  ];
}

/** Aim at where they'll be when something flying at `speed` gets there. */
function aimAhead(bot: BotBrain, i: PlayerInput, me: Fighter, enemy: Fighter, speed: number, lead: number): void {
  const old = bot.memory[0] ?? enemy;
  const time = speed ? (dist(me.x, me.y, enemy.x, enemy.y) / speed) * lead : 0;
  i.aimX = old.x + old.vx * time;
  i.aimY = old.y + old.vy * time;
  i.moveX = bot.keyX;
  i.moveY = bot.keyY;
}

function playFencer(bot: BotBrain, c: Ctx): void {
  const { me, enemy, d, input, tuning, skill } = c;
  const l = tuning.fencer.lunge;
  if (d < tuning.fencer.cut.edgeRange * 0.9 && bot.canShoot(c)) input.buttons.primary = true;

  // About to be hit: hop out of the way, as late as it dares (that charges the next lunge). Otherwise dash.
  if (c.threat && isReady(me, 'ability1') && !me.prevButtons.ability1) {
    input.moveX = c.threat.sideX;
    input.moveY = c.threat.sideY;
    input.buttons.ability1 = !bot.smart || c.threat.time < 0.2;
    return;
  }
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;
  // Far away: dash at them, and flash step out of it.
  if (bot.smart && !c.threat && d > 480 && c.los && isReady(me, 'ability1')) {
    const dashing = me.vars.dashT > 0 || me.vars.slideX || me.vars.slideY;
    if (dashing || (isReady(me, 'mobility') && c.tryAbility())) {
      input.moveX = (enemy.x - me.x) / d;
      input.moveY = (enemy.y - me.y) / d;
      input.buttons[dashing ? 'ability1' : 'mobility'] = true;
    }
  }

  // Lunge: at someone with the dagger in them, or who can't move; otherwise now and then, when they're close enough.
  const open = enemy.vars.daggerT > 0.3 || enemy.stunT > 0.3 || enemy.vars.recoverT > 0.3 || me.vars.riposteT > 0;
  const reach = enemy.vars.daggerT > 0.3 ? 900 : l.maxRange * 0.9;
  if (isReady(me, 'secondary') && !me.prevButtons.secondary && c.los && d < reach && enemy.invulnT <= 0 && (open || (!bot.smart && c.tryAbility()) || (d < 330 && c.tryAbility()))) {
    bot.script = chargeLunge(bot, tuning, skill.leadFactor, d, enemy.vars.daggerT > 0);
    return;
  }
  // Dagger, when a lunge can follow it.
  if (isReady(me, 'ability2') && !me.prevButtons.ability2 && c.los && d < 650 && enemy.invulnT <= 0 && bot.off < 60 && me.cooldowns.secondary < 0.4 && c.tryAbility()) {
    aimAhead(bot, input, me, enemy, tuning.fencer.dagger.speed, skill.leadFactor);
    input.buttons.ability2 = true;
  }
}

/** Hold the lunge until it's long enough to get there (or full, if they can't get away), then let go. */
function chargeLunge(bot: BotBrain, tuning: Tuning, lead: number, d: number, full: boolean): ScriptStep[] {
  const l = tuning.fencer.lunge;
  const far = clamp((d + 50 - l.minRange) / (l.maxRange - l.minRange), 0.25, 1);
  let until = (full ? 1 : far) * l.chargeTime + 0.02 + bot.rng() * 0.1;
  let t = 0;
  // Sometimes a feint first, and then a moment to see what they do.
  const feintAt = bot.smart && d > 170 && bot.rng() < 0.4 ? until : 0;
  if (feintAt) until += 0.25;
  return [
    (i, me, enemy) => {
      aimAhead(bot, i, me, enemy, l.speed, lead);
      i.buttons.secondary = true;
      if (feintAt && t < feintAt && t + stepTime(tuning) >= feintAt) i.buttons.primary = true;
      t += stepTime(tuning);
      return t >= until && enemy.invulnT <= 0;
    },
    (i, me, enemy) => aimAhead(bot, i, me, enemy, l.speed, lead),
  ];
}

function playDealer(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning, skill } = c;
  const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
  const aces = enemy.vars.flushT > 0 ? FLUSH : (enemy.vars.aces ?? 0);
  if (d < tuning.dealer.ace.range && bot.canShoot(c)) input.buttons.primary = true;
  if (c.threat && isReady(me, 'mobility')) input.buttons.mobility = true;

  // Four at once: to finish a flush, or when they're close enough for most of them to hit.
  const held = enemy.vars.pinnedT > 0.1 || enemy.stunT > 0.1;
  if (ready('secondary') && c.los && d < 480 && enemy.invulnT <= 0 && aces < FLUSH && bot.off < 50 && (held || (aces >= 1 && (bot.smart || c.tryAbility())))) input.buttons.secondary = true;

  // Call the cards back when enough of them would come through the enemy.
  if (ready('ability1') && aces < FLUSH) {
    const through = world.zones.filter((z) => z.kind === FLOOR_CARD && z.ownerId === me.id && distToSegment(enemy.x, enemy.y, z.x, z.y, me.x, me.y) < enemy.radius + 25).length;
    if (through >= (bot.smart ? Math.min(2, FLUSH - aces) : 1) && c.tryAbility()) input.buttons.ability1 = true;
  }

  // The hole card: where they're walking.
  if (ready('ability2') && d < 620 && c.tryAbility()) {
    const t = 0.6 * skill.leadFactor;
    bot.script = placeAt('ability2', { x: c.seen.x + enemy.vx * t, y: c.seen.y + enemy.vy * t });
  }
}

function playShinobi(bot: BotBrain, c: Ctx): void {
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
  if (d < n.shuriken.range * 0.85 && bot.canShoot(c)) input.buttons.primary = true;

  // Something is coming: sword or dash. A full volley is worth the sword.
  if (threat && ready('ability2') && (enemy.classId !== 'refractor' || !enemy.vars.rayOn)) {
    input.buttons.ability2 = true;
    return;
  }
  if (threat && isReady(me, 'mobility')) input.buttons.mobility = true;

  // Close enough for the sickle. (That's what the smoke was for, so it doesn't think about it for long.)
  if (ready('secondary') && c.los && d < n.kusarigama.reach && enemy.invulnT <= 0 && bot.rng() < (bot.smart ? 12 : 5) * c.dt) {
    input.buttons.secondary = true;
    return;
  }
  // Smoke: in when the sickle can follow, out when it's going badly.
  const losing = me.hp < me.maxHp * 0.3 && d < 220;
  if (ready('ability1') && d > 200 && d < n.smoke.range + 60 && !losing && me.cooldowns.secondary < 0.5 && c.tryAbility()) input.buttons.ability1 = true;
}

function playShifter(bot: BotBrain, c: Ctx): void {
  const { world, me, enemy, d, input, tuning, threat } = c;
  const s = tuning.shifter;
  const v = me.vars;
  const ready = (slot: ActionName) => isReady(me, slot) && !me.prevButtons[slot];
  const gap = d - me.radius - enemy.radius;
  const animal = v.animal ?? PANDA;
  const back = (of: number, slot: ActionName) => (v[`ready${of}${slot}`] ?? 0) <= world.time; // is that animal's ability ready?
  const weak = me.hp < me.maxHp * 0.4;
  const food = me.hp < me.maxHp * 0.75 ? world.placeables.find((p) => p.kind === BAMBOO && p.ownerId === me.id) : undefined; // (the only thing that heals him)
  if (v.leapT > 0 || v.coilT > 0 || v.digT > 0) return;
  const poisoned = enemy.vars.venomT > 0.5 && enemy.vars.venomBy === me.id;
  const hole = world.zones.find((z) => z.kind === HOLE && z.ownerId === me.id);
  const atHole = !!hole && dist(hole.x, hole.y, me.x, me.y) < hole.radius + s.cobra.coil.holeReach * 0.8;
  if (v.rollingT > 0) {
    // Fast enough: out of the roll as the Gorilla, with a big leap. Otherwise bend it into them, or towards some bamboo if it needs the health.
    if (bot.smart && !(weak && food) && !poisoned && ready('ability2') && d > 200 && v.rollV > s.panda.roll.speed * 1.4 && back(GORILLA, 'ability1')) return void (input.buttons.ability2 = true);
    const to = food ?? enemy;
    [input.moveX, input.moveY] = [Math.sign(Math.round((to.x - me.x) / 60)), Math.sign(Math.round((to.y - me.y) / 60))];
    return;
  }

  const caught = enemy.stunT > 0.35;
  if (ready('ability2') && !busyShifting(me)) {
    // On to the next one when bot one has done its part.
    const done =
      animal === PANDA ? !(weak && food) && !poisoned && !ready('secondary') && back(GORILLA, 'ability1')
      : animal === GORILLA ? (atHole && back(COBRA, 'secondary')) || (!ready('secondary') && !ready('ability1'))
      : (poisoned && back(PANDA, 'secondary')) || (!ready('secondary') && (weak || d < 280 || d > 520));
    if (done && (bot.smart || caught || c.tryAbility())) return void (input.buttons.ability2 = true);
  }

  if (animal === GORILLA) {
    if (gap < s.gorilla.swing.range && bot.trigger(c)) input.buttons.primary = true;
    if (ready('secondary') && c.los && d < s.gorilla.clap.range * 0.85 && (caught || c.tryAbility())) {
      let t = 0;
      const until = s.gorilla.clap.windup + 0.04 + bot.rng() * 0.15;
      bot.script = [(i, _me, foe) => { i.buttons.secondary = true; i.aimX = foe.x; i.aimY = foe.y; return (t += c.dt) >= until; }, (i, _me, foe) => { i.aimX = foe.x; i.aimY = foe.y; }];
      return;
    }
    if (ready('ability1') && d > 220 && c.tryAbility()) {
      input.aimX = c.seen.x + enemy.vx * s.gorilla.leap.time * 0.5;
      input.aimY = c.seen.y + enemy.vy * s.gorilla.leap.time * 0.5;
      input.buttons.ability1 = true;
    }
  } else if (animal === PANDA) {
    if (d < s.panda.dart.range * 0.9 && bot.canShoot(c)) input.buttons.primary = true;
    if (ready('secondary') && (poisoned || ((food || d < 200) && c.tryAbility()))) input.buttons.secondary = true;
    if (ready('ability1') && d > 200 && c.tryAbility()) {
      const a = Math.atan2(enemy.y - me.y, enemy.x - me.x) + (bot.rng() - 0.5);
      bot.script = placeAt('ability1', { x: me.x + Math.cos(a) * 130, y: me.y + Math.sin(a) * 130 });
      return;
    }
  } else {
    if (gap < s.cobra.bite.range && bot.trigger(c)) input.buttons.primary = true;
    if (ready('secondary') && atHole && d < s.cobra.coil.digRange && enemy.invulnT <= 0) {
      const t = d / s.cobra.coil.digSpeed;
      [input.aimX, input.aimY] = [c.seen.x + enemy.vx * t * 0.7, c.seen.y + enemy.vy * t * 0.7];
      input.buttons.secondary = true;
    } else if (ready('secondary') && c.los && d < s.cobra.coil.distance && enemy.invulnT <= 0 && !caught && bot.off < 60 && c.tryAbility()) input.buttons.secondary = true;
    if (ready('ability1') && (threat || me.pullById > 0) && (me.pullById > 0 || c.tryAbility() || bot.smart)) return void (input.buttons.ability1 = true);
  }
  if (threat && isReady(me, 'mobility')) input.buttons.mobility = true;
}

function playFrog(bot: BotBrain, c: Ctx): void {
  const { me, enemy, d, input, tuning, threat } = c;
  const fr = tuning.frog;
  const slime = me.vars.slime ?? fr.slime.pool;
  const reach = me.radius + fr.tongue.range + enemy.radius;
  // Tongue when they're in reach (one lash per click: let go while it cools down).
  if (d < reach && isReady(me, 'primary')) input.buttons.primary = true;
  // Belch: hold for a random time when they're out of tongue reach.
  bot.belchT -= c.dt;
  if (bot.belchT > 0) input.buttons.secondary = true;
  else if (isReady(me, 'secondary') && d > reach && d < 750 && slime > 25 && bot.rng() < 2 * c.dt) bot.belchT = 0.2 + bot.rng() * 0.8;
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

export const PLAYS: Record<string, (bot: BotBrain, c: Ctx) => void> = {
  sheriff: playSheriff,
  refractor: playRefractor,
  builder: playBuilder,
  conductor: playConductor,
  slugger: playSlugger,
  fencer: playFencer,
  dealer: playDealer,
  shinobi: playShinobi,
  shifter: playShifter,
  frog: playFrog,
};
