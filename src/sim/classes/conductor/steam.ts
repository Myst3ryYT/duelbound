/**
 * CONDUCTOR - RC - Steam Blast (instant, misc)
 * A cone of steam in front of you. An enemy in it is shoved the way you're aiming
 * (onto your rails, ideally), enemy shots in it are blown out of the air, and loose
 * objects go flying.
 * Numbers: tuning.conductor.steam
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';

export const steam: AbilityDef = {
  id: 'conductor_steam',
  name: 'Steam Blast',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_conductor_steam',
  cooldown: (t) => t.conductor.steam.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    if (f.vars.steamT > 0) f.vars.steamT = Math.max(0, f.vars.steamT - dt); // how long it's still drawn
    if (!pressed || !isReady(f, slot)) return;
    const s = tuning.conductor.steam;
    f.vars.steamT = s.showTime;
    f.vars.steamAngle = f.aimAngle;

    const inCone = (x: number, y: number, size: number) => {
      const d = dist(f.x, f.y, x, y);
      if (d > f.radius + s.range + size) return false;
      if (d < f.radius + size) return true; // right on top of us
      const diff = Math.atan2(y - f.y, x - f.x) - f.aimAngle;
      return Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) <= (s.coneDegrees * Math.PI) / 360;
    };

    for (const target of world.fighters) {
      if (target.id === f.id || target.invulnT > 0 || !inCone(target.x, target.y, target.radius)) continue;
      applyDamage(world, target, s.damage, f.id);
      applyHitstun(target, tuning.hitstun.steam, tuning.world.tickRate);
      applyKnockback(target, f.aimAngle, s.knockback);
    }
    for (const o of world.objects) {
      if (!inCone(o.x, o.y, o.radius)) continue;
      o.vx = Math.cos(f.aimAngle) * s.objectFling;
      o.vy = Math.sin(f.aimAngle) * s.objectFling;
    }
    if (s.deflect >= 1) {
      world.projectiles = world.projectiles.filter((p) => {
        if (p.ownerId === f.id || !inCone(p.x, p.y, p.radius)) return true;
        emitFx(world, 'burst', p.x, p.y, '#dfe6ee', 20, 0.25);
        return false;
      });
    }
    startCooldown(world, f, slot, s.cooldown);
    emitSound(world, 'steam', f.x, f.y);
  },
};
