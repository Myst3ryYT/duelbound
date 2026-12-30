/**
 * Who's on whose side. A fighter's `side` is their team: 0 = left, 1 = right (one or two fighters each).
 * There is no friendly fire: whatever belongs to a teammate treats you like it treats them. Their shots, thrown
 * things, trains and swings go right past you, your shots go through what they built, and nobody can break it.
 */
import type { Fighter, World } from './types.ts';

/** Are these two (by fighter id) on the same side? */
export function sameTeam(world: World, a: number, b: number): boolean {
  if (a === b) return true;
  const fa = world.fighters.find((f) => f.id === a);
  const fb = world.fighters.find((f) => f.id === b);
  return !!fa && !!fb && fa.side === fb.side;
}

/** Knocked out while their teammate fights on: they're out of this round, and nothing touches them. */
export function isDown(f: Fighter): boolean {
  return f.vars.down > 0;
}

/** Can something that belongs to fighter `ownerId` hit `f`? */
export function canHit(world: World, ownerId: number, f: Fighter): boolean {
  return !isDown(f) && !sameTeam(world, ownerId, f.id);
}

/**
 * Someone's HP hit zero but the round goes on without them. Everything of theirs leaves with them (what they built,
 * laid down or threw, and ropes and cards on other people), so nothing is left waiting for an owner who can't act.
 * Ordinary shots that are already in the air fly on.
 */
export function knockOut(world: World, f: Fighter, bodyRadius: number): void {
  f.vars = f.vars.animal ? { down: 1, animal: f.vars.animal } : { down: 1 }; // (the Shifter stays the animal he was)
  f.placing = null;
  f.radius = bodyRadius; // (off the horse)
  f.vx = f.vy = f.rootedT = f.stunT = f.hitstunT = f.invulnT = f.pullById = f.pullT = 0;
  world.projectiles = world.projectiles.filter((p) => p.ownerId !== f.id || p.behavior === '');
  world.placeables = world.placeables.filter((p) => p.ownerId !== f.id);
  world.objects = world.objects.filter((o) => o.makerId !== f.id);
  world.zones = world.zones.filter((z) => z.ownerId !== f.id);
  for (const o of world.fighters) {
    if (o.pullById === f.id) o.pullById = o.vars.pullHold = 0;
    if (o.vars.acesBy === f.id) o.vars.aces = o.vars.flushT = 0;
    if (o.vars.daggerBy === f.id) o.vars.daggerT = 0;
    if (o.vars.venomBy === f.id) o.vars.venomT = 0;
    if (o.vars.starsBy === f.id) o.vars.stars = 0;
  }
}
