/**
 * Heavy moves: the big attacks fighters have. What they share:
 *  - they're done with the body, right in front of you: a hammer, a lunge, a leap. (Things flying at you are for the kick: kick.ts.)
 *  - you see them coming: they crouch and draw back for about 0.4 seconds (winding, drawn by render/animation.ts)
 *  - a kick stops them (kick.ts): reach whoever is winding one up, or press it just as it lands. Either way they're stunned.
 *    Everything else can't be stopped like that: shots, ropes, quick hits, traps, trains and explosions.
 *  - hit nobody with one, and you're stunned for a moment yourself (whiff)
 *  - they can be FAKED: kick during your OWN wind-up and nothing comes
 * This file only knows about the hits themselves, so everything that does damage can use it.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, World } from './types.ts';
import { emitFx } from './events.ts';
import { stun } from './status.ts';
import { DMath } from './dmath.ts';

export interface Hit {
  heavy?: boolean; // a kick stops it
  close?: boolean; // whoever did it is right there: stopping it stuns them
}
export const HEAVY: Hit = { heavy: true };
export const HEAVY_CLOSE: Hit = { heavy: true, close: true };

/** Everything that can be wound up. A kick, a stagger or a fake stops it. */
const WINDUPS = ['hamT', 'strikeT', 'batT', 'lungeT', 'clapT', 'coilT', 'kamaT', 'conjT', 'rayWarm', 'holding'] as const;

/** Whatever `f` was winding up is off. (`placing`: also what they were about to build.) */
export function stopWindup(f: Fighter, placing = true): void {
  for (const k of WINDUPS) if (placing || k !== 'holding') f.vars[k] = 0;
}

/** How far along the heavy move is that `f` is winding up (1 = ready to land), or 0 if there's none. */
export function winding(t: Tuning, f: Fighter): number {
  const v = f.vars;
  const up = (now: number, whole: number) => (now > 0 ? Math.max(0.01, Math.min(1, now / Math.max(0.01, whole))) : 0);
  const jump = t.shifter.cobra.coil.distance / t.shifter.cobra.coil.speed;
  const kama = t.shinobi.kusarigama;
  return Math.max(
    v.strikeT > 0 ? 1 : 0,
    up(v.hamT, t.builder.hammer.windup),
    up(v.lungeT, t.fencer.lunge.minCharge),
    v.batT > 0.12 ? up(v.batT, t.slugger.bat.holdTime) : 0, // (sooner, and it could still be an ordinary swing)
    up(v.clapT, t.shifter.gorilla.clap.windup),
    v.coilT > jump ? up(t.shifter.cobra.coil.windup + jump - v.coilT, t.shifter.cobra.coil.windup) : 0,
    v.kamaT > kama.swingTime ? up(kama.windup + kama.swingTime - v.kamaT, kama.windup) : 0,
    v.rayWarm > 0 && !v.rayOn ? up(v.rayWarm, t.refractor.ray.warmup) : 0,
  );
}

/** Someone is about to be hit. Did they kick just in time? (Called by applyDamage.) */
export function stopped(world: World, f: Fighter, sourceId: number, hit: Hit): boolean {
  const v = f.vars;
  v.braced = 0;
  if (!hit.heavy || !(v.catchT > 0) || sourceId === f.id) return false;
  const by = world.fighters.find((o) => o.id === sourceId);
  const angle = by ? DMath.atan2(by.y - f.y, by.x - f.x) : f.aimAngle;
  v.braced = 1; // (no shove, no hitstun: see status.ts)
  countered(world, f, angle, 1);
  if (hit.close && by) stagger(world, by);
  return true;
}

/** A heavy move that got stopped: it's off, and they're stunned. */
export function stagger(world: World, by: Fighter): void {
  stopWindup(by);
  stun(world, by, world.options.kick.stun);
  emitFx(world, 'ring', by.x, by.y, '#ffffff', 60, 0.25);
}

/** A heavy move that hit nobody: a small stun, for whoever did it. */
export function whiff(world: World, tuning: Tuning, f: Fighter): void {
  stun(world, f, tuning.player.smallStun, false);
}

/** The kick worked: a moment of safety, the next kick right away, and the biggest noise in the game (render/juice.ts). `power` = of what was sent back. */
export function countered(world: World, f: Fighter, angle: number, power: number): void {
  const k = world.options.kick;
  const v = f.vars;
  v.kickWon = 1;
  v.catchT = Math.min(v.catchT, 0.05); // (long enough for something right behind it)
  setKickCooldown(f, k.again);
  f.invulnT = Math.max(f.invulnT, k.safe);
  const out = f.radius + 14;
  world.events.push({ type: 'counter', fighterId: f.id, x: f.x + DMath.cos(angle) * out, y: f.y + DMath.sin(angle) * out, angle, power });
}

/** `kickTotal` = how long this wait is in all, for whoever shows it filling up. */
export function setKickCooldown(f: Fighter, seconds: number): void {
  f.kickCd = f.vars.kickTotal = seconds;
}
