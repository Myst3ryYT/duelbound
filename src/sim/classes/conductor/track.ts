/**
 * CONDUCTOR - C - Lay Track (instant, misc)
 * Lays rails from wall to wall. Two ways to aim it:
 *   tap C           the track runs through you and your crosshair
 *   hold C and drag it runs through the spot where you pressed C and the spot where you let go
 *                   (you see exactly where it will go, and so does the enemy)
 * The train always goes the way you dragged. Tracks don't block anything. On your own track you
 * walk faster, your coal catches fire (coal.ts), and the train runs along it (train.ts). One track at a time.
 * DASHING ACROSS YOUR OWN TRACK sends sparks down it both ways: they zap and hold any enemy on the rails.
 * Numbers: tuning.conductor.track, tuning.conductor.spark
 * Track variables (besides the train's): side = which side of it the owner was on, dashed = 1 if he was dashing a tick ago,
 * sparkX = how far the sparks have run (0 = none), sparkAt = where on the track they started.
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { holdToPlace, startCooldown } from '../../abilities.ts';
import { capZones, distToZone, spawnZone } from '../../zones.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp } from '../../math.ts';
import { trackLength, updateTrain } from './train.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';
import { applyDamage } from '../../damage.ts';

export const track: AbilityDef = {
  id: 'conductor_track',
  name: 'Lay Track',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_conductor_track',
  cooldown: (t) => t.conductor.track.chargeTime,
  charges: (t) => t.conductor.track.charges,

  preview(_world, tuning, f, x, y) {
    const l = line(tuning, f, x, y);
    return { sprite: 'track', x: l.x, y: l.y, x2: l.x2, y2: l.y2, angle: 0, radius: tuning.conductor.track.width, valid: true };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const tr = tuning.conductor.track;
    spawnZone(world, {
      ownerId: f.id,
      kind: 'conductor_track',
      ...line(tuning, f, f.aimX, f.aimY),
      radius: tr.width,
      life: tr.life,
      vars: { warnT: 0, head: -1 }, // no train yet
    });
    capZones(world, f.id, 'conductor_track', tr.maxTracks);
    startCooldown(world, f, slot, tr.chargeTime);
    emitSound(world, 'track_lay', f.x, f.y);
  },
};

/**
 * The track, wall to wall, when letting go at (x, y). It starts behind and runs the way you
 * dragged (or aimed): that's the way the train will go.
 */
function line(tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number; x2: number; y2: number } {
  const size = tuning.world.arenaSize;
  const dragged = DMath.hypot(x - f.vars.holdX, y - f.vars.holdY) >= tuning.conductor.track.dragMin;
  const ax = dragged ? clamp(f.vars.holdX, 1, size - 1) : f.x;
  const ay = dragged ? clamp(f.vars.holdY, 1, size - 1) : f.y;
  const a = DMath.atan2(y - ay, x - ax);
  const dx = DMath.cos(a);
  const dy = DMath.sin(a);
  const ahead = toWall(size, ax, ay, dx, dy);
  const behind = toWall(size, ax, ay, -dx, -dy);
  return { x: ax - dx * behind, y: ay - dy * behind, x2: ax + dx * ahead, y2: ay + dy * ahead };
}

/** How far from (x, y) the arena wall is, going in direction (dx, dy). */
function toWall(size: number, x: number, y: number, dx: number, dy: number): number {
  const tx = dx > 0 ? (size - x) / dx : dx < 0 ? -x / dx : Infinity;
  const ty = dy > 0 ? (size - y) / dy : dy < 0 ? -y / dy : Infinity;
  return Math.min(tx, ty);
}

/** This fighter's tracks. */
export function ownTracks(world: World, f: Fighter): Zone[] {
  return world.zones.filter((z) => z.kind === 'conductor_track' && z.ownerId === f.id);
}

/** Has the owner just dashed across? Then sparks run down the rails. */
function updateSparks(world: World, tuning: Tuning, z: Zone, dt: number): void {
  const s = tuning.conductor.spark;
  const v = (z.vars ??= {});
  const len = trackLength(z) || 1;
  const dx = ((z.x2 ?? z.x) - z.x) / len;
  const dy = ((z.y2 ?? z.y) - z.y) / len;
  const along = (x: number, y: number) => (x - z.x) * dx + (y - z.y) * dy;
  const owner = world.fighters.find((f) => f.id === z.ownerId);

  v.sparkWait = Math.max(0, (v.sparkWait ?? 0) - dt);
  if (owner) {
    const off = (owner.y - z.y) * dx - (owner.x - z.x) * dy; // how far to the side of it he is
    const side = off < 0 ? -1 : 1;
    const dashing = owner.vars.dashT > 0;
    const across = Math.abs(owner.vars.dashDY * dx - owner.vars.dashDX * dy) > 0.25; // (not just along it)
    const crossed = v.side !== undefined && v.side !== 0 && v.side !== side;
    if ((dashing || v.dashed) && across && !v.sparkX && !owner.vars.sparked && !(v.sparkWait > 0) && (crossed || Math.abs(off) < 6)) {
      v.sparkAt = clamp(along(owner.x, owner.y), 0, len);
      v.sparkX = 0.01;
      v.sparkWait = s.cooldown;
      for (const k of Object.keys(v)) if (k.startsWith('zap')) delete v[k];
      owner.vars.sparked = 1; // once per dash
      emitFx(world, 'burst', owner.x - off * -dy, owner.y - off * dx, '#ffd34d', 40, 0.3);
      emitSound(world, 'rail_spark', owner.x, owner.y);
    }
    if (!dashing && !v.dashed) owner.vars.sparked = 0;
    v.side = side;
    v.dashed = dashing ? 1 : 0;
  }

  if (!v.sparkX) return;
  const before = v.sparkX;
  v.sparkX += s.speed * dt;
  for (const f of world.fighters) {
    if (!canHit(world, z.ownerId, f) || f.invulnT > 0 || v['zap' + f.id] || distToZone(z, f.x, f.y) > z.radius + f.radius) continue;
    const away = Math.abs(along(f.x, f.y) - v.sparkAt);
    if (away > v.sparkX + f.radius || away < before - f.radius) continue;
    v['zap' + f.id] = 1; // once per pair of sparks
    applyDamage(world, f, s.damage, z.ownerId);
    f.rootedT = Math.max(f.rootedT, s.hold);
    emitFx(world, 'burst', f.x, f.y, '#ffd34d', 34, 0.3);
    emitSound(world, 'rail_zap', f.x, f.y);
  }
  if (v.sparkAt - v.sparkX < 0 && v.sparkAt + v.sparkX > len) v.sparkX = 0; // off both ends
}

export const trackZone: ZoneKindDef = {
  kind: 'conductor_track',

  onFighter(world, tuning, z, f) {
    if (sameTeam(world, f.id, z.ownerId)) f.vars.speedMult = tuning.conductor.track.ownSpeedMult;
  },

  update(world: World, tuning: Tuning, z: Zone, dt: number) {
    // Set the owner's coal on fire when it touches the rails.
    const c = tuning.conductor.coal;
    for (const p of world.projectiles) {
      if (p.kind !== 'conductor_coal' || p.ownerId !== z.ownerId || distToZone(z, p.x, p.y) > z.radius) continue;
      p.kind = 'conductor_ember';
      p.damage *= c.stokedDamage;
      p.radius = c.stokedSize;
      p.vx *= c.stokedSpeed;
      p.vy *= c.stokedSpeed;
      emitFx(world, 'burst', p.x, p.y, '#ff9a3a', 22, 0.2);
      emitSound(world, 'coal_ignite', p.x, p.y);
    }
    updateSparks(world, tuning, z, dt);
    updateTrain(world, tuning, z, dt);
  },
};
