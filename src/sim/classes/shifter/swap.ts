/**
 * SHIFTER - V - Swap (instant, misc)
 * Press V, then the button of the animal you want: left click = gorilla, right click = panda, C = cobra.
 * V again (or picking the animal you already are) changes nothing and costs nothing. You can walk and dash while choosing.
 * Numbers: tuning.shifter.swap
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { become } from './animals.ts';
import { animalOf, busy, PICKS } from './names.ts';

export const swap: AbilityDef = {
  id: 'shifter_swap',
  name: 'Swap',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_swap',
  cooldown: (t) => t.shifter.swap.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, stunned }) {
    const v = f.vars;
    if (!v.choosing) {
      if (!pressed || busy(f) || !isReady(f, slot)) return;
      v.choosing = 1;
      v.holding = 0; // (puts away a bamboo he was aiming)
      emitSound(world, 'shift_open', f.x, f.y);
      return;
    }
    if (stunned) return;
    const pick = PICKS.findIndex((b) => input.buttons[b] && !f.prevButtons[b]);
    if (pick < 0 && !pressed) return;
    if (pick >= 0 && busy(f)) return; // (mid-dash: press it again)
    v.choosing = 0;
    for (const b of PICKS) v['early_' + b] = 0;
    if (pick === 0) v.blockPrimary = 1; // that click was for choosing, not for hitting
    if (pick < 0 || pick === animalOf(f)) return;
    become(world, tuning, f, pick);
    startCooldown(world, f, slot, tuning.shifter.swap.cooldown);
  },
};
