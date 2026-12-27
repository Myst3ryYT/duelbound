/**
 * What the Shifter's three animals share: which one he is, changing into another, and hitting things.
 * Fighter variables: animal = 0 gorilla, 1 panda, 2 cobra; choosing = 1 while he's picking one (swap.ts).
 * Every animal keeps its own cooldowns, and they go on while he's another one: ready<animal><slot> = the time
 * that ability is back, total<animal><slot> = how long its cooldown was.
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { applyDamage } from '../../damage.ts';
import { damageObject } from '../../objects.ts';
import { closestPoint, damagePlaceable } from '../../placeables.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';
import { animalOf, ANIMALS, PICKS } from './names.ts';

/** Turn into another animal. */
export function become(world: World, tuning: Tuning, f: Fighter, to: number): void {
  const v = f.vars;
  const from = animalOf(f);
  for (const slot of PICKS) {
    const slow = slot === 'primary' ? 1 : Math.max(0.05, tuning.rules.cooldowns); // (a match rule)
    v[`ready${from}${slot}`] = world.time + f.cooldowns[slot] * slow;
    v[`total${from}${slot}`] = f.cooldownTotals[slot];
    f.cooldowns[slot] = Math.max(0, (v[`ready${to}${slot}`] ?? 0) - world.time) / slow;
    f.cooldownTotals[slot] = v[`total${to}${slot}`] ?? 0;
  }
  v.animal = to;
  emitFx(world, 'ring', f.x, f.y, '#ff7a5a', 70, 0.3);
  emitSound(world, ['shift_gorilla', 'shift_panda', 'shift_cobra'][to], f.x, f.y);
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

/** Everyone he can hit that `touches` says yes to. */
export function targets(world: World, f: Fighter, touches: (x: number, y: number, size: number) => boolean): Fighter[] {
  return world.fighters.filter((t) => canHit(world, f.id, t) && t.invulnT <= 0 && touches(t.x, t.y, t.radius));
}

/** Hit whatever isn't a player: their buildings and furniture get damaged, loose things fly away from (x, y). Did it hit anything? */
export function smash(world: World, f: Fighter, x: number, y: number, touches: (x: number, y: number, size: number) => boolean, damage: number, fling: number): boolean {
  let hit = false;
  for (const p of world.placeables) {
    const c = closestPoint(p, x, y);
    if (sameTeam(world, p.ownerId, f.id) || !touches(c.x, c.y, p.radius)) continue;
    damagePlaceable(world, p, damage);
    hit = true;
  }
  for (const o of world.objects) {
    if (o.air > 0 || !touches(o.x, o.y, o.radius) || (o.maxHp > 0 && sameTeam(world, o.ownerId, f.id))) continue;
    hit = true;
    if (o.maxHp > 0) damageObject(world, o, damage);
    else {
      if (o.kind === 'slugger_bat') continue; // (it finds its own way back)
      if (o.kind === 'slugger_ball') o.ownerId = f.id; // the ball is ours now
      const a = DMath.atan2(o.y - y, o.x - x);
      o.curveT = 0;
      o.vx = DMath.cos(a) * fling;
      o.vy = DMath.sin(a) * fling;
    }
  }
  return hit;
}
