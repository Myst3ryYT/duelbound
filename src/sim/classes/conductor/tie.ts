/**
 * CONDUCTOR - RC - Tie Down (instant, projectile)
 * Swings it for a moment, then throws a loop of chain. Whoever it catches is yanked straight onto your nearest track and tied to
 * the rails for a moment: call the train! A structure in the way stops them early (they're tied up there).
 * With no track down they're only tied up where they stand, for a shorter time.
 * Numbers: tuning.conductor.tie
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import { startCooldown, windUpThrow } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { applyHitstun, startPullTo, tieUp } from '../../status.ts';
import { distToZone } from '../../zones.ts';
import { closestOnSegment } from '../../math.ts';
import { emitSound } from '../../events.ts';
import { ownTracks } from './track.ts';
import { DMath } from '../../dmath.ts';

export const tie: AbilityDef = {
  id: 'conductor_tie',
  name: 'Tie Down',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_conductor_tie',
  cooldown: (t) => t.conductor.tie.cooldown,

  update(ctx) {
    const { world, tuning, fighter: f, slot } = ctx;
    const c = tuning.conductor.tie;
    if (!windUpThrow(ctx, c.windup)) return;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'conductor_tie',
      behavior: 'tie',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + c.size),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + c.size),
      angle: f.aimAngle,
      speed: c.speed,
      radius: c.size,
      damage: c.damage,
      life: c.range / Math.max(1, c.speed), // vanishes at max range
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, c.cooldown);
    emitSound(world, 'tie_throw', f.x, f.y);
  },
};

/** It caught someone: onto the rails with them. */
export const tieHit: ProjectileHook = (world, tuning, p, target) => {
  const owner = world.fighters.find((f) => f.id === p.ownerId);
  if (!owner) return;
  const c = tuning.conductor.tie;
  applyHitstun(target, tuning.hitstun.tie, tuning.world.tickRate);
  emitSound(world, 'tie_hit', target.x, target.y);
  const tracks = ownTracks(world, owner);
  if (!tracks.length) return tieUp(target, c.holdNoTrack);
  const z = tracks.reduce((a, b) => (distToZone(b, target.x, target.y) < distToZone(a, target.x, target.y) ? b : a));
  const on = closestOnSegment(target.x, target.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
  startPullTo(target, owner, on.x, on.y, c.pullSpeed, c.hold);
};
