/**
 * SLUGGER - the baseball. There is one per Slugger, and it's always in the arena.
 * It hurts the team that did NOT touch it last, as long as it's going fast, and the faster it's going the more it
 * hurts. Every bat hit sends it off faster than the last (o.power, 1 = a fresh ball), up to a limit. Popping it
 * up or taking it in hand for a curveball starts over with a fresh, slow one.
 * It never stops by itself in front of anyone: bouncing off someone, a wall or a structure only bends its way
 * towards its owner, who still has to get in line to meet it.
 * A kick can't stop it: get out of its way, or put something in it.
 *
 * RC - Pop (instant): the ball hops up from wherever it is, over everything, and lands right in front of
 * you. While it's up there (o.air > 0) it touches nothing.
 *
 * Fighter variables: ballId = our ball, ballGoneT = seconds it has been missing (caught by a glove...),
 * popT = seconds left of the pop, popX / popY = where it started, popToX / popToY = where it lands, hand = 1 while holding it (curveball.ts).
 * Numbers: tuning.slugger.ball, tuning.slugger.pop
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ObjectKindDef } from '../../abilities.ts';
import type { Fighter, PhysObject, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnObject } from '../../objects.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { clamp, dist, lerp } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { pitch } from './curveball.ts';
import { canHit, isDown } from '../../teams.ts';

export const BALL = 'slugger_ball';

export function ownBall(world: World, f: Fighter): PhysObject | undefined {
  return world.objects.find((o) => o.id === f.vars.ballId);
}

/** Where a popped ball lands, and where a new one appears: right in front of us. */
function inFront(tuning: Tuning, f: Fighter): { x: number; y: number } {
  const s = tuning.world.arenaSize;
  const r = tuning.slugger.ball.size;
  const d = tuning.slugger.pop.distance;
  return { x: clamp(f.x + DMath.cos(f.aimAngle) * d, r, s - r), y: clamp(f.y + DMath.sin(f.aimAngle) * d, r, s - r) };
}

export function putBall(world: World, tuning: Tuning, f: Fighter, x: number, y: number): PhysObject {
  const o = spawnObject(world, { ownerId: f.id, kind: BALL, x, y, vx: 0, vy: 0, radius: tuning.slugger.ball.size, life: 99 });
  f.vars.ballId = o.id;
  f.vars.ballGoneT = 0;
  return o;
}

/** How fast the next bat hit sends it off. */
export const nextSpeed = (t: Tuning, o: PhysObject): number => t.slugger.ball.hitSpeed + t.slugger.ball.speedPerHit * (Math.max(1, o.power) - 1);
/** What it does to someone it hits right now. */
export const ballDamage = (t: Tuning, o: PhysObject): number => (t.slugger.ball.damage * DMath.hypot(o.vx, o.vy)) / 1000;

/** Crack! The ball leaves in this direction, faster than last time, and it's `f`'s now. */
export function smash(world: World, tuning: Tuning, f: Fighter, o: PhysObject, angle: number): void {
  const speed = nextSpeed(tuning, o);
  o.power = Math.min(tuning.slugger.ball.maxHits + 1, Math.max(1, o.power) + 1);
  o.vx = DMath.cos(angle) * speed;
  o.vy = DMath.sin(angle) * speed;
  o.ownerId = f.id;
  o.armed = 1;
  o.air = o.curveT = 0;
  emitFx(world, 'burst', o.x, o.y, '#ffffff', 16 + o.power * 6, 0.2);
  emitSound(world, 'bat_crack', o.x, o.y);
}

/** After a bounce: bend its way towards its owner, keeping its speed. (nx, ny) points away from what it hit. */
function bendHome(world: World, tuning: Tuning, o: PhysObject, nx: number, ny: number): void {
  const f = world.fighters.find((x) => x.id === o.ownerId);
  if (!f || isDown(f)) return;
  const d = dist(o.x, o.y, f.x, f.y) || 1;
  const dx = (f.x - o.x) / d;
  const dy = (f.y - o.y) / d;
  if (dx * nx + dy * ny < 0) return; // they're on the other side of this wall: just an ordinary bounce
  const speed = DMath.hypot(o.vx, o.vy) || 1;
  const pull = tuning.slugger.ball.homeward;
  const x = (o.vx / speed) * (1 - pull) + dx * pull;
  const y = (o.vy / speed) * (1 - pull) + dy * pull;
  const l = DMath.hypot(x, y) || 1;
  o.vx = (x / l) * speed;
  o.vy = (y / l) * speed;
}

/** Every tick: bring back a lost ball, move a popped one, cool down a slow one. */
export function updateBall(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const t = tuning.slugger;
  const v = f.vars;
  if (v.hand) return;
  const o = ownBall(world, f);
  if (!o) {
    v.popT = 0;
    v.ballGoneT = (v.ballGoneT ?? t.ball.respawn) + dt; // (the first one is there straight away)
    if (v.ballGoneT < t.ball.respawn) return;
    const p = inFront(tuning, f);
    putBall(world, tuning, f, p.x, p.y);
    emitFx(world, 'ring', p.x, p.y, '#ffffff', 26, 0.25);
    return;
  }
  o.life = 99;

  if (v.popT > 0 && o.air > 0) {
    v.popT -= dt;
    const k = clamp(1 - v.popT / t.pop.time, 0, 1); // 0 -> 1 on the way
    o.x = lerp(v.popX, v.popToX, k);
    o.y = lerp(v.popY, v.popToY, k);
    o.air = 0.1 + DMath.sin(k * Math.PI); // how high up it is
    if (v.popT <= 0) o.air = 0; // it's down, and stays there
    return;
  }
  v.popT = 0; // (hit out of the air)

  // Fast = it hurts. (Just after hitting someone it stays harmless for a moment, see onTouch.)
  if (!(o.curve === 0 && o.curveT > 0)) o.armed = DMath.hypot(o.vx, o.vy) >= t.ball.minSpeed ? 1 : 0;
}

export const ballObject: ObjectKindDef = {
  kind: BALL,
  ownShotsPass: true,
  restitution: (t) => t.slugger.ball.restitution,
  friction: (t, o) => (o.curveT > 0 ? 0 : DMath.hypot(o.vx, o.vy) >= t.slugger.ball.minSpeed ? t.slugger.ball.friction : t.slugger.ball.slowFriction),
  onTouch(world, tuning, o, f) {
    const b = tuning.slugger.ball;
    if (!canHit(world, o.ownerId, f) || !o.armed || DMath.hypot(o.vx, o.vy) < b.minSpeed) return false; // rolls right past
    applyDamage(world, f, ballDamage(tuning, o), o.ownerId, { from: { x: f.x - o.vx, y: f.y - o.vy } });
    if (o.power > 4) emitFeat(world, 'homerun', o.ownerId); // (1 = not batted yet)
    applyHitstun(f, tuning.hitstun.ball, tuning.world.tickRate);
    // It bounces off them, slower, and more or less back to where it came from.
    const d = dist(o.x, o.y, f.x, f.y) || 1;
    const nx = (o.x - f.x) / d;
    const ny = (o.y - f.y) / d;
    const speed = DMath.hypot(o.vx, o.vy);
    const into = Math.min(0, o.vx * nx + o.vy * ny);
    const vx = o.vx - 2 * into * nx;
    const vy = o.vy - 2 * into * ny;
    const k = Math.max(b.minReturn, speed * b.hitKeep) / (DMath.hypot(vx, vy) || 1);
    o.vx = vx * k;
    o.vy = vy * k;
    bendHome(world, tuning, o, nx, ny);
    o.armed = o.curve = 0;
    o.curveT = 0.2; // (seconds in which it can't hit them again)
    emitFx(world, 'ring', o.x, o.y, '#ffffff', 34, 0.3);
    emitFx(world, 'burst', o.x, o.y, '#ffffff', 30, 0.3);
    emitSound(world, 'ball_hit', o.x, o.y);
    return false; // the ball never breaks
  },
  onBounce(world, tuning, o, nx, ny) {
    if (DMath.hypot(o.vx, o.vy) < tuning.slugger.ball.minSpeed) return; // just rolling around
    emitFx(world, 'burst', o.x, o.y, '#ffffff', 16, 0.2);
    bendHome(world, tuning, o, nx, ny);
  },
};

export const pop: AbilityDef = {
  id: 'slugger_pop',
  name: 'Pop Up',
  type: 'object',
  activation: 'instant',
  icon: 'icon_slugger_pop',
  cooldown: (t) => t.slugger.pop.cooldown,

  update(ctx) {
    const { world, tuning, fighter: f, slot, pressed } = ctx;
    if (!pressed || f.vars.gloveT > 0) return;
    if (f.vars.hand) return pitch(ctx, 1); // holding the ball: a curveball to the right
    const o = ownBall(world, f);
    if (!isReady(f, slot) || !o) return;
    const p = tuning.slugger.pop;
    const to = inFront(tuning, f);
    f.vars.popT = p.time;
    f.vars.popToX = to.x;
    f.vars.popToY = to.y;
    f.vars.popX = o.x;
    f.vars.popY = o.y;
    o.ownerId = f.id;
    o.vx = o.vy = o.armed = o.curveT = 0;
    o.air = 0.1;
    o.power = 1; // a fresh ball
    startCooldown(world, f, slot, p.cooldown);
    emitSound(world, 'ball_pop', o.x, o.y);
  },
};
