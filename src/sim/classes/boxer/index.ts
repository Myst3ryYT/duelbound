/**
 * BOXER: no shots, no tricks, just fists and the fastest feet in the game.
 * Getting close is the hard part, so everything he has moves him or keeps them near: Step In gets him there and back out
 * untouched, every punch that lands gives him his legs back, and the Ring shuts them in with him. The Haymaker sends
 * them into the ropes, and the ropes send them back to his fists.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { jab } from './jab.ts';
import { stepIn } from './stepIn.ts';
import { haymaker, haymakerBar } from './haymaker.ts';
import { ring, ringZone } from './ring.ts';
import { makeDash } from '../shared/dash.ts';

export const BOXER: ClassDef = {
  id: 'boxer',
  name: 'Boxer',
  sprite: 'class_boxer',
  ratings: { difficulty: 3, mobility: 5, damage: 4, defense: 3 },
  abilities: {
    primary: jab, // LC
    secondary: stepIn, // RC
    ability1: haymaker, // C
    ability2: ring, // V
    mobility: makeDash('boxer_dash', 'icon_boxer_dash', (t) => t.boxer.dash), // SPACE
  },
  zones: [ringZone],

  // Right click again = back out.
  abilityNow(f, slot) {
    return slot === 'secondary' && f.vars.outT > 0 ? { name: 'Step Out', icon: 'icon_boxer_out' } : this.abilities[slot];
  },

  tick(_world, tuning, f) {
    f.vars.selfSlow = tuning.boxer.footwork.walk * (f.vars.hayT > 0 ? tuning.boxer.haymaker.slow : 1);
  },

  crosshairBar: haymakerBar,
};
