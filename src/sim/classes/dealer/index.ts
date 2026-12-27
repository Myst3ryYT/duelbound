/**
 * DEALER: every card in the deck is the ace of spades. Black and white, and nothing else.
 * Every ace that hits stays stuck in you. Five of them make a flush, and the flush blows up.
 * He throws them one at a time, deals four at once, calls back the ones that missed, and hides one on the floor.
 * Each ability lives in its own file in this folder; aces.ts has the cards and the flush.
 */
import type { ClassDef } from '../../abilities.ts';
import { ace, aceHit, aceLands, updateAces } from './aces.ts';
import { deal } from './deal.ts';
import { reshuffle } from './reshuffle.ts';
import { holeCard, holeCardZone } from './holeCard.ts';
import { makeDash } from '../shared/dash.ts';

export const DEALER: ClassDef = {
  id: 'dealer',
  name: 'Dealer',
  sprite: 'class_dealer',
  ratings: { difficulty: 3, mobility: 3, damage: 5, defense: 2 },
  abilities: {
    primary: ace, // LC
    secondary: deal, // RC
    ability1: reshuffle, // C
    ability2: holeCard, // V
    mobility: makeDash('dealer_dash', 'icon_dealer_dash', (t) => t.dealer.dash), // SPACE
  },
  zones: [holeCardZone],
  projectileHooks: { ace: aceHit, aceBack: aceHit },
  landHooks: { ace: aceLands },
  tick: updateAces,
};
