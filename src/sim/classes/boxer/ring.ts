/**
 * BOXER - V - The Ring (instant, zone)
 * A boxing ring springs up around him, a little towards the crosshair. When the ropes are up the bell rings, and
 * every enemy inside is caught: they can walk, and nothing else. No abilities, no dash, no kick. Nobody inside? Then it falls apart.
 *  - The Boxer fights with his fists while someone is caught (jab.ts).
 *  - Someone knocked into the ropes bounces right back, dazed for a moment, and takes damage.
 *  - The Boxer himself can dash or step into them: they shoot him back across the ring, and his legs are ready again.
 *  - Anyone just walking into them gets a soft push.
 * Shots fly through as if it wasn't there, and so do his teammates and enemies who weren't caught.
 * The ring is a zone: x, y = its middle, vars.half = half its size when it's done, vars.age = seconds since it started,
 * vars.in<fighter id> = 1 for the Boxer and everyone caught, vars.broke = 1 when it caught nobody, hitX / hitY / hitAge = the last touch (looks only).
 * Fighter variables: silenced = 1 for whoever is caught (abilities.ts and kick.ts look at it), fists = 1 for the Boxer
 * meanwhile (both are set again every tick), ropeAt = when the ropes last hurt them, ringHits = punches landed in this ring.
 * Numbers: tuning.boxer.ring
 */
import { PASSES } from '../../block.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { capZones, spawnZone } from '../../zones.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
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
    const away = Math.min(n.reach, dist(f.x, f.y, f.aimX, f.aimY));
    const inside = (v: number) => clamp(v, n.half, tuning.world.arenaSize - n.half);
    const x = inside(f.x + DMath.cos(f.aimAngle) * away);
    const y = inside(f.y + DMath.sin(f.aimAngle) * away);
    const z = spawnZone(world, { ownerId: f.id, kind: RING, x, y, radius: 0, life: n.growTime + n.time, vars: { half: n.half, age: 0 } });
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
      applyDamage(world, f, n.damage, z.ownerId, PASSES);
      f.stunT = Math.max(f.stunT, n.daze);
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

/** The ropes are up: who's in it? */
function bell(world: World, tuning: Tuning, z: Zone, owner: Fighter | undefined): void {
  const { l, t, r, b } = ropes(z, tuning);
  const inside = (f: Fighter) => !isDown(f) && !(f.vars.airT > 0) && !(f.vars.vanishT > 0) && !(f.vars.digT > 0) && f.x > l && f.x < r && f.y > t && f.y < b;
  const caught = world.fighters.filter((f) => canHit(world, z.ownerId, f) && inside(f));
  if (!owner || isDown(owner) || !caught.length) return fallApart(world, tuning, z, owner);
  for (const f of caught) {
    z.vars!['in' + f.id] = 1;
    f.stunT = Math.max(f.stunT, tuning.boxer.ring.catchStun); // (stops whatever they were in the middle of)
  }
  z.vars!['in' + owner.id] = 1;
  owner.vars.ringHits = owner.vars.comboI = 0;
  owner.cooldowns.primary = 0;
  emitSound(world, 'ring_bell', z.x, z.y);
}

/** Caught nobody. */
function fallApart(world: World, tuning: Tuning, z: Zone, owner: Fighter | undefined): void {
  z.vars!.broke = 1;
  z.life = 0.5;
  if (owner) owner.cooldowns.ability2 = Math.min(owner.cooldowns.ability2, tuning.boxer.ring.missCooldown);
  emitSound(world, 'ring_break', z.x, z.y);
}

export const ringZone: ZoneKindDef = {
  kind: RING,
  onFighter() {}, // (nothing on the floor: it's all in the ropes)
  update(world, tuning, z, dt) {
    const v = z.vars!;
    if (v.broke) return;
    const wasDone = ropes(z, tuning).done;
    v.age += dt;
    const { l, t, r, b, done } = ropes(z, tuning);
    if (!done) return;
    const owner = world.fighters.find((f) => f.id === z.ownerId);
    if (!wasDone) bell(world, tuning, z, owner);
    if (v.broke) return;
    let caught = 0;
    for (const f of world.fighters) {
      const key = 'in' + f.id;
      const over = Math.max(l - f.x, f.x - r, t - f.y, f.y - b); // how far outside their middle is
      if (isDown(f) || f.vars.airT > 0 || f.vars.vanishT > 0 || over > tuning.boxer.ring.escape) v[key] = 0;
      if (!v[key]) continue; // (everyone else just walks through)
      if (f.id !== z.ownerId) {
        f.vars.silenced = 1;
        caught++;
      }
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
    if (!caught) z.life = Math.min(z.life, 0.3); // nobody left to fight
    else if (owner && !isDown(owner)) owner.vars.fists = 1;
  },
};
