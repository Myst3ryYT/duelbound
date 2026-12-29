/**
 * The parry (left Shift): every class has it. Press it just before something HEAVY hits you (heavy.ts):
 *  - big things flying at you (furniture, crates, barrels, tumbleweeds) go back at whoever you're aiming at, harder every time.
 *    Two good players can volley a couch.
 *  - a swing, a charge or a grab does nothing to you, and if they're right there it staggers them.
 * Press it and nothing heavy comes: you're stunned, wide open. That's what fakes are for:
 * press it during your OWN wind-up and that move is called off, but the other player only saw it coming.
 * Fighter variables: parryT = seconds left in which it works, parryDone = 1 once it did, parryCd = seconds until the next,
 * parryMissT = seconds left of the stun for missing (looks), braced = 1 if the last hit was parried.
 * Numbers: tuning.parry
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, PlayerInput, World } from './types.ts';
import { parried, stopWindup, winding } from './heavy.ts';
import { emitFx, emitSound } from './events.ts';
import { clamp, dist } from './math.ts';
import { flingDanger } from './classes/builder/hammer.ts';
import { pathHits } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { DMath } from './dmath.ts';
import { sameTeam } from './teams.ts';

const MIN_SPEED = 150; // slower than this, an object is just standing around

/** In the middle of something that has to finish first. */
const BUSY = ['kickT', 'recoverT', 'mountT', 'rollingT', 'gloveT', 'gloveThrowT', 'bladeT', 'kamaT', 'hookId', 'vanishT', 'leapT', 'digT', 'dashT', 'rollT', 'stepT', 'lungeGo', 'lungeBack', 'lungeFake', 'coilT', 'strikeT', 'fallT'] as const;

export function runParry(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const p = tuning.parry;
  const v = f.vars;
  v.parryCd = Math.max(0, (v.parryCd ?? 0) - dt);
  v.parryMissT = Math.max(0, (v.parryMissT ?? 0) - dt);
  v.fakedT = Math.max(0, (v.fakedT ?? 0) - dt);
  if (v.parryT > 0) {
    if (f.stunT > 0 || f.pullById) return void (v.parryT = 0); // (something else got them first)
    parryThrown(world, tuning, f);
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

/** Is this a big thing, thrown at `f`? */
function comingAt(world: World, f: Fighter, o: PhysObject): boolean {
  if (sameTeam(world, o.ownerId, f.id) || DMath.hypot(o.vx, o.vy) < MIN_SPEED) return false;
  if (!getObjectKind(o.kind)?.big || (!o.armed && o.kind !== 'sheriff_bramble')) return false;
  return (f.x - o.x) * o.vx + (f.y - o.y) * o.vy > 0;
}

/** Send back everything thrown at us that's within reach. */
function parryThrown(world: World, tuning: Tuning, f: Fighter): void {
  const k = tuning.parry;
  const reach = f.radius + k.reach;
  let power = 0; // of the strongest thing we sent back (0 = nothing)
  let n = 0;
  for (const o of world.objects) {
    if (!comingAt(world, f, o) || dist(o.x, o.y, f.x, f.y) > reach + o.radius) continue;
    const speed = clamp(DMath.hypot(o.vx, o.vy) * k.speedup, k.minSpeed, k.maxSpeed);
    const a = f.aimAngle + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.07; // (two at once: they fan out a little)
    n++;
    o.ownerId = f.id;
    // It leaves from right in front of us.
    o.x = f.x + DMath.cos(a) * (f.radius + o.radius + 4);
    o.y = f.y + DMath.sin(a) * (f.radius + o.radius + 4);
    o.vx = DMath.cos(a) * speed;
    o.vy = DMath.sin(a) * speed;
    o.armed = 1;
    o.power = Math.min(k.maxPower, Math.max(1, o.power) * k.damage);
    if (!getObjectKind(o.kind)?.prop) o.life = tuning.kick.takenLife; // (long enough to fly, not long enough to pile up)
    power = Math.max(power, o.power);
  }
  if (power > 0) parried(world, f, f.aimAngle, power);
}

/** Is there a structure between this thing and `f`? */
function blocked(world: World, o: PhysObject, f: Fighter): boolean {
  return world.placeables.some((p) => pathHits(p, o.x, o.y, f.x, f.y, o.radius * 0.5) >= 0);
}

/** Something `f` could parry soon: the thing's id, and seconds until the kick can reach it. */
export interface ParryCue {
  id: number;
  t: number;
}

/**
 * The next thing to parry (within `horizon` seconds), for the hint and the bots. Only things that will
 * really hit: not what flies past or what hits a wall on the way.
 */
export function nextParry(world: World, tuning: Tuning, f: Fighter, horizon: number): ParryCue | null {
  if (!tuning.rules.parry) return null;
  let best: ParryCue | null = null;
  const add = (id: number, t: number) => {
    if (t <= horizon && (!best || t < best.t)) best = { id, t };
  };
  for (const o of world.objects) {
    if (!comingAt(world, f, o)) continue;
    // Seen from where we're walking: stepping out of its way counts too.
    const vx = o.vx - f.vx;
    const vy = o.vy - f.vy;
    const speed = DMath.hypot(vx, vy);
    const d = dist(o.x, o.y, f.x, f.y);
    if (speed < MIN_SPEED || (f.x - o.x) * vx + (f.y - o.y) * vy <= 0) continue;
    if (Math.abs((f.x - o.x) * vy - (f.y - o.y) * vx) / speed > f.radius + o.radius) continue; // it flies past
    if (blocked(world, o, f)) continue;
    add(o.id, Math.max(0, d - f.radius - tuning.parry.reach - o.radius) / speed);
  }
  // Ropes and chains on their way.
  for (const p of world.projectiles) {
    if ((p.behavior !== 'lasso' && p.behavior !== 'tie') || sameTeam(world, p.ownerId, f.id)) continue;
    const speed = DMath.hypot(p.vx, p.vy) || 1;
    const along = ((f.x - p.x) * p.vx + (f.y - p.y) * p.vy) / speed;
    if (along > 0 && Math.abs((f.x - p.x) * p.vy - (f.y - p.y) * p.vx) / speed < f.radius + p.radius) add(p.id, Math.max(0, along - f.radius) / speed);
  }
  for (const b of world.fighters) {
    const t = sameTeam(world, b.id, f.id) ? null : flingDanger(world, tuning, b, f);
    if (t !== null) add(-b.id, t);
  }
  return best;
}
