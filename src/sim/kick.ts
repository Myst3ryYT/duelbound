/**
 * The kick (F): every class has it, and it's the one answer to everything that isn't a shot. Pressed:
 *  - whoever is in front of you is shoved a long way. If they were winding up a heavy move (heavy.ts), it's off: they're
 *    stunned instead, and stay where you can reach them.
 *  - a heavy attack that lands just after you pressed does nothing to you, and whoever did it up close is stunned.
 *  - big things flying at you go back where you're aiming, harder every time. A thrown bat or a baseball is only knocked away.
 *  - furniture, crates, barrels and tumbleweeds that are standing around become YOURS and fly where you're aiming.
 *  - during your OWN wind-up it calls that move off: a fake. That costs no kick.
 * What you get for it: touch anything at all (a player, a thing, a wall or pillar) and the kick is back almost at once, even
 * sooner if it stopped something (so you can volley). Only kicking air costs a long wait. Everybody can see who has none (render/Renderer.ts).
 * It doesn't go through walls.
 * Fighter variables: kickT = seconds until the foot lands, catchT = seconds left in which it stops things,
 * kickWon = 1 once this kick stopped something, kickTotal = how long the wait is in all, kickAgo = seconds since the press (looks).
 * Numbers: tuning.kick
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, PlayerInput, World } from './types.ts';
import { applyDamage } from './damage.ts';
import { countered, setKickCooldown, stagger, stopWindup, winding } from './heavy.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { emitFeat, emitFx, emitSound } from './events.ts';
import { clamp, dist, inArc } from './math.ts';
import { closestPoint, damagePlaceable, pathHits } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { DMath } from './dmath.ts';
import { canHit, sameTeam } from './teams.ts';

export function runKick(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const k = tuning.kick;
  const v = f.vars;
  v.kickAgo = Math.min(9, (v.kickAgo ?? 9) + dt);
  if (f.stunT > 0 || f.pullById || v.mountT > 0) return void (v.kickT = v.catchT = 0); // (no kicking from the saddle)
  if (!tuning.rules.kick) {
    f.kickCd = 99; // switched off by the match rules
    return;
  }
  const pressed = input.buttons.kick && !f.prevButtons.kick;
  if (pressed && winding(tuning, f) > 0) return fake(world, tuning, f);
  if (pressed && f.kickCd <= 0 && f.hitstunT <= 0 && !(v.lockT > 0) && !(v.recoverT > 0)) {
    setKickCooldown(f, k.missCooldown); // (less if it hits: see land)
    v.kickWon = 0;
    v.kickT = k.windup;
    v.kickAgo = 0;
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

/** Called off: they only saw it coming. (Not once it's on its way.) */
function fake(world: World, tuning: Tuning, f: Fighter): void {
  const v = f.vars;
  if (v.strikeT > 0) return;
  const k = tuning.kick;
  if (v.coilT > 0 || v.kamaT > 0) f.cooldowns.secondary = Math.min(f.cooldowns.secondary, k.fakeCooldown); // (those start theirs at once)
  stopWindup(f);
  v.lockT = Math.max(v.lockT ?? 0, k.fakeDelay);
  emitSound(world, 'fake', f.x, f.y);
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
  countered(world, f, f.aimAngle, power);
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
    // Caught winding something up (or just now, landing it): stunned right here, instead of far away.
    const caught = winding(tuning, target) > 0;
    applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), caught || (f.vars.kickWon && target.stunT > 0) ? k.stunKnockback : k.knockback);
    if (caught) {
      stagger(world, target);
      countered(world, f, f.aimAngle, 1);
    } else stopWindup(target, false);
    hit = true;
  }
  for (const o of world.objects) {
    const kind = getObjectKind(o.kind);
    if (o.air > 0 || !reaches(o.x, o.y, o.radius)) continue;
    hit = true;
    if (!kind?.big) continue;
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
  }
  // Walls, mirrors, pillars: something to kick off from. Theirs get hurt.
  for (const p of world.placeables) {
    const c = closestPoint(p, f.x, f.y);
    if (!inArc(f, f.aimAngle, k.range, k.arcDegrees, c.x, c.y, p.radius)) continue;
    if (!p.ownerId || !sameTeam(world, p.ownerId, f.id)) damagePlaceable(world, p, k.damage);
    hit = true;
  }
  const out = f.radius + k.range * 0.6;
  emitFx(world, 'burst', f.x + dx * out, f.y + dy * out, '#ffffff', 34, 0.15);
  if (!hit) return;
  if (!f.vars.kickWon) setKickCooldown(f, k.cooldown);
  emitSound(world, 'hammer_hit', f.x, f.y);
}
