/**
 * The kick (F): every class has it. It makes room:
 *  - a long, wide shove for anyone in front of you. It also interrupts whatever heavy move they were winding up.
 *  - furniture, crates, barrels and tumbleweeds that are standing around become YOURS and fly where you're aiming.
 *  - big things flying at you go back where you're aiming, harder every time (press it just before they hit). Then the kick
 *    is ready again at once, so you can volley. A thrown bat or a baseball is only knocked away.
 * It can't be parried, and it doesn't go through walls. Attacks are what the parry is for (parry.ts).
 * Numbers: tuning.kick
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, PlayerInput, World } from './types.ts';
import { applyDamage } from './damage.ts';
import { stopWindup } from './heavy.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { emitFeat, emitFx, emitSound } from './events.ts';
import { clamp, dist, inArc } from './math.ts';
import { pathHits } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { DMath } from './dmath.ts';
import { canHit, sameTeam } from './teams.ts';

export function runKick(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const k = tuning.kick;
  const v = f.vars;
  if (f.stunT > 0 || f.pullById || v.mountT > 0 || v.parryT > 0) return void (v.kickT = v.catchT = 0); // (no kicking from the saddle)
  if (!tuning.rules.kick) {
    f.kickCd = 99; // switched off by the match rules
    return;
  }
  const pressed = input.buttons.kick && !f.prevButtons.kick;
  if (pressed && f.kickCd <= 0 && f.hitstunT <= 0 && !(v.lockT > 0) && !(v.recoverT > 0)) {
    f.kickCd = k.cooldown;
    v.kickT = k.windup;
    v.catchT = k.catchTime;
    emitSound(world, 'hammer_swing', f.x, f.y);
  }
  if (v.catchT > 0) {
    v.catchT = Math.max(0, v.catchT - dt);
    sendBack(world, tuning, f);
  }
  if (v.kickT > 0 && f.hitstunT <= 0) {
    v.kickT -= dt;
    if (v.kickT <= 0) land(world, tuning, f);
  }
}

const BIG = (o: PhysObject): boolean => !!getObjectKind(o.kind)?.big;

/** Is this an enemy thing flying at `f` that would hurt? */
export function flyingAt(world: World, tuning: Tuning, f: Fighter, o: PhysObject): boolean {
  if (sameTeam(world, o.ownerId, f.id) || DMath.hypot(o.vx, o.vy) < tuning.kick.standing / 2) return false;
  if (!o.armed && o.kind !== 'sheriff_bramble') return false; // (a tumbleweed always hurts)
  return (f.x - o.x) * o.vx + (f.y - o.y) * o.vy > 0;
}

/** Send back everything flying at us that's within reach, from any side. */
function sendBack(world: World, tuning: Tuning, f: Fighter): void {
  const k = tuning.kick;
  let power = 0; // of the strongest thing we sent back (0 = nothing)
  let n = 0;
  for (const o of world.objects) {
    if (!flyingAt(world, tuning, f, o) || dist(o.x, o.y, f.x, f.y) > f.radius + k.catchReach + o.radius) continue;
    if (!BIG(o)) {
      // The Slugger's bat or ball: out of the way, and harmless.
      o.armed = 0;
      o.curveT = 0;
      o.vx = DMath.cos(f.aimAngle) * k.shoveSpeed;
      o.vy = DMath.sin(f.aimAngle) * k.shoveSpeed;
      if (getObjectKind(o.kind)?.flies) o.life = 0; // (the bat: gone, and back with him a little late)
      power = Math.max(power, 1);
      continue;
    }
    const speed = clamp(DMath.hypot(o.vx, o.vy) * k.backSpeed, k.backMin, k.backMax);
    const a = f.aimAngle + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 0.07; // (two at once: they fan out a little)
    n++;
    o.ownerId = f.id;
    // It leaves from right in front of us.
    o.x = f.x + DMath.cos(a) * (f.radius + o.radius + 4);
    o.y = f.y + DMath.sin(a) * (f.radius + o.radius + 4);
    o.vx = DMath.cos(a) * speed;
    o.vy = DMath.sin(a) * speed;
    o.armed = 1;
    o.power = Math.min(k.maxPower, Math.max(1, o.power) * k.backDamage);
    if (!getObjectKind(o.kind)?.prop) o.life = k.takenLife; // (long enough to fly, not long enough to pile up)
    power = Math.max(power, o.power);
  }
  if (!power) return;
  f.kickCd = k.again;
  f.invulnT = Math.max(f.invulnT, k.safe);
  const out = f.radius + 14;
  world.events.push({ type: 'parry', fighterId: f.id, x: f.x + DMath.cos(f.aimAngle) * out, y: f.y + DMath.sin(f.aimAngle) * out, angle: f.aimAngle, power });
}

/** The foot arrives: shove whoever and whatever is in front of us. */
function land(world: World, tuning: Tuning, f: Fighter): void {
  const k = tuning.kick;
  const [dx, dy] = [DMath.cos(f.aimAngle), DMath.sin(f.aimAngle)];
  const reaches = (x: number, y: number, size: number) =>
    inArc(f, f.aimAngle, k.range, k.arcDegrees, x, y, size) && !world.placeables.some((p) => pathHits(p, f.x, f.y, x, y, 0) >= 0);

  let hit = false;
  for (const target of world.fighters) {
    if (!canHit(world, f.id, target) || target.invulnT > 0 || !reaches(target.x, target.y, target.radius)) continue;
    applyDamage(world, target, k.damage, f.id);
    if (target.hp <= 0) emitFeat(world, 'boot', f.id);
    applyHitstun(target, tuning.hitstun.kick, tuning.world.tickRate);
    applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), k.knockback);
    stopWindup(target, false);
    hit = true;
  }
  for (const o of world.objects) {
    const kind = getObjectKind(o.kind);
    if (!kind?.big || o.air > 0 || !reaches(o.x, o.y, o.radius)) continue;
    if (!sameTeam(world, o.ownerId, f.id)) {
      if (DMath.hypot(o.vx, o.vy) > k.standing) continue; // flying: see sendBack
      o.ownerId = f.id;
    }
    o.armed = 1;
    o.power = Math.max(1, o.power);
    if (!kind.prop) o.life = Math.min(o.life, k.takenLife);
    o.air = o.curveT = 0;
    o.vx = dx * k.shoveSpeed;
    o.vy = dy * k.shoveSpeed;
    hit = true;
  }
  const out = f.radius + k.range * 0.6;
  emitFx(world, 'burst', f.x + dx * out, f.y + dy * out, '#ffffff', 34, 0.15);
  if (hit) emitSound(world, 'hammer_hit', f.x, f.y);
}
