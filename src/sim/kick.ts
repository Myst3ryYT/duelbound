/**
 * The kick (F): every class has it. It makes room:
 *  - a long, wide shove for anyone in front of you. It also interrupts whatever heavy move they were winding up.
 *  - furniture, crates, barrels and tumbleweeds that are standing around become YOURS and fly where you're aiming.
 *    (What's already flying at you has to be parried instead: parry.ts.)
 * It can't be parried, and it doesn't go through walls.
 * Numbers: tuning.kick
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PlayerInput, World } from './types.ts';
import { applyDamage } from './damage.ts';
import { stopWindup } from './heavy.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { emitFeat, emitFx, emitSound } from './events.ts';
import { inArc } from './math.ts';
import { pathHits } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { DMath } from './dmath.ts';
import { canHit, sameTeam } from './teams.ts';

export function runKick(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const k = tuning.kick;
  const v = f.vars;
  if (f.stunT > 0 || f.pullById || v.mountT > 0 || v.parryT > 0) return void (v.kickT = 0); // (no kicking from the saddle)
  if (!tuning.rules.kick) {
    f.kickCd = 99; // switched off by the match rules
    return;
  }
  const pressed = input.buttons.kick && !f.prevButtons.kick;
  if (pressed && f.kickCd <= 0 && f.hitstunT <= 0 && !(v.lockT > 0) && !(v.recoverT > 0)) {
    f.kickCd = k.cooldown;
    v.kickT = k.windup;
    emitSound(world, 'hammer_swing', f.x, f.y);
  }
  if (v.kickT > 0 && f.hitstunT <= 0) {
    v.kickT -= dt;
    if (v.kickT <= 0) land(world, tuning, f);
  }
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
      if (DMath.hypot(o.vx, o.vy) > k.standing) continue; // flying: too late for that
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
