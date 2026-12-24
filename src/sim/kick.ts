/**
 * The kick (F): every class has it. It does two jobs:
 *  - a quick shove for anyone standing too close. It also interrupts a hammer being wound up,
 *    and knocks away furniture and tumbleweeds that are just standing there.
 *  - THE PARRY. For a moment after pressing F, anything thrown at you (flung furniture, bricks,
 *    tumbleweeds, a baseball or bat) and any hammer swing is turned around. Thrown things fly back at whoever you're
 *    aiming at, harder every time. A parried hammer leaves its owner staggered.
 * A parry gives you your kick straight back, so two good players can volley a couch.
 * Numbers: tuning.kick
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, PlayerInput, Projectile, World } from './types.ts';
import { applyDamage } from './damage.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { emitFx, emitSound } from './events.ts';
import { clamp, dist, inArc } from './math.ts';
import { hammerDanger } from './classes/builder/hammer.ts';
import { pathHits } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { DMath } from './dmath.ts';

/** Shots that count as thrown things, so a kick can parry them. Bullets and beams can't be. */
const THROWN = new Set(['builder_brick', 'slugger_return', 'dummy_shot']);
const MIN_SPEED = 150; // slower than this, an object is just standing around

export function runKick(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const k = tuning.kick;
  const v = f.vars;
  v.parryT = Math.max(0, (v.parryT ?? 0) - dt);
  if (f.stunT > 0 || f.pullById) {
    v.kickT = v.parryT = 0;
    return;
  }

  if (!tuning.rules.kick) {
    f.kickCd = 99; // switched off by the match rules
    return;
  }
  const pressed = input.buttons.kick && !f.prevButtons.kick;
  if (pressed && f.kickCd <= 0 && f.hitstunT <= 0 && !(v.lockT > 0) && !(v.recoverT > 0)) {
    f.kickCd = k.cooldown;
    v.kickT = k.windup;
    v.parryT = tuning.rules.parry ? k.parryWindow : 0;
    emitSound(world, 'hammer_swing', f.x, f.y);
  }
  if (v.parryT > 0) parryThrown(world, tuning, f);
  if (v.kickT > 0 && f.hitstunT <= 0) {
    v.kickT -= dt;
    if (v.kickT <= 0) land(world, tuning, f);
  }
}

/** The foot arrives: shove whoever and whatever is in front of us. */
function land(world: World, tuning: Tuning, f: Fighter): void {
  const k = tuning.kick;
  const reaches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, k.range, k.arcDegrees, x, y, size);

  let hit = false;
  for (const target of world.fighters) {
    if (target.id === f.id || target.invulnT > 0 || !reaches(target.x, target.y, target.radius)) continue;
    applyDamage(world, target, k.damage, f.id);
    applyHitstun(target, tuning.hitstun.kick, tuning.world.tickRate);
    applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), k.knockback);
    target.vars.hamT = target.vars.strikeT = target.vars.batT = 0; // a wound-up hammer or bat is knocked out of their hands
    hit = true;
  }
  for (const o of world.objects) {
    if (!reaches(o.x, o.y, o.radius)) continue;
    // Their furniture becomes ours and hurts them a little if it bumps into them.
    if (o.ownerId !== f.id) {
      o.armed = 1;
      o.power = k.shovePower;
    }
    o.ownerId = f.id;
    o.air = o.curveT = 0;
    o.vx = DMath.cos(f.aimAngle) * k.shoveSpeed;
    o.vy = DMath.sin(f.aimAngle) * k.shoveSpeed;
    hit = true;
  }
  emitFx(world, 'burst', f.x + DMath.cos(f.aimAngle) * (f.radius + 20), f.y + DMath.sin(f.aimAngle) * (f.radius + 20), '#ffffff', 22, 0.15);
  if (hit) emitSound(world, 'hammer_hit', f.x, f.y);
}

/** Is this a thrown thing coming at `f`? */
function comingAt(f: Fighter, o: PhysObject | Projectile): boolean {
  if (o.ownerId === f.id || DMath.hypot(o.vx, o.vy) < MIN_SPEED) return false;
  if ('behavior' in o ? !THROWN.has(o.kind) : !o.armed && o.kind !== 'sheriff_bramble') return false;
  return (f.x - o.x) * o.vx + (f.y - o.y) * o.vy > 0;
}

/** Send back everything thrown at us that's within reach. */
function parryThrown(world: World, tuning: Tuning, f: Fighter): void {
  const k = tuning.kick;
  const reach = f.radius + k.parryReach;
  let power = 0; // of the strongest thing we sent back (0 = nothing)
  let n = 0;
  for (const o of [...world.objects, ...world.projectiles]) {
    if (!comingAt(f, o) || dist(o.x, o.y, f.x, f.y) > reach + o.radius) continue;
    const speed = clamp(DMath.hypot(o.vx, o.vy) * k.parrySpeedup, k.parryMinSpeed, k.parryMaxSpeed);
    const a = f.aimAngle + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.07; // (a volley of bricks fans out a little)
    n++;
    o.ownerId = f.id;
    // It leaves from right in front of us.
    o.x = f.x + DMath.cos(a) * (f.radius + o.radius + 4);
    o.y = f.y + DMath.sin(a) * (f.radius + o.radius + 4);
    o.vx = DMath.cos(a) * speed;
    o.vy = DMath.sin(a) * speed;
    if ('behavior' in o) {
      o.damage *= k.parryDamage;
      o.traveled = 0;
      o.startSpeed = speed;
      power = Math.max(power, k.parryDamage);
    } else {
      o.armed = 1;
      o.curveT = 0;
      o.power = Math.min(k.parryMaxPower, Math.max(1, o.power) * k.parryDamage);
      o.life = Math.max(o.life, 3);
      power = Math.max(power, o.power);
    }
  }
  if (power > 0) parried(world, tuning, f, f.aimAngle, power);
}

/** The reward: kick again right away, a moment of safety, and the biggest noise in the game (see juice.ts). */
function parried(world: World, tuning: Tuning, f: Fighter, angle: number, power: number): void {
  const k = tuning.kick;
  f.kickCd = k.parryCooldown;
  f.vars.kickT = 0; // the foot was used for the parry
  f.vars.parryT = Math.min(f.vars.parryT, 0.05); // (long enough for the rest of a volley of bricks)
  f.invulnT = Math.max(f.invulnT, k.parrySafe);
  const out = f.radius + 14;
  world.events.push({ type: 'parry', fighterId: f.id, x: f.x + DMath.cos(angle) * out, y: f.y + DMath.sin(angle) * out, angle, power });
}

/** A hammer is about to hit `f`. True if they parried it (the Builder is staggered). */
export function parryHammer(world: World, tuning: Tuning, f: Fighter, builder: Fighter): boolean {
  if (!(f.vars.parryT > 0)) return false;
  const a = DMath.atan2(builder.y - f.y, builder.x - f.x);
  builder.stunT = Math.max(builder.stunT, tuning.kick.stagger);
  parried(world, tuning, f, a, 1);
  return true;
}

/** Is there a structure between this thing and `f`? */
function blocked(world: World, o: PhysObject | Projectile, f: Fighter): boolean {
  return world.placeables.some((p) => ('behavior' in o ? p.ownerId !== o.ownerId || p.blocksOwn : true) && pathHits(p, o.x, o.y, f.x, f.y, o.radius * 0.5) >= 0);
}

/** Something `f` could parry soon: the thing's id, and seconds until the kick can reach it. */
export interface ParryCue {
  id: number;
  t: number;
}

/**
 * The next thing to parry (within `horizon` seconds), for the hint and the bots. Only things that will
 * really hit: not what flies past, what stops short, or what hits a wall on the way.
 */
export function nextParry(world: World, tuning: Tuning, f: Fighter, horizon: number): ParryCue | null {
  if (!tuning.rules.kick || !tuning.rules.parry) return null;
  let best: ParryCue | null = null;
  const add = (id: number, t: number) => {
    if (t <= horizon && (!best || t < best.t)) best = { id, t };
  };
  for (const o of [...world.objects, ...world.projectiles]) {
    if (!comingAt(f, o)) continue;
    // Seen from where we're walking: stepping out of its way counts too.
    const vx = o.vx - f.vx;
    const vy = o.vy - f.vy;
    const speed = DMath.hypot(vx, vy);
    const d = dist(o.x, o.y, f.x, f.y);
    if (speed < MIN_SPEED || (f.x - o.x) * vx + (f.y - o.y) * vy <= 0) continue;
    if (Math.abs((f.x - o.x) * vy - (f.y - o.y) * vx) / speed > f.radius + o.radius) continue; // it flies past
    if ('behavior' in o && o.slowRange > 0 && o.slowRange - o.traveled < d) continue; // it stops short
    if ('behavior' in o && o.ownerId !== f.id && blocked(world, o, f)) continue;
    if (!('behavior' in o) && ((o.kind === 'slugger_ball' && DMath.hypot(o.vx, o.vy) < tuning.slugger.ball.minSpeed) || (!getObjectKind(o.kind)?.flies && blocked(world, o, f)))) continue;
    add(o.id, Math.max(0, d - f.radius - tuning.kick.parryReach - o.radius) / speed);
  }
  for (const b of world.fighters) {
    const t = b.id === f.id ? null : hammerDanger(world, tuning, b, f);
    if (t !== null) add(-b.id, t);
  }
  return best;
}
