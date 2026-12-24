/**
 * MAGE: a network of crystals. Ink, teal and bone white.
 * Everything runs through her crystals: they shoot when she shoots, she can jump to them, she can send
 * the enemy to them, and she can light up the lines between them.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { staff } from './staff.ts';
import { crystal, crystalStructure } from './crystal.ts';
import { leyLines, updateLeyLines } from './leylines.ts';
import { banish, banishHit } from './banish.ts';
import { blink } from './blink.ts';

export const MAGE: ClassDef = {
  id: 'mage',
  name: 'Mage',
  sprite: 'class_mage',
  ratings: { difficulty: 4, mobility: 4, damage: 3, defense: 2 },
  abilities: {
    primary: staff, // LC
    secondary: leyLines, // RC
    ability1: crystal, // C
    ability2: banish, // V
    mobility: blink, // SPACE
  },
  placeables: [crystalStructure],
  projectileHooks: { banish: banishHit },
  tick: updateLeyLines,
  crosshairCharges: 'ability1', // crystals left, shown above the crosshair
};
