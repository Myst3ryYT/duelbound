/**
 * INKWELL - LC - Blot (hold to keep going, projectile)
 * He flicks his brush. It hurts whoever it hits, and leaves a blot of paint where it ends up either way.
 * Numbers: tuning.inkwell.blot
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';

export const blot: AbilityDef = {
  id: 'inkwell_blot',
  name: 'Blot',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_inkwell_blot',
  cooldown: (t) => t.inkwell.blot.interval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot)) return;
    const b = tuning.inkwell.blot;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'inkwell_blot',
      behavior: 'blot',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + b.size),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + b.size),
      angle: f.aimAngle,
      speed: b.speed,
      radius: b.size,
      damage: b.damage,
      life: b.range / Math.max(1, b.speed),
      physics: b.physics,
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, b.interval);
    emitSound(world, 'ink_flick', f.x, f.y);
  },
};
