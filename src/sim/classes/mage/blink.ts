/**
 * MAGE - SPACE - Blink (instant, misc)
 * With the crosshair on one of her crystals: she shoots across the arena to it, over everything, and nothing can
 * hit her on the way. Anywhere else it's an ordinary dash (shared/dash.ts).
 * Fighter variables: blinkT = seconds left of the trip, blinkX0 / blinkY0 -> blinkX1 / blinkY1. (airT = off the ground.)
 * Numbers: tuning.mage.blink (and tuning.mage.dash)
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { lerp } from '../../math.ts';
import { makeDash } from '../shared/dash.ts';
import { crystalNear } from './crystal.ts';

const dash = makeDash('mage_blink', 'icon_mage_blink', (t) => t.mage.dash);

export const blink: AbilityDef = {
  ...dash,
  name: 'Blink',

  update(ctx) {
    const { world, tuning, fighter: f, slot, pressed, stunned, dt } = ctx;
    const b = tuning.mage.blink;
    const v = f.vars;
    if (v.blinkT > 0) {
      v.blinkT = v.airT = Math.max(0, v.blinkT - dt);
      const k = 1 - v.blinkT / Math.max(0.001, b.time);
      f.x = lerp(v.blinkX0, v.blinkX1, k);
      f.y = lerp(v.blinkY0, v.blinkY1, k);
      if (v.blinkT <= 0) emitSound(world, 'blink_land', f.x, f.y);
      return;
    }
    const to = pressed && isReady(f, slot) && !stunned && !f.pullById && !(v.dashT > 0) ? crystalNear(world, tuning, f, f.aimX, f.aimY, b.pickRadius) : null;
    if (!to) return dash.update!(ctx);
    v.blinkT = v.airT = b.time;
    v.blinkX0 = f.x;
    v.blinkY0 = f.y;
    v.blinkX1 = to.x;
    v.blinkY1 = to.y;
    f.rootedT = b.time;
    f.invulnT = Math.max(f.invulnT, b.time);
    f.kbVx = f.kbVy = 0;
    v.lockT = b.time + tuning.player.dashAttackDelay;
    startCooldown(world, f, slot, b.cooldown);
    emitSound(world, 'blink', f.x, f.y);
  },
};
