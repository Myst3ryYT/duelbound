/**
 * CONDUCTOR - SPACE - Rail Grind (instant, misc)
 * Near one of your tracks: hop onto the rail and grind along it, very fast, as often as you like (no
 * cooldown). You go whichever way along the rail you're walking, and pressing the other way turns you
 * around on the spot. Keep shooting while you grind; press SPACE again to jump off. Any solid hit
 * knocks you off, and you get off by yourself at the end of the line.
 * With no track nearby it's a plain hop, with a normal dash cooldown.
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
  cooldown: (t) => t.conductor.grind.hopCooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const g = tuning.conductor.grind;
    const v = f.vars;
    const helpless = f.stunT > 0 || f.hitstunT > 0 || !!f.pullById;

    // Grinding: slide along the rail.
    if (v.grindT > 0) {
      if (pressed || helpless || !world.zones.some((z) => z.id === v.grindZone)) return getOff(f);
      // Pressing the other way turns you around.
      if (input.moveX * v.dashDX + input.moveY * v.dashDY < -0.3) {
        v.dashDX = -v.dashDX;
        v.dashDY = -v.dashDY;
        emitFx(world, 'burst', f.x, f.y + f.radius, '#ffd34d', 40, 0.25);
        emitSound(world, 'rail_grind', f.x, f.y);
      }
      f.x += v.dashDX * g.speed * dt;
      f.y += v.dashDY * g.speed * dt;
      f.rootedT = dt * 1.5; // normal walking is off while grinding
      if (world.tick % 3 === 0) emitFx(world, 'burst', f.x, f.y + f.radius, '#ffd34d', 16, 0.18); // sparks
      const end = tuning.world.arenaSize - f.radius;
      if (f.x < f.radius || f.y < f.radius || f.x > end || f.y > end) getOff(f); // end of the line
      return;
    }
    // The plain hop.
    if (v.dashT > 0) {
      const step = Math.min(dt, v.dashT);
      f.x += v.dashDX * (g.hopDistance / g.hopDuration) * step;
      f.y += v.dashDY * (g.hopDistance / g.hopDuration) * step;
      v.dashT -= dt;
      return;
    }

    if (!pressed || helpless) return;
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
      v.dashDX = (ex / len) * sign;
      v.dashDY = (ey / len) * sign;
      v.grindT = 1; // (just on or off: it lasts as long as you like)
      v.grindZone = z.id;
      f.rootedT = dt * 1.5;
      emitSound(world, 'rail_grind', f.x, f.y);
    } else if (isReady(f, slot)) {
      const len = Math.hypot(dx, dy);
      v.dashDX = dx / len;
      v.dashDY = dy / len;
      v.dashT = g.hopDuration;
      v.lockT = g.hopDuration + tuning.player.dashAttackDelay;
      f.rootedT = g.hopDuration;
      startCooldown(world, f, slot, g.hopCooldown);
      emitSound(world, 'dash', f.x, f.y);
    }
  },
};

/** Off the rail: walk again right away. */
function getOff(f: Fighter): void {
  f.vars.grindT = 0;
  f.rootedT = 0;
}
