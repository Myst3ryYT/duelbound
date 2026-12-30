/**
 * What the Shifter's three animals share: which one he is, changing into another, and hitting things.
 * Fighter variables: animal = 0 panda, 1 gorilla, 2 cobra (names.ts); shiftAt = when he last changed.
 * Every animal keeps its own cooldowns, and they go on while he's another one: ready<animal><slot> = the time
 * that ability is back, total<animal><slot> = how long its cooldown was.
 */
import { type Hit } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { applyDamage } from '../../damage.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { animalOf, ANIMALS, FORM_SLOTS } from './names.ts';

/** Turn into another animal. */
export function become(world: World, tuning: Tuning, f: Fighter, to: number): void {
  const v = f.vars;
  const from = animalOf(f);
  for (const slot of FORM_SLOTS) {
    const slow = slot === 'primary' ? 1 : Math.max(0.05, tuning.rules.cooldowns); // (a match rule)
    v[`ready${from}${slot}`] = world.time + f.cooldowns[slot] * slow;
    v[`total${from}${slot}`] = f.cooldownTotals[slot];
    f.cooldowns[slot] = Math.max(0, (v[`ready${to}${slot}`] ?? 0) - world.time) / slow;
    f.cooldownTotals[slot] = v[`total${to}${slot}`] ?? 0;
  }
  v.animal = to;
  v.shiftAt = world.time;
  emitFx(world, 'ring', f.x, f.y, '#ff7a5a', 70, 0.3);
  emitSound(world, ['shift_panda', 'shift_gorilla', 'shift_cobra'][to], f.x, f.y);
}

/** Hurt someone. As all three animals within a few seconds, that's an achievement. */
export function hurt(world: World, target: Fighter, damage: number, by: Fighter | undefined, animal: number, hit?: Hit): boolean {
  if (!by) return true;
  if (damage > 0 && !applyDamage(world, target, damage, by.id, hit)) return false;
  by.vars['hit' + animal] = world.time;
  if (ANIMALS.every((_, i) => world.time - (by.vars['hit' + i] ?? -99) < 8)) {
    emitFeat(world, 'menagerie', by.id);
    for (let i = 0; i < ANIMALS.length; i++) by.vars['hit' + i] = -99;
  }
  return true;
}
