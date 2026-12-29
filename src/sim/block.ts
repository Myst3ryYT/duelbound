/**
 * The block (Left Shift): every class has it. Hold it to put your guard up towards the crosshair:
 *  - hits from the front do far less, and don't shove or stagger you. From behind you're wide open.
 *  - you walk slowly and can't attack. A dash or a kick drops it for a moment.
 *  - the guard wears down: a little when it goes up and while you hold it, more with every hit. It comes back
 *    a moment after you let go. If it runs out it BREAKS: you're stunned, and can't block until it's full again.
 * What beats it: walking around it, and a hit with `wear: Infinity` (BREAKS), which goes right through and breaks it.
 * Everyone's kick does that, and so does something bigger of nearly every class (see BREAKS in their files).
 * Ropes, chains and the like (`pass`) catch you as if you weren't blocking.
 * Fighter variables: blocking = 1 while it's up, guardUsed = how much of the guard is gone, guardWait = seconds until
 * it starts coming back, guardBroken = 1 until it's full again, braced = 1 if the last hit this tick was blocked.
 * Numbers: tuning.block
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PlayerInput, World } from './types.ts';
import { DMath } from './dmath.ts';
import { emitFx, emitSound } from './events.ts';

/** How a hit gets on with a block. */
export interface Hit {
  from?: { x: number; y: number }; // where it came from (default: whoever did it)
  wear?: number; // how hard it is on a guard, 1 = normal, Infinity = breaks it
  pass?: boolean; // a guard doesn't help at all
}
export const BREAKS: Hit = { wear: Infinity };
export const PASSES: Hit = { pass: true };

/** Being wound up: putting the guard up cancels these. */
export const WINDUPS = ['hamT', 'strikeT', 'batT', 'lungeT', 'clapT', 'punchT', 'coilT', 'hayT', 'holding'] as const;
/** In the middle of something that has to finish first. */
const BUSY = ['kickT', 'recoverT', 'mountT', 'rollingT', 'gloveT', 'gloveThrowT', 'bladeT', 'kamaT', 'hookId', 'vanishT', 'leapT', 'digT', 'dashT', 'rollT', 'dartT', 'lungeGo', 'lungeBack', 'lungeFake', 'fallT', 'silenced'] as const;

export function runBlock(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const b = tuning.block;
  const v = f.vars;
  const fresh = (a: 'kick' | 'mobility') => input.buttons[a] && !f.prevButtons[a];
  const free = f.stunT <= 0 && f.hitstunT <= 0 && !f.pullById && !(f.rootedT > 0 && !(v.pinnedT > 0)) && !BUSY.some((k) => v[k] > 0);
  const leaving = (fresh('kick') && f.kickCd <= 0) || (fresh('mobility') && f.cooldowns.mobility <= 0);
  const was = v.blocking > 0;
  v.blocking = tuning.rules.block && input.buttons.block && free && !leaving && !v.guardBroken ? 1 : 0;

  if (v.blocking) {
    if (!was) {
      for (const k of WINDUPS) v[k] = 0;
      v.guardUsed = (v.guardUsed ?? 0) + b.raise;
      emitSound(world, 'guard_up', f.x, f.y);
    }
    v.guardUsed += b.drain * dt;
    v.guardWait = b.refillDelay;
    if (v.guardUsed >= b.guard) breakGuard(world, f);
    return;
  }
  if (!(v.guardUsed > 0)) return;
  v.guardWait = Math.max(0, (v.guardWait ?? 0) - dt);
  if (v.guardWait > 0) return;
  v.guardUsed = Math.max(0, v.guardUsed - b.refill * dt);
  if (v.guardUsed <= 0 && v.guardBroken) {
    v.guardBroken = 0;
    emitSound(world, 'guard_back', f.x, f.y);
  }
}

/** The guard gives way. */
function breakGuard(world: World, f: Fighter): void {
  const b = world.options.block;
  const v = f.vars;
  v.blocking = v.braced = 0;
  v.guardBroken = 1;
  v.guardUsed = b.guard;
  v.guardWait = b.refillDelay;
  f.stunT = Math.max(f.stunT, b.breakStun);
  emitFx(world, 'ring', f.x, f.y, '#43b4ff', 80, 0.3);
  emitFx(world, 'burst', f.x, f.y, '#ffffff', 60, 0.35);
  emitSound(world, 'guard_break', f.x, f.y);
}

/** Someone is hit for `amount`: how much of it gets past their guard. (Called by applyDamage.) */
export function guarded(world: World, f: Fighter, amount: number, sourceId: number, hit: Hit): number {
  const v = f.vars;
  if (v.braced) v.braced = 0;
  if (!(v.blocking > 0) || hit.pass || sourceId === f.id) return amount;
  if (hit.wear === Infinity) {
    breakGuard(world, f);
    return amount;
  }
  const b = world.options.block;
  const from = hit.from ?? world.fighters.find((o) => o.id === sourceId);
  if (!from) return amount;
  const off = DMath.cos(DMath.atan2(from.y - f.y, from.x - f.x) - f.aimAngle);
  if (off < DMath.cos((b.arcDegrees * Math.PI) / 360)) return amount; // from behind
  v.guardUsed += amount * (1 - b.takes) * b.wear * (hit.wear ?? 1);
  if (v.guardUsed >= b.guard) breakGuard(world, f);
  else {
    v.braced = 1; // (no shove, no hitstun: see status.ts)
    const at = f.radius + 14;
    emitFx(world, 'burst', f.x + DMath.cos(f.aimAngle) * at, f.y + DMath.sin(f.aimAngle) * at, '#43b4ff', 16, 0.2);
    emitSound(world, 'guard_hit', f.x, f.y);
  }
  return amount * b.takes;
}
