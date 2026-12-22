/**
 * CONDUCTOR - SPACE - Rail Grind (instant, misc)
 * Near one of your tracks: hop onto the rail and grind along it, very fast, invincible for
 * a moment at the start. You go whichever way along the rail you're walking (or aiming, if
 * standing still). Keep shooting while you grind; press SPACE again to jump off early.
 * With no track nearby it's just a short hop with a longer cooldown.
 * Numbers: tuning.conductor.grind
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { distToZone } from '../../zones.ts';
import { closestOnSegment } from '../../math.ts';
import { emitFx, emitSound } from '../../events.ts';
import { ownTracks } from './track.ts';

/** The track this fighter would hop onto, if one is close enough. */
export function grindTrack(world: World, tuning: Tuning, f: Fighter): Zone | null {
  let best: Zone | null = null;
  let bestD = tuning.conductor.grind.snapRange;
  for (const z of ownTracks(world, f)) {
    const d = distToZone(z, f.x, f.y);
    if (d <= bestD) {
      best = z;
      bestD = d;
    }
  }
  return best;
}

export const grind: AbilityDef = {
  id: 'conductor_grind',
  name: 'Rail Grind',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_conductor_grind',
  cooldown: (t) => t.conductor.grind.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const g = tuning.conductor.grind;

    // Grinding: slide along the rail.
    if (f.vars.grindT > 0) {
      f.vars.grindT -= dt;
      if (pressed || f.stunT > 0 || f.hitstunT > 0 || f.pullById) f.vars.grindT = 0;
      if (f.vars.grindT <= 0) f.rootedT = 0; // off the rail: walk again right away
      else {
        f.x += f.vars.dashDX * g.speed * dt;
        f.y += f.vars.dashDY * g.speed * dt;
        f.rootedT = dt * 1.5; // normal walking is off while grinding
        if (world.tick % 3 === 0) emitFx(world, 'burst', f.x, f.y + f.radius, '#ffd34d', 16, 0.18); // sparks
      }
      return;
    }
    // The plain hop.
    if (f.vars.dashT > 0) {
      const step = Math.min(dt, f.vars.dashT);
      f.x += f.vars.dashDX * (g.hopDistance / g.hopDuration) * step;
      f.y += f.vars.dashDY * (g.hopDistance / g.hopDuration) * step;
      f.vars.dashT -= dt;
      return;
    }

    if (!pressed || !isReady(f, slot) || f.stunT > 0 || f.hitstunT > 0 || f.pullById) return;
    let dx = input.moveX;
    let dy = input.moveY;
    if (Math.hypot(dx, dy) < 0.01) {
      dx = Math.cos(f.aimAngle);
      dy = Math.sin(f.aimAngle);
    }
    const z = grindTrack(world, tuning, f);
    if (z) {
      const ex = (z.x2 ?? z.x) - z.x;
      const ey = (z.y2 ?? z.y) - z.y;
      const len = Math.hypot(ex, ey) || 1;
      const sign = dx * ex + dy * ey >= 0 ? 1 : -1;
      const on = closestOnSegment(f.x, f.y, z.x, z.y, z.x + ex, z.y + ey);
      f.x = on.x; // snap onto the rail
      f.y = on.y;
      f.vars.dashDX = (ex / len) * sign;
      f.vars.dashDY = (ey / len) * sign;
      f.vars.grindT = g.duration;
      f.rootedT = dt * 1.5;
      f.invulnT = Math.max(f.invulnT, g.invincible);
      startCooldown(world, f, slot, g.duration + g.cooldown);
      emitSound(world, 'rail_grind', f.x, f.y);
    } else {
      const len = Math.hypot(dx, dy);
      f.vars.dashDX = dx / len;
      f.vars.dashDY = dy / len;
      f.vars.dashT = g.hopDuration;
      f.rootedT = g.hopDuration;
      startCooldown(world, f, slot, g.hopCooldown);
      emitSound(world, 'dash', f.x, f.y);
    }
  },
};
