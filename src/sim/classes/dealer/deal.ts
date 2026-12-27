/**
 * DEALER - RC - Deal (instant, projectile)
 * Four aces in a quick burst, a little scattered, wherever he's aiming while they leave. One short of a flush:
 * so stick one in them first (or catch them on the hole card).
 * Fighter variables: dealLeft = aces still to come, dealT = seconds until the next one.
 * Numbers: tuning.dealer.deal
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { throwAce } from './aces.ts';

export const deal: AbilityDef = {
  id: 'dealer_deal',
  name: 'Deal',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_dealer_deal',
  cooldown: (t) => t.dealer.deal.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned, dt }) {
    const d = tuning.dealer.deal;
    const v = f.vars;
    if (stunned || f.pullById || v.dashT > 0) v.dealLeft = 0; // interrupted
    if (pressed && isReady(f, slot) && !(v.dealLeft > 0)) {
      v.dealLeft = d.cards;
      v.dealT = 0;
      startCooldown(world, f, slot, d.cooldown);
    }
    if (!(v.dealLeft > 0)) return;
    v.dealT -= dt;
    if (v.dealT > 0) return;
    v.dealT += d.interval;
    v.dealLeft--;
    // A random-looking scatter, worked out from the tick so it's the same on every computer.
    const wobble = (((world.tick * 37) % 11) / 10 - 0.5) * ((d.spread * Math.PI) / 180);
    throwAce(world, tuning, f, f.aimAngle + wobble, d.damage);
    emitSound(world, 'card_throw', f.x, f.y);
  },
};
