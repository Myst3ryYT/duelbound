/**
 * MAGE - V - Banish (instant, projectile)
 * A slow, heavy charm. Whoever it hits is sent to one of her crystals (the one closest to her crosshair) and
 * is dazed there for a moment. All her lines meet at the crystals (leylines.ts), so that's a bad place to be.
 * Without a crystal it's only a hard shove.
 * Numbers: tuning.mage.banish
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { applyKnockback } from '../../status.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp } from '../../math.ts';
import { crystalNear } from './crystal.ts';
import { DMath } from '../../dmath.ts';

export const banish: AbilityDef = {
  id: 'mage_banish',
  name: 'Banish',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_mage_banish',
  cooldown: (t) => t.mage.banish.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    const b = tuning.mage.banish;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'mage_banish',
      behavior: 'banish',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + b.size),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + b.size),
      angle: f.aimAngle,
      speed: b.speed,
      radius: b.size,
      damage: b.damage,
      life: b.range / Math.max(1, b.speed),
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, b.cooldown);
    emitSound(world, 'banish_fire', f.x, f.y);
  },
};

export const banishHit: ProjectileHook = (world, tuning, p, target) => {
  const b = tuning.mage.banish;
  const mage = world.fighters.find((f) => f.id === p.ownerId);
  if (!mage) return;
  const c = crystalNear(world, tuning, mage, mage.aimX, mage.aimY);
  if (!c) return applyKnockback(target, DMath.atan2(p.vy, p.vx), b.shove);
  // They land right beside it, on her side.
  const a = DMath.atan2(mage.y - c.y, mage.x - c.x);
  const out = c.radius + target.radius + 2;
  const edge = tuning.world.arenaSize - target.radius;
  emitFx(world, 'ring', target.x, target.y, '#16c7c0', 60, 0.3);
  target.x = clamp(c.x + DMath.cos(a) * out, target.radius, edge);
  target.y = clamp(c.y + DMath.sin(a) * out, target.radius, edge);
  target.pullById = 0;
  target.kbVx = target.kbVy = 0;
  target.stunT = Math.max(target.stunT, b.daze);
  emitFx(world, 'ring', target.x, target.y, '#ffffff', 70, 0.35);
  emitSound(world, 'banish_hit', target.x, target.y);
};
