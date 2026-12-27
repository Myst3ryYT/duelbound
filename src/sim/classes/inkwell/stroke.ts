/**
 * INKWELL - RC - Brushstroke (instant, projectile)
 * One long stroke: a wave of paint rolls away from him and leaves a stripe on the floor, all the way back to
 * where he stands. It hurts, and it's a road to run down. (The stripe itself: paint.ts.)
 * Numbers: tuning.inkwell.stroke
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';

export const stroke: AbilityDef = {
  id: 'inkwell_stroke',
  name: 'Brushstroke',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_inkwell_stroke',
  cooldown: (t) => t.inkwell.stroke.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    const s = tuning.inkwell.stroke;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'inkwell_wave',
      behavior: 'stroke',
      x: f.x + DMath.cos(f.aimAngle) * f.radius,
      y: f.y + DMath.sin(f.aimAngle) * f.radius,
      angle: f.aimAngle,
      speed: s.speed,
      radius: s.size,
      damage: s.damage,
      life: s.range / Math.max(1, s.speed),
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, s.cooldown);
    emitSound(world, 'ink_stroke', f.x, f.y);
  },
};
