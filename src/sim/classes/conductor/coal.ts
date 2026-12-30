/**
 * CONDUCTOR - LC - Hot Coal (instant, projectile)
 * Shovels lumps of coal at a steady pace (hold to keep firing). Coal that touches one of
 * your own tracks catches fire: bigger, faster and more damage. So shoot along or
 * across your rails (the igniting happens in track.ts).
 * While he's on fire himself (fire.ts) he shovels faster.
 * Numbers: tuning.conductor.coal
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';

export const coal: AbilityDef = {
  id: 'conductor_coal',
  name: 'Hot Coal',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_conductor_coal',
  cooldown: (t) => t.conductor.coal.fireInterval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot)) return;
    const c = tuning.conductor.coal;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'conductor_coal',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + c.size + 4),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + c.size + 4),
      angle: f.aimAngle,
      speed: c.speed,
      radius: c.size,
      damage: c.damage,
      physics: c.physics,
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, c.fireInterval / (f.vars.burning ? tuning.conductor.burn.shovel : 1));
    emitSound(world, 'coal_fire', f.x, f.y);
  },
};
