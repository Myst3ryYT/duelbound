/**
 * DJ: sets up a sound system and fights through it. Black, hot pink and lime.
 * Speakers are the heart of the kit: every ability does something extra with them (see speaker.ts).
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { vinyl } from './vinyl.ts';
import { bass } from './bass.ts';
import { speaker, speakerKind } from './speaker.ts';
import { playback } from './playback.ts';
import { crossfade } from './crossfade.ts';

export const DJ: ClassDef = {
  id: 'dj',
  name: 'DJ',
  sprite: 'class_dj',
  ratings: { difficulty: 4, mobility: 3, damage: 4, defense: 3 },
  abilities: {
    primary: vinyl, // LC
    secondary: bass, // RC
    ability1: speaker, // C
    ability2: playback, // V
    mobility: crossfade, // SPACE
  },
  placeables: [speakerKind],
  crosshairCharges: 'ability1', // speakers left, shown above the crosshair
};
