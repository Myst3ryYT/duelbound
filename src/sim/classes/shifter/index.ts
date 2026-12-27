/**
 * SHIFTER: one fighter, three animals, each with its own left click, right click and C. V turns him into the next one,
 * always in the same order, and every animal sets up the one after it:
 *  - Panda -> Cobra: swap in the middle of a roll and the Cobra keeps the speed, to get close enough to coil.
 *  - Cobra -> Gorilla: the coil stays on them, long enough for a clap.
 *  - Gorilla -> Panda: a clap or landing that hits shoves them away and gets the Panda's roll ready, to heal.
 * And bamboo goes the long way round: the Panda plants it, the Gorilla claps it into spears.
 * Changing also saves his life: part of what an animal loses comes back while he's another one (animals.ts, mend).
 */
import type { AbilityDef, ClassDef } from '../../abilities.ts';
import { makeDash } from '../shared/dash.ts';
import { hurt, mend } from './animals.ts';
import { animalOf, ANIMALS, FORM_SLOTS, GORILLA, nextAnimal, PANDA } from './names.ts';
import { swap } from './swap.ts';
import { clap, leap, swing, wave } from './gorilla.ts';
import { blowdart, roll } from './panda.ts';
import { bamboo, bambooStructure } from './bamboo.ts';
import { bite, coil, shed, skin, venom } from './cobra.ts';

/** What the three buttons do, for each animal. */
export const KITS: AbilityDef[][] = [
  [blowdart, roll, bamboo],
  [bite, coil, shed],
  [swing, clap, leap],
];
const SPRITES = ['class_panda', 'class_cobra', 'class_shifter']; // (the gorilla came first)

/** One slot: whatever the animal he is right now has there. */
function slotOf(i: number): AbilityDef {
  return {
    ...KITS[0][i],
    preview: (world, tuning, f, x, y) => KITS[animalOf(f)][i].preview?.(world, tuning, f, x, y) ?? null,
    update: (ctx) => KITS[animalOf(ctx.fighter)][i].update?.(ctx),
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
    const i = FORM_SLOTS.indexOf(slot);
    if (i >= 0) return KITS[animalOf(f)][i];
    // V shows who's next.
    const next = ANIMALS[nextAnimal(f)];
    return slot === 'ability2' ? { name: next, icon: `icon_shifter_${next.toLowerCase()}` } : this.abilities[slot];
  },
  forms: ANIMALS.map((name, i) => ({ name, icon: `icon_shifter_${name.toLowerCase()}`, sprite: SPRITES[i], abilities: KITS[i] })),
  placeables: [bambooStructure, skin],
  zones: [wave, venom],
  projectileHooks: {
    // (only so the achievement knows: the damage itself is done)
    shifter_dart: (world, _t, p, target) => hurt(world, target, 0, world.fighters.find((f) => f.id === p.ownerId), PANDA),
    shifter_spear: (world, _t, p, target) => hurt(world, target, 0, world.fighters.find((f) => f.id === p.ownerId), GORILLA),
  },

  tick(_world, tuning, f, dt) {
    const v = f.vars;
    const s = tuning.shifter;
    mend(tuning, f, dt);
    for (const t of ['swipeT', 'biteT', 'shedT', 'dizzyT', 'rushT']) v[t] = Math.max(0, (v[t] ?? 0) - dt);
    const pace = [s.panda.walk, s.cobra.walk, s.gorilla.walk][animalOf(f)];
    v.selfSlow = v.clapT > 0 ? s.gorilla.clap.slow : v.shedT > 0 ? pace * s.cobra.shed.speed : pace;
    if (v.rushT > 0) v.selfSlow *= 1 + (Math.max(1, v.rushK) - 1) * Math.min(1, v.rushT / Math.max(0.01, s.swap.rushTime)); // fresh out of a roll
  },
};
