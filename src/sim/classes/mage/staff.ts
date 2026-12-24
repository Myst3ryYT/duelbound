/**
 * MAGE - LC - Staff (instant, projectile)
 * Hold to keep firing. Every one of her crystals fires a small shard along with her, at the same spot: her crosshair.
 * Numbers: tuning.mage.staff
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { crystalsOf } from './crystal.ts';
import { DMath } from '../../dmath.ts';

export const staff: AbilityDef = {
  id: 'mage_staff',
  name: 'Staff',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_mage_staff',
  cooldown: (t) => t.mage.staff.fireInterval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot)) return;
    const s = tuning.mage.staff;
    const shoot = (from: { x: number; y: number; radius: number }, kind: string, angle: number, size: number, speed: number, damage: number) =>
      spawnProjectile(world, tuning, {
        ownerId: f.id,
        kind,
        x: from.x + DMath.cos(angle) * (from.radius + size),
        y: from.y + DMath.sin(angle) * (from.radius + size),
        angle,
        speed,
        radius: size,
        damage,
        physics: s.physics,
        from: { x: from.x, y: from.y },
      });
    shoot(f, 'mage_bolt', f.aimAngle, s.size, s.speed, s.damage);
    for (const c of crystalsOf(world, tuning, f)) shoot(c, 'mage_shard', DMath.atan2(f.aimY - c.y, f.aimX - c.x), s.shardSize, s.shardSpeed, s.shardDamage);
    startCooldown(world, f, slot, s.fireInterval);
    emitSound(world, 'staff_fire', f.x, f.y);
  },
};
