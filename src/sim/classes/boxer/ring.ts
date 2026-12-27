/**
 * BOXER - V - The Ring (instant, zone)
 * A boxing ring springs up around the enemy nearest his crosshair and grows until he's in it too. Once the ropes are
 * up, nobody inside can walk out until it's over. Shots fly through as if it wasn't there.
 *  - Someone knocked into the ropes bounces right back, dazed for a moment, and an enemy of the Boxer takes damage.
 *  - The Boxer himself can dash or step into them: they shoot him back across the ring, and his legs are ready again.
 *  - Anyone just walking into them gets a soft push.
 * Getting over the ropes is still possible: anything that jumps or jumps places (the Gorilla's leap, smoke).
 * The ring is a zone: x, y = its middle, vars.half = half its size when it's done, vars.age = seconds since it started,
 * vars.in<fighter id> = 1 for everyone inside, vars.hits = how often the ropes hurt someone, hitX / hitY / hitAge = the last touch (looks only).
 * Fighter variables: ropeAt = when the ropes last hurt them.
 * Numbers: tuning.boxer.ring
 */
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { capZones, spawnZone } from '../../zones.ts';
import { emitFeat, emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { canHit, isDown } from '../../teams.ts';

export const RING = 'boxer_ring';

/** Where the ropes are right now. They never go past the arena's own walls. */
export function ropes(z: Zone, tuning: Tuning): { l: number; t: number; r: number; b: number; done: boolean } {
  const { half = 0, age = 0 } = z.vars ?? {};
  const k = clamp(age / Math.max(0.01, tuning.boxer.ring.growTime), 0, 1);
  const h = half * (1 - (1 - k) * (1 - k)); // (quick at first)
  const size = tuning.world.arenaSize;
  return { l: Math.max(0, z.x - h), t: Math.max(0, z.y - h), r: Math.min(size, z.x + h), b: Math.min(size, z.y + h), done: k >= 1 };
}

export const ring: AbilityDef = {
  id: 'boxer_ring',
  name: 'The Ring',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_boxer_ring',
  cooldown: (t) => t.boxer.ring.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned }) {
    if (!pressed || stunned || f.pullById || !isReady(f, slot)) return;
    const n = tuning.boxer.ring;
    const enemies = world.fighters.filter((t) => canHit(world, f.id, t) && t.hp > 0);
    if (!enemies.length) return;
    const e = enemies.reduce((a, b) => (dist(b.x, b.y, f.aimX, f.aimY) < dist(a.x, a.y, f.aimX, f.aimY) ? b : a));
    // Big enough for both of them, and around the enemy as long as that keeps the Boxer inside.
    const dx = f.x - e.x;
    const dy = f.y - e.y;
    const half = Math.max(n.minHalf, Math.max(Math.abs(dx), Math.abs(dy)) / 2 + n.margin);
    const shift = (d: number) => Math.sign(d) * Math.max(0, Math.abs(d) - (half - n.margin));
    const z = spawnZone(world, { ownerId: f.id, kind: RING, x: e.x + shift(dx), y: e.y + shift(dy), radius: 0, life: n.growTime + n.time, vars: { half, age: 0 } });
    capZones(world, f.id, RING, 1);
    startCooldown(world, f, slot, n.cooldown);
    emitSound(world, 'ring_up', z.x, z.y);
  },
};

/** A push that replaces whatever speed they had in that direction. (nx, ny) points into the ring. */
function push(f: Fighter, nx: number, ny: number, speed: number): void {
  if (nx) f.kbVx = nx * speed;
  if (ny) f.kbVy = ny * speed;
}

/** `f` is touching the ropes on this side. */
function bounce(world: World, tuning: Tuning, z: Zone, f: Fighter, nx: number, ny: number): void {
  const n = tuning.boxer.ring;
  const v = f.vars;
  // (whoever rides or rolls into them turns around)
  for (const [x, y] of [['mountDX', 'mountDY'], ['rollX', 'rollY']]) {
    if (nx && v[x]) v[x] = nx * Math.abs(v[x]);
    if (ny && v[y]) v[y] = ny * Math.abs(v[y]);
  }
  const speed = -(f.kbVx * nx + f.kbVy * ny); // how hard they were knocked into them
  [z.vars!.hitX, z.vars!.hitY, z.vars!.hitAge] = [f.x, f.y, z.vars!.age]; // (so the ropes can wobble there)
  const fresh = world.time - (v.ropeAt ?? -9) > n.hitGap;
  if (speed > n.minSpeed) {
    push(f, nx, ny, Math.max(n.bounce, speed * n.springiness));
    if (fresh && canHit(world, z.ownerId, f)) {
      v.ropeAt = world.time;
      applyDamage(world, f, n.damage, z.ownerId);
      f.stunT = Math.max(f.stunT, n.daze);
      z.vars!.hits = (z.vars!.hits ?? 0) + 1;
      if (z.vars!.hits === 3) emitFeat(world, 'ropes', z.ownerId);
    }
    emitSound(world, 'rope_hit', f.x, f.y);
  } else if (f.id === z.ownerId && (v.dashT > 0 || v.dartT > 0)) {
    // His ring: the ropes throw him back in, ready to go again.
    v.dashT = v.dartT = f.rootedT = v.lockT = 0;
    f.cooldowns.mobility = 0;
    push(f, nx, ny, n.sling);
    emitSound(world, 'rope_sling', f.x, f.y);
  } else {
    push(f, nx, ny, n.soft);
    if (fresh) emitSound(world, 'rope_soft', f.x, f.y);
    if (fresh) v.ropeAt = world.time - n.hitGap + 0.25; // (only so the sound doesn't rattle)
  }
}

export const ringZone: ZoneKindDef = {
  kind: RING,
  onFighter() {}, // (nothing on the floor: it's all in the ropes)
  update(world, tuning, z, dt) {
    const v = z.vars!;
    const wasDone = ropes(z, tuning).done;
    v.age += dt;
    const { l, t, r, b, done } = ropes(z, tuning);
    if (!done) return;
    if (!wasDone) emitSound(world, 'ring_bell', z.x, z.y);
    for (const f of world.fighters) {
      const key = 'in' + f.id;
      const over = Math.max(l - f.x, f.x - r, t - f.y, f.y - b); // how far outside their middle is
      if (isDown(f) || f.vars.airT > 0 || f.vars.vanishT > 0 || over > tuning.boxer.ring.escape) {
        v[key] = 0;
        continue;
      }
      if (over <= 0) v[key] = 1;
      if (!v[key]) continue; // (outside: they can come in, but nobody has to)
      const e = f.radius;
      const [x, y] = [f.x, f.y];
      f.x = clamp(x, l + e, r - e);
      f.y = clamp(y, t + e, b - e);
      // (where the ropes lie along the arena's wall, touching it is enough)
      if (x < l + e || (l === 0 && x <= e)) bounce(world, tuning, z, f, 1, 0);
      else if (x > r - e || (r === tuning.world.arenaSize && x >= r - e)) bounce(world, tuning, z, f, -1, 0);
      if (y < t + e || (t === 0 && y <= e)) bounce(world, tuning, z, f, 0, 1);
      else if (y > b - e || (b === tuning.world.arenaSize && y >= b - e)) bounce(world, tuning, z, f, 0, -1);
    }
  },
};
