/**
 * Status effects that work the same for every class:
 * timers counting down, being dragged towards someone (Sheriff's lasso), and being thrown into things.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, World } from './types.ts';
import { dist } from './math.ts';
import { DMath } from './dmath.ts';
import { isDown } from './teams.ts';
import { applyDamage } from './damage.ts';
import { distanceTo, passes, surfaceNormal, wayTo } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { emitFx, emitSound } from './events.ts';

export function tickStatusTimers(f: Fighter, dt: number): void {
  f.rootedT = Math.max(0, f.rootedT - dt);
  f.stunT = Math.max(0, f.stunT - dt);
  f.invulnT = Math.max(0, f.invulnT - dt);
  f.kickCd = Math.max(0, f.kickCd - dt);
  if (f.vars.braced) f.vars.braced = 0; // (only counts for the hit it was about, heavy.ts)
  f.vars.lockT = Math.max(0, (f.vars.lockT ?? 0) - dt); // can't attack (just after a dash)
  f.vars.recoverT = Math.max(0, (f.vars.recoverT ?? 0) - dt); // can't do anything but walk (just after missing with the hammer)
  f.vars.pinnedT = Math.max(0, (f.vars.pinnedT ?? 0) - dt); // standing on the Dealer's card (looks; rootedT does the work)
  f.vars.tiedT = Math.max(0, (f.vars.tiedT ?? 0) - dt); // tied up in chains (looks; the stun does the work)
}

/**
 * Stun someone: they can't do anything at all. There are two kinds, and they look and sound different:
 *  - small: a moment, for a mistake (a heavy move that hit nobody: whiff in heavy.ts), or the Shinobi's sixth star in a row
 *  - big: kicked out of a heavy move, thrown into a wall, tied to the rails, wrapped up by the Cobra, run into by a tumbleweed
 * Fighter variables: stunBig = 1 if the one they're in is a big one, stunTotal = how long it was in all.
 */
export function stun(world: World, f: Fighter, seconds: number, big = true): void {
  if (seconds <= f.stunT) return; // (they're in a longer one already)
  f.vars.stunBig = big || (f.stunT > 0 && f.vars.stunBig) ? 1 : 0;
  f.stunT = f.vars.stunTotal = seconds;
  emitSound(world, big ? 'stun_big' : 'stun_small', f.x, f.y);
}

/** Shove a fighter: they slide away at `speed` (units/second), slowing down by themselves. */
export function applyKnockback(f: Fighter, angle: number, speed: number): void {
  if (f.vars.braced) return; // they kicked just in time
  f.kbVx += DMath.cos(angle) * speed;
  f.kbVy += DMath.sin(angle) * speed;
}

/** Throw a fighter: a shove, and if they hit something hard on the way (see checkSlam) it hurts and stuns. */
export function fling(f: Fighter, angle: number, speed: number, byId: number): void {
  f.kbVx = f.kbVy = 0; // (whatever pushed them before doesn't matter any more)
  applyKnockback(f, angle, speed);
  f.vars.flungBy = byId;
}

/** The arena wall, structure or furniture someone is being shoved into right now: which way it faces, or null. */
function shovedInto(world: World, tuning: Tuning, f: Fighter, speed: number): { x: number; y: number } | null {
  // Touching it, and moving into it?
  const into = (n: { x: number; y: number }) => f.kbVx * n.x + f.kbVy * n.y < -speed * 0.4;
  const size = tuning.world.arenaSize;
  const edge = f.radius + 1;
  const walls = [f.x <= edge && { x: 1, y: 0 }, f.x >= size - edge && { x: -1, y: 0 }, f.y <= edge && { x: 0, y: 1 }, f.y >= size - edge && { x: 0, y: -1 }];
  for (const n of walls) if (n && into(n)) return n;
  for (const p of world.placeables) {
    if (passes(world, p, f.id) || distanceTo(p, f.x, f.y) > f.radius + p.radius + 2) continue;
    const n = surfaceNormal(p, f.x, f.y);
    if (into(n)) return n;
  }
  for (const o of world.objects) {
    const d = dist(o.x, o.y, f.x, f.y) || 1;
    const n = { x: (f.x - o.x) / d, y: (f.y - o.y) / d };
    if (getObjectKind(o.kind)?.solid && d < f.radius + o.radius + 4 && into(n)) return n;
  }
  return null;
}

/** After collisions: did someone who's flying hit something hard? Thrown by the Shinobi: that hurts and stuns. Otherwise they bounce off. */
export function checkSlam(world: World, tuning: Tuning, f: Fighter): void {
  const v = f.vars;
  const s = tuning.player.slam;
  const speed = DMath.hypot(f.kbVx, f.kbVy);
  if (speed < s.minSpeed) return void (v.flungBy = 0); // slowed down: nothing happened
  if (!(v.flungBy > 0) && speed < s.bounceSpeed) return;
  const n = shovedInto(world, tuning, f, speed);
  if (!n) return;
  if (!(v.flungBy > 0)) {
    const back = 2 * (f.kbVx * n.x + f.kbVy * n.y);
    f.kbVx = (f.kbVx - back * n.x) * s.bounce;
    f.kbVy = (f.kbVy - back * n.y) * s.bounce;
    emitSound(world, 'wall_bounce', f.x, f.y);
    return;
  }
  const by = v.flungBy;
  v.flungBy = f.kbVx = f.kbVy = 0;
  applyDamage(world, f, s.damage, by);
  stun(world, f, s.stun);
  emitFx(world, 'ring', f.x, f.y, '#ffffff', 70, 0.25);
  emitSound(world, 'wall_slam', f.x, f.y);
}

/** Move a fighter by their knockback and slow it down. Walls and structures still stop them (they collide later in the tick). */
export function updateKnockback(world: World, f: Fighter, knockFriction: number, dt: number): void {
  if (f.kbVx === 0 && f.kbVy === 0) return;
  const way = wayTo(world, f, f.x + f.kbVx * dt, f.y + f.kbVy * dt); // (a kick is fast enough to go right through a thin wall)
  f.x += f.kbVx * dt * way;
  f.y += f.kbVy * dt * way;
  const drag = DMath.exp(-knockFriction * dt);
  f.kbVx *= drag;
  f.kbVy *= drag;
  if (DMath.hypot(f.kbVx, f.kbVy) < 10) f.kbVx = f.kbVy = 0;
}

/** Hitstun counts down at the END of each tick (after everyone has acted), so it always freezes whole ticks. */
export function tickHitstun(f: Fighter, dt: number): void {
  f.hitstunT = Math.max(0, f.hitstunT - dt);
}

/**
 * Hitstun: freeze a fighter for a couple of ticks after a big hit (no moving, no abilities).
 * `frames` is in ticks (1 frame = 1/60 s). Frame counts live in tuning.hitstun.
 */
export function applyHitstun(f: Fighter, frames: number, tickRate: number): void {
  if (frames > 0 && !f.vars.braced) f.hitstunT = Math.max(f.hitstunT, frames / tickRate);
}

/** Start dragging `target` towards `puller`. */
export function startPull(target: Fighter, puller: Fighter, speed: number, maxTime: number): void {
  target.pullById = puller.id;
  target.pullT = maxTime;
  target.vars.pullHold = 0;
  target.vars.pullSpeed = speed;
  target.vars.pullLastX = NaN; // no "stuck" check until the first drag step
  target.vars.pullLastY = NaN;
}

/** Yank `target` to a spot (onto a train track), then tie them up there for `hold` seconds. */
export function startPullTo(target: Fighter, puller: Fighter, x: number, y: number, speed: number, hold: number): void {
  startPull(target, puller, speed, dist(target.x, target.y, x, y) / Math.max(1, speed) + 0.2);
  target.vars.pullHold = hold;
  target.vars.pullX = x;
  target.vars.pullY = y;
}

/** Tied up: stunned, wrapped in chains. */
export function tieUp(f: Fighter, seconds: number): void {
  f.stunT = f.vars.stunTotal = Math.max(f.stunT, seconds);
  f.vars.stunBig = 1;
  f.vars.tiedT = seconds;
}

/** The drag is over. Someone yanked to a spot is tied up wherever they ended up. */
function endPull(f: Fighter): void {
  f.pullById = 0;
  if (f.vars.pullHold > 0) tieUp(f, f.vars.pullHold);
  f.vars.pullHold = 0;
}

/**
 * Move a dragged fighter towards whoever is pulling it (or to its spot). The pull ends when it
 * arrives, when time runs out, or when it gets stuck on a structure.
 */
export function updatePull(world: World, f: Fighter, dt: number): void {
  if (!f.pullById) return;
  const puller = world.fighters.find((p) => p.id === f.pullById && !isDown(p));
  f.pullT -= dt;
  // The drag ends if time runs out, or either fighter gets stunned (a bramble, for example).
  if (puller && puller.stunT > 0) f.vars.pullHold = 0; // stunning whoever threw it breaks the rope or chain
  const toSpot = f.vars.pullHold > 0;
  if (!puller || f.pullT <= 0 || (f.stunT > 0 && !toSpot) || puller.stunT > 0) return endPull(f);
  const toX = toSpot ? f.vars.pullX : puller.x;
  const toY = toSpot ? f.vars.pullY : puller.y;
  const d = dist(f.x, f.y, toX, toY);
  const stopAt = toSpot ? 0 : f.radius + puller.radius + 6;
  if (d <= stopAt) return endPull(f);
  const step = Math.min(f.vars.pullSpeed * dt, d - stopAt);
  const beforeX = f.x;
  const beforeY = f.y;
  f.x += ((toX - f.x) / d) * step;
  f.y += ((toY - f.y) / d) * step;
  f.vars.pullLastX = beforeX;
  f.vars.pullLastY = beforeY;
  // Arrived: let go right away (no being walked around on the rope).
  if (dist(f.x, f.y, toX, toY) <= stopAt + 2) endPull(f);
}

/** After collisions: if a structure stopped the drag, let go. */
export function checkPullStuck(f: Fighter, dt: number): void {
  if (!f.pullById) return;
  const moved = dist(f.x, f.y, f.vars.pullLastX, f.vars.pullLastY);
  if (moved < f.vars.pullSpeed * dt * 0.2) endPull(f);
}
