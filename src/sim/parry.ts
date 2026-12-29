/**
 * The parry (left Shift): every class has it. Press it just before a heavy ATTACK hits you (heavy.ts): a hammer, a lunge,
 * a leap... It does nothing to you, and whoever did it staggers. (Things flying at you are for the kick: kick.ts.)
 * Press it and nothing heavy comes: you're stunned, wide open. That's what fakes are for:
 * press it during your OWN wind-up and that move is called off, but the other player only saw it coming.
 * Fighter variables: parryT = seconds left in which it works, parryDone = 1 once it did, parryCd = seconds until the next,
 * parryMissT = seconds left of the stun for missing (looks), braced = 1 if the last hit was parried.
 * Numbers: tuning.parry
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PlayerInput, World } from './types.ts';
import { stopWindup, winding } from './heavy.ts';
import { emitFx, emitSound } from './events.ts';

/** In the middle of something that has to finish first. */
const BUSY = ['kickT', 'recoverT', 'mountT', 'rollingT', 'gloveT', 'gloveThrowT', 'bladeT', 'kamaT', 'hookId', 'vanishT', 'leapT', 'digT', 'dashT', 'rollT', 'stepT', 'lungeGo', 'lungeBack', 'lungeFake', 'coilT', 'conjT', 'strikeT', 'fallT'] as const;

export function runParry(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const p = tuning.parry;
  const v = f.vars;
  v.parryCd = Math.max(0, (v.parryCd ?? 0) - dt);
  v.parryMissT = Math.max(0, (v.parryMissT ?? 0) - dt);
  v.fakedT = Math.max(0, (v.fakedT ?? 0) - dt);
  if (v.parryT > 0) {
    if (f.stunT > 0 || f.pullById) return void (v.parryT = 0); // (something else got them first)
    v.parryT = Math.max(0, v.parryT - dt);
    if (v.parryT > 0 || v.parryDone) return;
    // Nothing came.
    f.stunT = Math.max(f.stunT, p.missStun);
    v.parryMissT = p.missStun;
    v.parryCd = p.missStun;
    emitSound(world, 'guard_break', f.x, f.y);
    return;
  }

  if (!input.buttons.parry || f.prevButtons.parry || f.stunT > 0 || f.pullById) return;
  // Called off: a fake. (Not once it's on its way.)
  if (!(v.strikeT > 0) && (winding(tuning, f) > 0 || v.batT > 0)) {
    if (v.coilT > 0 || v.kamaT > 0) f.cooldowns.secondary = Math.min(f.cooldowns.secondary, p.fakeCooldown); // (those start theirs at once)
    stopWindup(f);
    v.fakedT = 0.25;
    v.lockT = Math.max(v.lockT ?? 0, p.fakeDelay);
    emitSound(world, 'guard_up', f.x, f.y);
    return;
  }
  if (!tuning.rules.parry || v.parryCd > 0 || f.hitstunT > 0 || BUSY.some((k) => v[k] > 0)) return;
  v.holding = 0;
  f.placing = null;
  v.parryT = p.window;
  v.parryDone = 0;
  emitSound(world, 'guard_up', f.x, f.y);
  emitFx(world, 'ring', f.x, f.y, '#ffffff', f.radius + 24, 0.15);
}
