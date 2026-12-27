/**
 * SHIFTER - V - Swap (instant, misc)
 * On to the next animal, always in the same order: Panda, Gorilla, Cobra, Panda...
 * He can swap in the middle of a roll: the Gorilla comes out of it with the speed the Panda had, leaps further and hits harder with it (gorilla.ts).
 * Pressed a moment too soon (mid-swing, mid-dash), it happens as soon as it can.
 * Fighter variables: swapAsk = seconds that a press still counts, rushT / rushK = seconds left of a roll's speed, and how much (index.ts).
 * Numbers: tuning.shifter.swap
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { become } from './animals.ts';
import { busy, nextAnimal } from './names.ts';

export const swap: AbilityDef = {
  id: 'shifter_swap',
  name: 'Swap',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_swap',
  cooldown: (t) => t.shifter.swap.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, stunned, dt }) {
    const s = tuning.shifter.swap;
    const v = f.vars;
    // (a roll switches the other buttons off, so this one is read directly)
    v.swapAsk = stunned ? 0 : pressed || (input.buttons[slot] && !f.prevButtons[slot]) ? s.buffer : Math.max(0, (v.swapAsk ?? 0) - dt);
    const rolling = v.rollingT > 0;
    if (!(v.swapAsk > 0) || !isReady(f, slot) || (!rolling && (busy(f) || v.recoverT > 0))) return;
    if (rolling) {
      v.rushK = Math.min(s.rushMax, v.rollV / tuning.player.moveSpeed);
      v.rushT = s.rushTime;
      v.rollingT = v.recoverT = f.rootedT = 0;
    }
    v.swapAsk = v['early_' + slot] = 0;
    v.holding = 0; // (puts away a bamboo he was aiming)
    become(world, tuning, f, nextAnimal(f));
    startCooldown(world, f, slot, s.cooldown);
  },
};
