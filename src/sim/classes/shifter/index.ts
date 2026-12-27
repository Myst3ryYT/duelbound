/**
 * SHIFTER: one fighter, three animals. V, then left click, right click or C turns him into the Gorilla, the Panda or
 * the Cobra, and each has its own left click, right click and C. The Cobra catches, the Gorilla breaks, the Panda recovers,
 * and what one leaves behind the next one uses: a coil that holds them for the clap, bamboo to eat or to shatter.
 */
import type { AbilityDef, ClassDef } from '../../abilities.ts';
import { makeDash } from '../shared/dash.ts';
import { hurt } from './animals.ts';
import { animalOf, ANIMALS, PICKS } from './names.ts';
import { swap } from './swap.ts';
import { clap, leap, swing, wave } from './gorilla.ts';
import { blowdart, roll } from './panda.ts';
import { bamboo, bambooStructure } from './bamboo.ts';
import { bite, coil, shed, skin, venom } from './cobra.ts';

/** What the three buttons do, for each animal. */
export const KITS: AbilityDef[][] = [
  [swing, clap, leap],
  [blowdart, roll, bamboo],
  [bite, coil, shed],
];
const SPRITES = ['class_shifter', 'class_panda', 'class_cobra'];

/** One slot: whatever the animal he is right now has there. While he's choosing, the buttons only choose. */
function slotOf(i: number): AbilityDef {
  return {
    ...KITS[0][i],
    preview: (world, tuning, f, x, y) => KITS[animalOf(f)][i].preview?.(world, tuning, f, x, y) ?? null,
    update: (ctx) => KITS[animalOf(ctx.fighter)][i].update?.(ctx.fighter.vars.choosing ? { ...ctx, pressed: false, held: false, released: false } : ctx),
  };
}

export const SHIFTER: ClassDef = {
  id: 'shifter',
  name: 'Shifter',
  sprite: SPRITES[0],
  ratings: { difficulty: 5, mobility: 4, damage: 4, defense: 4 },
  abilities: {
    primary: slotOf(0), // LC
    secondary: slotOf(1), // RC
    ability1: slotOf(2), // C
    ability2: swap, // V
    mobility: makeDash('shifter_dash', 'icon_shifter_dash', (t) => t.shifter.dash), // SPACE
  },
  spriteNow: (f) => SPRITES[animalOf(f)],
  abilityNow(f, slot) {
    const i = PICKS.indexOf(slot);
    if (i < 0) return this.abilities[slot];
    return f.vars.choosing ? { name: ANIMALS[i], icon: `icon_shifter_${ANIMALS[i].toLowerCase()}` } : KITS[animalOf(f)][i];
  },
  forms: ANIMALS.map((name, i) => ({ name, icon: `icon_shifter_${name.toLowerCase()}`, sprite: SPRITES[i], abilities: KITS[i] })),
  placeables: [bambooStructure, skin],
  zones: [wave, venom],
  projectileHooks: {
    // (only so the achievement knows: the damage itself is done)
    shifter_dart: (world, _t, p, target) => hurt(world, target, 0, world.fighters.find((f) => f.id === p.ownerId), 1),
    shifter_spear: (world, _t, p, target) => hurt(world, target, 0, world.fighters.find((f) => f.id === p.ownerId), 0),
  },

  tick(_world, tuning, f, dt) {
    const v = f.vars;
    const s = tuning.shifter;
    for (const t of ['swipeT', 'biteT', 'shedT', 'dizzyT']) v[t] = Math.max(0, (v[t] ?? 0) - dt);
    const pace = [s.gorilla.walk, s.panda.walk, s.cobra.walk][animalOf(f)];
    v.selfSlow = v.clapT > 0 ? s.gorilla.clap.slow : v.shedT > 0 ? pace * s.cobra.shed.speed : pace;
  },
};
