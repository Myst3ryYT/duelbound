/**
 * SHINOBI: you never know where he is, and neither do your own shots. Grey suit, acid yellow scarf.
 * The kit is about changing sides: smoke puts him behind you, the sickle throws you behind him, and the
 * sword turns your shots around. The shuriken are for the gap that leaves.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { shuriken, STAR, starHit, starMissed } from './shuriken.ts';
import { kusarigama } from './kusarigama.ts';
import { smoke } from './smoke.ts';
import { blade, returnedHit, RETURNED } from './blade.ts';
import { makeDash } from '../shared/dash.ts';

export const SHINOBI: ClassDef = {
  id: 'shinobi',
  name: 'Shinobi',
  sprite: 'class_shinobi',
  ratings: { difficulty: 4, mobility: 5, damage: 3, defense: 3 },
  abilities: {
    primary: shuriken, // LC
    secondary: kusarigama, // RC
    ability1: smoke, // C
    ability2: blade, // V
    mobility: makeDash('shinobi_dash', 'icon_shinobi_dash', (t) => t.shinobi.dash), // SPACE
  },
  projectileHooks: { [STAR]: starHit, [RETURNED]: returnedHit },
  landHooks: { [STAR]: starMissed },

  tick(_world, tuning, f) {
    f.vars.selfSlow = f.vars.kamaT > 0 ? tuning.shinobi.kusarigama.slow : 1;
  },
};
