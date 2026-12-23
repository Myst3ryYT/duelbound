/**
 * The kick (F): every class has it. It does two jobs:
 *  - a quick shove for anyone standing too close. It also interrupts a hammer being wound up,
 *    and knocks away furniture and tumbleweeds that are just standing there.
 *  - THE PARRY. For a moment after pressing F, anything thrown at you (flung furniture, bricks,
 *    tumbleweeds) and any hammer swing is turned around. Thrown things fly back at whoever you're
 *    aiming at, harder every time. A parried hammer leaves its owner staggered.
 * A parry gives you your kick straight back, so two good players can volley a couch.
 * Numbers: tuning.kick
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, PlayerInput, Projectile, World } from './types.ts';
import { applyDamage } from './damage.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { emitFx, emitSound } from './events.ts';
import { clamp, dist } from './math.ts';
import { hammerDanger } from './classes/builder/hammer.ts';

/** Shots that count as thrown things, so a kick can parry them. Bullets and beams can't be. */
const THROWN = new Set(['builder_brick', 'dummy_shot']);
const MIN_SPEED = 150; // slower than this, an object is just standing around

export function runKick(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const k = tuning.kick;
  const v = f.vars;
  v.parryT = Math.max(0, (v.parryT ?? 0) - dt);
  if (f.stunT > 0 || f.pullById) {
    v.kickT = v.parryT = 0;
    return;
  }

  const pressed = input.buttons.kick && !f.prevButtons.kick;
  if (pressed && f.kickCd <= 0 && f.hitstunT <= 0 && !(v.lockT > 0) && !(v.recoverT > 0)) {
    f.kickCd = k.cooldown;
    v.kickT = k.windup;
    v.parryT = k.parryWindow;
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
  /** Inside the kick's arc? (Right on top of us always counts.) */
  const inArc = (x: number, y: number, size: number) => {
    const d = dist(f.x, f.y, x, y);
    if (d > f.radius + k.range + size) return false;
    const diff = Math.atan2(y - f.y, x - f.x) - f.aimAngle;
    return d <= f.radius + size || Math.abs(Math.atan2(Math.sin(diff), Math.cos(diff))) <= (k.arcDegrees * Math.PI) / 360;
  };

  let hit = false;
  for (const target of world.fighters) {
    if (target.id === f.id || target.invulnT > 0 || !inArc(target.x, target.y, target.radius)) continue;
    applyDamage(world, target, k.damage, f.id);
    applyHitstun(target, tuning.hitstun.kick, tuning.world.tickRate);
    applyKnockback(target, Math.atan2(target.y - f.y, target.x - f.x), k.knockback);
    target.vars.hamT = target.vars.strikeT = 0; // a wound-up hammer is knocked out of their hands
    hit = true;
  }
  for (const o of world.objects) {
    if (!inArc(o.x, o.y, o.radius)) continue;
    // Their furniture becomes ours and hurts them a little if it bumps into them.
    if (o.ownerId !== f.id) {
      o.armed = 1;
      o.power = k.shovePower;
      o.traveled = 0;
    }
    o.ownerId = f.id;
    o.vx = Math.cos(f.aimAngle) * k.shoveSpeed;
    o.vy = Math.sin(f.aimAngle) * k.shoveSpeed;
    hit = true;
  }
  emitFx(world, 'burst', f.x + Math.cos(f.aimAngle) * (f.radius + 20), f.y + Math.sin(f.aimAngle) * (f.radius + 20), '#ffffff', 22, 0.15);
  if (hit) emitSound(world, 'hammer_hit', f.x, f.y);
}

/** Is this a thrown thing coming at `f`? */
function comingAt(f: Fighter, o: PhysObject | Projectile): boolean {
  if (o.ownerId === f.id || Math.hypot(o.vx, o.vy) < MIN_SPEED) return false;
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
    const speed = clamp(Math.hypot(o.vx, o.vy) * k.parrySpeedup, k.parryMinSpeed, k.parryMaxSpeed);
    const a = f.aimAngle + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.07; // (a volley of bricks fans out a little)
    n++;
    o.ownerId = f.id;
    o.switchT = 0;
    // It leaves from right in front of us.
    o.x = f.x + Math.cos(a) * (f.radius + o.radius + 4);
    o.y = f.y + Math.sin(a) * (f.radius + o.radius + 4);
    o.vx = Math.cos(a) * speed;
    o.vy = Math.sin(a) * speed;
    if ('behavior' in o) {
      o.damage = o.damageFar = o.damageClose = o.damage * k.parryDamage;
      o.traveled = 0;
      o.startSpeed = speed;
      power = Math.max(power, k.parryDamage);
    } else {
      o.armed = 1;
      o.traveled = tuning.builder.furniture.flingFullRange; // always at full strength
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
  world.events.push({ type: 'parry', fighterId: f.id, x: f.x + Math.cos(angle) * out, y: f.y + Math.sin(angle) * out, angle, power });
}

/** A hammer is about to hit `f`. True if they parried it (the Builder is staggered). */
export function parryHammer(world: World, tuning: Tuning, f: Fighter, builder: Fighter): boolean {
  if (!(f.vars.parryT > 0)) return false;
  const a = Math.atan2(builder.y - f.y, builder.x - f.x);
  builder.stunT = Math.max(builder.stunT, tuning.kick.stagger);
  parried(world, tuning, f, a, 1);
  return true;
}

/** Something `f` could parry soon: the thing's id, and seconds until the kick can reach it. */
export interface ParryCue {
  id: number;
  t: number;
}

/** The next thing to parry (within `horizon` seconds), for the warning ring, the rising sound and the bots. */
export function nextParry(world: World, tuning: Tuning, f: Fighter, horizon: number): ParryCue | null {
  let best: ParryCue | null = null;
  const add = (id: number, t: number) => {
    if (t <= horizon && (!best || t < best.t)) best = { id, t };
  };
  for (const o of [...world.objects, ...world.projectiles]) {
    if (!comingAt(f, o)) continue;
    const speed = Math.hypot(o.vx, o.vy);
    const miss = Math.abs((f.x - o.x) * o.vy - (f.y - o.y) * o.vx) / speed; // how far past us it will fly
    if (miss > f.radius + o.radius + 12) continue;
    add(o.id, Math.max(0, dist(o.x, o.y, f.x, f.y) - f.radius - tuning.kick.parryReach - o.radius) / speed);
  }
  for (const b of world.fighters) {
    const t = b.id === f.id ? null : hammerDanger(world, tuning, b, f);
    if (t !== null) add(-b.id, t);
  }
  return best;
}
