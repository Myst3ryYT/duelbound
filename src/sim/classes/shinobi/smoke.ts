/**
 * SHINOBI - C - Smoke (instant, misc)
 * He throws down a smoke bomb and is gone: nobody can see or touch him. A moment later smoke goes up at his
 * crosshair, and he steps out of it. He can change his mind until that second smoke appears, and that
 * smoke is also the other player's warning.
 * Fighter variables: vanishT = seconds until he's back (0 = he's here), smokeX / smokeY = where he'll appear, smokeSet = 1 once that's fixed.
 * Numbers: tuning.shinobi.smoke
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { busy } from './busy.ts';

/** The crosshair, but no further away than he can get. */
export function smokeSpot(tuning: Tuning, f: Fighter, x = f.aimX, y = f.aimY): { x: number; y: number } {
  const k = Math.min(1, tuning.shinobi.smoke.range / (dist(f.x, f.y, x, y) || 1));
  const edge = tuning.world.arenaSize - f.radius;
  return { x: clamp(f.x + (x - f.x) * k, f.radius, edge), y: clamp(f.y + (y - f.y) * k, f.radius, edge) };
}

export const smoke: AbilityDef = {
  id: 'shinobi_smoke',
  name: 'Smoke',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shinobi_smoke',
  cooldown: (t) => t.shinobi.smoke.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned, dt }) {
    const s = tuning.shinobi.smoke;
    const v = f.vars;
    if (!(v.vanishT > 0)) {
      if (!pressed || stunned || !isReady(f, slot) || f.pullById || v.dashT > 0 || (busy(f) && !(v.bladeT > 0))) return;
      v.vanishT = s.time;
      v.smokeSet = v.bladeT = 0;
      startCooldown(world, f, slot, s.cooldown);
      emitSound(world, 'smoke_out', f.x, f.y);
    } else v.vanishT = Math.max(0, v.vanishT - dt);

    if (!v.smokeSet && v.vanishT <= s.warning) {
      const p = smokeSpot(tuning, f);
      v.smokeX = p.x;
      v.smokeY = p.y;
      v.smokeSet = 1;
      emitSound(world, 'smoke_in', p.x, p.y);
    }
    if (v.vanishT > 0) {
      // Not here: can't be hit, can't move or do anything, and nothing bumps into him.
      f.invulnT = Math.max(f.invulnT, 0.04);
      f.rootedT = Math.max(f.rootedT, 0.04);
      v.recoverT = Math.max(v.recoverT, 0.04);
      v.airT = v.vanishT;
      f.kbVx = f.kbVy = 0;
      return;
    }
    f.x = v.smokeX;
    f.y = v.smokeY;
    v.airT = 0;
    f.rootedT = v.recoverT = 0;
    f.invulnT = Math.max(f.invulnT, s.safe);
  },
};
