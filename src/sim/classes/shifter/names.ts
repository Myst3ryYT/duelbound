/** Names and small questions about the Shifter that others need too (bots, drawing). Imports nothing, so anything can use it. */
import type { ActionName, Fighter } from '../../types.ts';

export const ANIMALS = ['Gorilla', 'Panda', 'Cobra'] as const;
/** The button that picks each animal, and the slots that change with it. */
export const PICKS: readonly ActionName[] = ['primary', 'secondary', 'ability1'];

export const animalOf = (f: Fighter): number => f.vars.animal ?? 0;

/** In the middle of something: no changing now. */
export function busy(f: Fighter): boolean {
  const v = f.vars;
  return v.punchT > 0 || v.clapT > 0 || v.leapT > 0 || v.rollingT > 0 || v.coilT > 0 || v.dashT > 0;
}

/** What he leaves lying around: bamboo.ts, cobra.ts, gorilla.ts. */
export const BAMBOO = 'shifter_bamboo';
export const SKIN = 'shifter_skin';
export const WAVE = 'shifter_wave';
