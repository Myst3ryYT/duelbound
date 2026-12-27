/**
 * What the Shifter's three animals share: which one he is, changing into another, and hitting things.
 * Fighter variables: animal = 0 panda, 1 cobra, 2 gorilla (names.ts); shiftAt = when he last changed.
 * Every animal keeps its own cooldowns, and they go on while he's another one: ready<animal><slot> = the time
 * that ability is back, total<animal><slot> = how long its cooldown was.
 * There is one health bar, but part of what an animal loses is only grey: it comes back while he is one of the
 * others. grey<animal> = how much of it that animal has, lastHp = his health a moment ago.
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { applyDamage } from '../../damage.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { animalOf, ANIMALS, FORM_SLOTS, GORILLA, greyHealth, PANDA } from './names.ts';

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
  emitSound(world, ['shift_panda', 'shift_cobra', 'shift_gorilla'][to], f.x, f.y);
}

/** Every tick: what this animal just lost turns partly grey, and the grey of the other two comes back. */
export function mend(tuning: Tuning, f: Fighter, dt: number): void {
  const g = tuning.shifter.grey;
  const v = f.vars;
  const now = animalOf(f);
  const lost = (v.lastHp ?? f.maxHp) - f.hp;
  if (lost > 0) v['grey' + now] = (v['grey' + now] ?? 0) + lost * g.share;
  ANIMALS.forEach((_, i) => {
    const back = i === now || f.hp <= 0 ? 0 : Math.min(v['grey' + i] ?? 0, g.rate * dt, f.maxHp - f.hp);
    f.hp += back;
    v['grey' + i] = (v['grey' + i] ?? 0) - back;
  });
  // Healed some other way: there can't be more grey than there is health missing.
  let extra = greyHealth(f) - (f.maxHp - f.hp);
  for (let i = 0; i < ANIMALS.length && extra > 0; i++) {
    const off = Math.min(extra, v['grey' + i]);
    v['grey' + i] -= off;
    extra -= off;
  }
  v.lastHp = f.hp;
}

/** The Gorilla hit someone hard: the Panda, who's next, can roll straight away. */
export function handOver(world: World, f: Fighter): void {
  if (animalOf(f) === GORILLA) f.vars[`ready${PANDA}secondary`] = world.time;
}

/** Hurt someone. As all three animals within a few seconds, that's an achievement. */
export function hurt(world: World, target: Fighter, damage: number, by: Fighter | undefined, animal: number): void {
  if (!by) return;
  if (damage > 0) applyDamage(world, target, damage, by.id);
  by.vars['hit' + animal] = world.time;
  if (ANIMALS.every((_, i) => world.time - (by.vars['hit' + i] ?? -99) < 8)) {
    emitFeat(world, 'menagerie', by.id);
    for (let i = 0; i < ANIMALS.length; i++) by.vars['hit' + i] = -99;
  }
}
