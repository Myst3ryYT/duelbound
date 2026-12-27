/**
 * SHINOBI - LC - Shuriken (hold to keep throwing, projectile)
 * Three stars at once in a narrow fan: up close they all hit, from far away you have to aim.
 * Numbers: tuning.shinobi.shuriken
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
import { busy } from './busy.ts';

export const shuriken: AbilityDef = {
  id: 'shinobi_shuriken',
  name: 'Shuriken',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_shinobi_shuriken',
  cooldown: (t) => t.shinobi.shuriken.interval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot) || busy(f)) return;
    const s = tuning.shinobi.shuriken;
    const gap = (s.spread * Math.PI) / 180;
    for (let i = 0; i < s.count; i++)
      spawnProjectile(world, tuning, {
        ownerId: f.id,
        kind: 'shinobi_shuriken',
        x: f.x + DMath.cos(f.aimAngle) * (f.radius + s.size),
        y: f.y + DMath.sin(f.aimAngle) * (f.radius + s.size),
        angle: f.aimAngle + (i - (s.count - 1) / 2) * gap,
        speed: s.speed,
        radius: s.size,
        damage: s.damage,
        physics: s.physics,
        life: s.range / Math.max(1, s.speed),
        from: { x: f.x, y: f.y },
      });
    startCooldown(world, f, slot, s.interval);
    emitSound(world, 'shuriken_throw', f.x, f.y);
  },
};
