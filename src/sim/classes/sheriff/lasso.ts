/**
 * SHERIFF - RC - Lasso (instant, projectile/misc)
 * Throws a lasso. It flies slowly enough to dodge, so there's no wind-up, and nothing can parry it. If it catches the enemy, it deals a little damage and drags
 * them to the Sheriff. Structures block it; it flies straight through tumbleweeds.
 * Numbers: tuning.sheriff.lasso
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { startPull } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';

export const lasso: AbilityDef = {
  id: 'sheriff_lasso',
  name: 'Lasso',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_sheriff_lasso',
  cooldown: (t) => t.sheriff.lasso.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot) || f.vars.mountT > 0) return; // (not from the horse)
    const l = tuning.sheriff.lasso;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'sheriff_lasso',
      behavior: 'lasso',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + l.size),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + l.size),
      angle: f.aimAngle,
      speed: l.speed,
      radius: l.size,
      damage: l.damage,
      life: l.range / Math.max(1, l.speed), // vanishes at max range
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, l.cooldown);
    emitSound(world, 'lasso_throw', f.x, f.y);
  },
};

/** When the lasso catches someone: drag them to whoever threw it. */
export const lassoHit: ProjectileHook = (world, tuning, p, target) => {
  const owner = world.fighters.find((f) => f.id === p.ownerId);
  if (!owner) return;
  const l = tuning.sheriff.lasso;
  const maxTime = (l.range * 1.5) / Math.max(1, l.pullSpeed) + 0.2;
  startPull(target, owner, l.pullSpeed, maxTime);
  emitSound(world, 'lasso_hit', target.x, target.y);
};
