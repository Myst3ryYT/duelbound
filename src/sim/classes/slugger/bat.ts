/**
 * SLUGGER - LC - Bat (instant, melee / object)
 * Tap: swing. It hits the enemy in front of you, and any baseball in reach flies where you're aiming.
 * Hold for a moment and let go: throw the bat. It spins out, stops, and comes back to you, hitting the enemy
 * once on each trip and sending the ball at your crosshair if it runs into it. No bat, no swinging.
 * If a glove catches it, you get it back a moment later.
 * Fighter variables: batT = seconds held so far (0 = not), batSwingT = seconds left of the swing,
 * batAngle = its direction, batHit / batBall = 1 once this swing (or trip) hit the enemy / the ball,
 * batId = the bat that's out there (0 = in our hands), batAwayT = seconds until it turns around,
 * batLostT = seconds it has been gone.
 * Numbers: tuning.slugger.bat
 */
import { HEAVY } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ObjectKindDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { closestPoint, damagePlaceable, distanceTo } from '../../placeables.ts';
import { damageObject, spawnObject } from '../../objects.ts';
import { emitSound } from '../../events.ts';
import { dist, inArc } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { BALL, smash } from './ball.ts';
import { pitch } from './curveball.ts';
import { canHit, sameTeam } from '../../teams.ts';

export const BAT = 'slugger_bat';

export const bat: AbilityDef = {
  id: 'slugger_bat',
  name: 'Bat',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_slugger_bat',
  cooldown: (t) => t.slugger.bat.cooldown,

  update(ctx) {
    const { world, tuning, fighter: f, input, slot, pressed, dt } = ctx;
    const b = tuning.slugger.bat;
    const v = f.vars;
    if (v.batSwingT > 0) {
      swing(world, tuning, f);
      v.batSwingT = Math.max(0, v.batSwingT - dt);
    }
    if (f.stunT > 0 || f.pullById || v.dashT > 0 || v.gloveT > 0) v.batT = 0; // interrupted

    if (v.batT > 0) {
      if (input.buttons[slot]) {
        const before = v.batT;
        v.batT += dt;
        if (before < b.holdTime && v.batT >= b.holdTime) emitSound(world, 'hammer_ready', f.x, f.y);
      } else {
        const long = v.batT >= b.holdTime;
        v.batT = v.batHit = v.batBall = 0;
        if (long) throwBat(world, tuning, f);
        else {
          v.batSwingT = b.swingTime;
          v.batAngle = f.aimAngle;
          startCooldown(world, f, slot, b.cooldown);
          emitSound(world, 'bat_swing', f.x, f.y);
          swing(world, tuning, f);
        }
      }
    } else if (pressed && v.hand) pitch(ctx, -1); // holding the ball: a curveball to the left
    else if (pressed && isReady(f, slot) && !v.batId && !(v.gloveT > 0)) v.batT = dt;
  },
};

/** The swing hits everything in front of us once, for as long as the bat is moving. */
function swing(world: World, tuning: Tuning, f: Fighter): void {
  const b = tuning.slugger.bat;
  const v = f.vars;
  const first = v.batSwingT === b.swingTime;
  const reach = (x: number, y: number, size: number) => inArc(f, v.batAngle, b.range, b.arcDegrees, x, y, size);

  for (const target of world.fighters) {
    if (!canHit(world, f.id, target) || v.batHit || target.invulnT > 0 || !reach(target.x, target.y, target.radius)) continue;
    v.batHit = 1;
    applyDamage(world, target, b.damage, f.id);
    applyHitstun(target, tuning.hitstun.bat, tuning.world.tickRate);
    applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), b.knockback);
    emitSound(world, 'bat_hit', target.x, target.y);
  }
  for (const o of world.objects) {
    if (!inArc(f, v.batAngle, b.range + (o.kind === BALL ? b.ballReach : 0), o.kind === BALL ? b.ballArc : b.arcDegrees, o.x, o.y, o.radius)) continue;
    if (o.kind === BALL) {
      if (v.batBall) continue;
      v.batBall = 1;
      smash(world, tuning, f, o, DMath.atan2(f.aimY - o.y, f.aimX - o.x));
    } else if (first && o.ownerId !== f.id && o.kind !== BAT) {
      if (o.maxHp > 0) {
        if (sameTeam(world, o.ownerId, f.id)) continue;
        damageObject(world, o, b.structureDamage);
      }
      else {
        o.vx = DMath.cos(v.batAngle) * b.throwSpeed; // a tumbleweed: knock it away
        o.vy = DMath.sin(v.batAngle) * b.throwSpeed;
      }
      emitSound(world, 'bat_hit', o.x, o.y);
    }
  }
  if (!first) return;
  for (const p of [...world.placeables]) {
    const c = closestPoint(p, f.x, f.y);
    if (!sameTeam(world, p.ownerId, f.id) && reach(c.x, c.y, p.radius)) damagePlaceable(world, p, b.structureDamage);
  }
}

function throwBat(world: World, tuning: Tuning, f: Fighter): void {
  const b = tuning.slugger.bat;
  const dx = DMath.cos(f.aimAngle);
  const dy = DMath.sin(f.aimAngle);
  const o = spawnObject(world, { ownerId: f.id, kind: BAT, x: f.x + dx * f.radius, y: f.y + dy * f.radius, vx: dx * b.throwSpeed, vy: dy * b.throwSpeed, radius: b.throwSize, life: 99 });
  o.armed = 1;
  f.vars.batId = o.id;
  f.vars.batAwayT = b.throwDistance / b.throwSpeed;
  f.vars.batLostT = 0;
  emitSound(world, 'bat_throw', f.x, f.y);
}

/** Every tick while the bat is out there: fly, turn around, come home. */
export function updateBat(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const b = tuning.slugger.bat;
  const v = f.vars;
  if (!v.batId) return;
  const o = world.objects.find((x) => x.id === v.batId);

  if (!o || o.ownerId !== f.id) {
    // Caught by a glove: we only get it back after a moment.
    v.batLostT += dt;
    if (v.batLostT < b.lostTime) return;
    v.batLostT = 0;
    if (!o) {
      v.batId = 0;
      emitSound(world, 'bat_catch', f.x, f.y);
      return;
    }
    o.ownerId = f.id;
    o.power = 1;
    v.batAwayT = 0;
    turnBack(f);
    o.armed = 1;
  }

  // The ball: off it goes, straight at the crosshair.
  for (const q of world.objects) {
    if (q.kind !== BALL || v.batBall || dist(q.x, q.y, o.x, o.y) > q.radius + o.radius + b.ballReach) continue;
    v.batBall = 1;
    smash(world, tuning, f, q, DMath.atan2(f.aimY - q.y, f.aimX - q.x));
  }

  if (v.batAwayT > 0) {
    v.batAwayT -= dt;
    // A wall or an enemy structure stops it early.
    const s = tuning.world.arenaSize - o.radius - 1;
    let stopped = o.x <= o.radius + 1 || o.y <= o.radius + 1 || o.x >= s || o.y >= s;
    for (const p of [...world.placeables]) {
      if (sameTeam(world, p.ownerId, f.id) || distanceTo(p, o.x, o.y) > p.radius + o.radius) continue;
      damagePlaceable(world, p, b.structureDamage);
      stopped = true;
    }
    if (v.batAwayT <= 0 || stopped) {
      v.batAwayT = 0;
      turnBack(f);
      o.armed = 1;
      o.vx = o.vy = 0;
    }
    return;
  }

  // Hanging there for a blink, then back to us, over everything.
  v.batBackT += dt;
  if (v.batBackT < b.hang) return;
  if (v.batBackT - dt < b.hang) v.batBall = 0; // on the way back it can hit the ball again
  const d = dist(o.x, o.y, f.x, f.y) || 1;
  if (d < f.radius + o.radius) {
    world.objects = world.objects.filter((x) => x !== o);
    v.batId = 0;
    startCooldown(world, f, 'primary', b.catchDelay);
    emitSound(world, 'bat_catch', f.x, f.y);
    return;
  }
  o.vx = ((f.x - o.x) / d) * b.returnSpeed;
  o.vy = ((f.y - o.y) / d) * b.returnSpeed;
}

/** The end of the way out. */
function turnBack(f: Fighter): void {
  f.vars.batBackT = 0;
  f.vars.batBall = 1;
}

export const batObject: ObjectKindDef = {
  kind: BAT,
  flies: true,
  restitution: () => 0.5,
  friction: () => 0,
  onTouch(world, tuning, o, f) {
    if (!o.armed || !canHit(world, o.ownerId, f)) return false;
    const b = tuning.slugger.bat;
    if (!applyDamage(world, f, b.throwDamage * o.power, o.ownerId, HEAVY)) return !(o.armed = 0); // parried: it drops on the spot, and comes back late
    applyHitstun(f, tuning.hitstun.bat, tuning.world.tickRate);
    applyKnockback(f, DMath.atan2(o.vy, o.vx), b.throwKnockback);
    emitSound(world, 'bat_hit', f.x, f.y);
    o.armed = 0; // once per trip
    return false;
  },
};
