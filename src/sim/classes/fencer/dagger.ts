/**
 * FENCER - V - Dagger (instant, projectile)
 * A fast throw. If it hits it stays stuck in them for a few seconds: until then his lunge goes straight at them from any
 * distance, does extra damage and sends them flying (lunge.ts).
 * Variables on whoever it's stuck in: daggerT = seconds left, daggerBy = whose it is.
 * Numbers: tuning.fencer.dagger
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
import { lunging } from './lunge.ts';

export const dagger: AbilityDef = {
  id: 'fencer_dagger',
  name: 'Dagger',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_fencer_dagger',
  cooldown: (t) => t.fencer.dagger.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot) || lunging(f)) return;
    const d = tuning.fencer.dagger;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'fencer_dagger',
      behavior: 'dagger',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + d.size),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + d.size),
      angle: f.aimAngle,
      speed: d.speed,
      radius: d.size,
      damage: d.damage,
      life: d.range / Math.max(1, d.speed),
      physics: 0.5,
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, d.cooldown);
    emitSound(world, 'dagger_throw', f.x, f.y);
  },
};

export const daggerHit: ProjectileHook = (world, tuning, p, target) => {
  target.vars.daggerBy = p.ownerId;
  target.vars.daggerT = tuning.fencer.dagger.stuck;
  emitSound(world, 'dagger_hit', target.x, target.y);
};
