/**
 * CONDUCTOR: draws train lines through the arena and makes you stand on them. Navy and brass.
 * Everything runs on the rails: lay track, set your coal on fire with it, grind along it,
 * tie the enemy to it, then call the train.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { coal } from './coal.ts';
import { tie, tieHit } from './tie.ts';
import { track, trackZone } from './track.ts';
import { train } from './train.ts';
import { grind } from './grind.ts';

export const CONDUCTOR: ClassDef = {
  id: 'conductor',
  name: 'Conductor',
  sprite: 'class_conductor',
  ratings: { difficulty: 4, mobility: 4, damage: 4, defense: 2 },
  abilities: {
    primary: coal, // LC
    secondary: tie, // RC
    ability1: track, // C
    ability2: train, // V
    mobility: grind, // SPACE
  },
  zones: [trackZone],
  projectileHooks: { tie: tieHit },
  crosshairCharges: 'ability1',
};
