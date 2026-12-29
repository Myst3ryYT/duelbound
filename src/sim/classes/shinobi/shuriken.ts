/**
 * SHINOBI - LC - Shuriken (hold to keep throwing, projectile)
 * Three stars one right after the other, each where he's aiming at that moment. A stun stops the rest.
 * Fighter variables: burstLeft = stars still to come, burstT = seconds until the next.
 * Numbers: tuning.shinobi.shuriken
 */
import type { AbilityDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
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

  update({ world, tuning, fighter: f, slot, held, stunned, dt }) {
    const s = tuning.shinobi.shuriken;
    const v = f.vars;
    if (held && isReady(f, slot) && !busy(f)) {
      v.burstLeft = s.count;
      v.burstT = 0;
      startCooldown(world, f, slot, s.interval);
    }
    if (!(v.burstLeft > 0)) return;
    if (stunned || busy(f)) return void (v.burstLeft = 0);
    v.burstT -= dt;
    if (v.burstT > 0) return;
    v.burstT += s.gap;
    v.burstLeft--;
    throwOne(world, tuning, f);
  },
};

function throwOne(world: World, tuning: Tuning, f: Fighter): void {
  const s = tuning.shinobi.shuriken;
  spawnProjectile(world, tuning, {
    ownerId: f.id,
    kind: 'shinobi_shuriken',
    x: f.x + DMath.cos(f.aimAngle) * (f.radius + s.size),
    y: f.y + DMath.sin(f.aimAngle) * (f.radius + s.size),
    angle: f.aimAngle,
    speed: s.speed,
    radius: s.size,
    damage: s.damage,
    physics: s.physics,
    life: s.range / Math.max(1, s.speed),
    from: { x: f.x, y: f.y },
  });
  emitSound(world, 'shuriken_throw', f.x, f.y);
}
