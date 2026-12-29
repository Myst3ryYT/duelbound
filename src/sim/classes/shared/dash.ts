/**
 * A plain dash, shared by every class but the Sheriff (who rolls).
 * A quick burst in the direction you're walking (or towards the crosshair if
 * standing still), and then you skid to a stop (tuning.player.slide). Walls and structures still stop you. No invincibility.
 * You can't attack during the burst, but you can while you slide.
 * Each class has its own numbers in tuning.ts (e.g. tuning.refractor.dash); the cooldown is tuning.player.dashCooldown.
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { startSlide } from '../../movement.ts';
import { DMath } from '../../dmath.ts';

export interface DashNumbers {
  distance: number;
  duration: number;
}

export function makeDash(id: string, icon: string, numbers: (t: Tuning) => DashNumbers): AbilityDef {
  return {
    id,
    name: 'Dash',
    type: 'misc',
    activation: 'instant',
    icon,
    cooldown: (t) => t.player.dashCooldown,

    update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
      const d = numbers(tuning);

      // Dashing: move along the dash direction.
      if (f.vars.dashT > 0) {
        const speed = d.distance / Math.max(0.001, d.duration);
        const step = Math.min(dt, f.vars.dashT);
        f.x += f.vars.dashDX * speed * step;
        f.y += f.vars.dashDY * speed * step;
        f.vars.dashT -= dt;
        if (f.vars.dashT <= 0) startSlide(world, tuning, f, f.vars.dashDX, f.vars.dashDY);
        return;
      }

      if (!pressed || !isReady(f, slot) || f.stunT > 0 || f.hitstunT > 0 || f.pullById) return;
      let dx = input.moveX;
      let dy = input.moveY;
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
        dx = DMath.cos(f.aimAngle);
        dy = DMath.sin(f.aimAngle);
      }
      const len = DMath.hypot(dx, dy);
      f.vars.dashDX = dx / len;
      f.vars.dashDY = dy / len;
      f.vars.dashT = d.duration;
      f.rootedT = d.duration; // normal walking is off during the dash
      f.vars.lockT = d.duration + tuning.player.dashAttackDelay;
      startCooldown(world, f, slot, tuning.player.dashCooldown);
      emitSound(world, 'dash', f.x, f.y);
    },
  };
}
