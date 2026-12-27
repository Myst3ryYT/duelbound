/** Names and small questions about the Shifter that others need too (bots, drawing). Imports nothing, so anything can use it. */
import type { ActionName, Fighter } from '../../types.ts';

/** In the order he goes through them: Panda, Gorilla, Cobra, and round again. */
export const ANIMALS = ['Panda', 'Gorilla', 'Cobra'] as const;
export const [PANDA, GORILLA, COBRA] = [0, 1, 2];
/** The three buttons that do something else for every animal. */
export const FORM_SLOTS: readonly ActionName[] = ['primary', 'secondary', 'ability1'];

export const animalOf = (f: Fighter): number => f.vars.animal ?? PANDA;
export const nextAnimal = (f: Fighter): number => (animalOf(f) + 1) % ANIMALS.length;

/** In the middle of something. (No changing now, except out of a roll: swap.ts.) */
export function busy(f: Fighter): boolean {
  const v = f.vars;
  return v.punchT > 0 || v.clapT > 0 || v.leapT > 0 || v.rollingT > 0 || v.coilT > 0 || v.digT > 0 || v.dashT > 0;
}

/** Health he can still get back by changing (animals.ts). */
export const greyHealth = (f: Fighter): number => ANIMALS.reduce((sum, _, i) => sum + (f.vars['grey' + i] ?? 0), 0);

/** What he leaves lying around: bamboo.ts, cobra.ts, gorilla.ts. */
export const BAMBOO = 'shifter_bamboo';
export const SKIN = 'shifter_skin';
export const WAVE = 'shifter_wave';
export const HOLE = 'shifter_hole';
