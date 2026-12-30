/**
 * CONDUCTOR: draws train lines through the arena and makes you stand on them. Navy and brass.
 * Everything runs on the rails: lay track, set your coal (and yourself) on fire with it, tie the enemy to it, then call the train.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { coal } from './coal.ts';
import { tie, tieHit } from './tie.ts';
import { track, trackZone } from './track.ts';
import { updateFire } from './fire.ts';
import { train } from './train.ts';
import { makeDash } from '../shared/dash.ts';

export const CONDUCTOR: ClassDef = {
  id: 'conductor',
  name: 'Conductor',
  sprite: 'class_conductor',
  ratings: { difficulty: 3, mobility: 3, damage: 4, defense: 2 },
  abilities: {
    primary: coal, // LC
    secondary: tie, // RC
    ability1: track, // C
    ability2: train, // V
    mobility: makeDash('conductor_dash', 'icon_conductor_dash', (t) => t.conductor.dash), // SPACE
  },
  zones: [trackZone],
  projectileHooks: { tie: tieHit },

  tick: updateFire,
};
