/**
 * FENCER - RC - Lunge (hold to charge, let go to go, melee)
 * Hold: he draws back, and both players see the lane he'll come down. Let go: he shoots along it, and nothing
 * can touch him on the way. The longer the charge, the further and harder.
 *  - He hits them: damage, and he springs straight back to where he started.
 *  - He misses, or runs into a wall or cover: he's left standing there, slow and dizzy, unable to do anything.
 * If his dagger is stuck in them (dagger.ts) he goes straight at them, however far away they are. They can still
 * dodge: his direction is fixed the moment he leaves.
 * Feint: while charging, tap left click. It looks and sounds exactly like letting go, but he only hops forward and
 * is still charged. Whoever dashed away from it has no dash left for the real one. Once per charge, and he can be hit.
 * Being kicked, stunned or dashing while charging interrupts it.
 * Fighter variables: lungeT = seconds charged (0 = not), lungeGo = seconds left of the way there, lungeDX / lungeDY = direction,
 * lungeFake = seconds left of a feint's hop, lungeFaked = 1 after a feint,
 * lungeX / lungeY = where he started, lungeHit = damage it will do, lungeBack = seconds left of the way back,
 * lungeBX / lungeBY = where that began, dizzyT = seconds left of being dizzy.
 * Numbers: tuning.fencer.lunge
 */
import { HEAVY_CLOSE } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { damagePlaceable, distanceTo, passes, surfaceNormal } from '../../placeables.ts';
import { damageObject } from '../../objects.ts';
import { getObjectKind } from '../registry.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { clamp, dist, lerp } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { canHit, isDown, sameTeam } from '../../teams.ts';

const STEP = 10; // world units per collision check on the way

/** Charging, on the way there, or on the way back? */
export const lunging = (f: Fighter): boolean => f.vars.lungeT > 0 || f.vars.lungeGo > 0 || f.vars.lungeBack > 0;

export const lunge: AbilityDef = {
  id: 'fencer_lunge',
  name: 'Lunge',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_fencer_lunge',
  cooldown: (t) => t.fencer.lunge.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, held, dt }) {
    const l = tuning.fencer.lunge;
    const v = f.vars;
    if (v.lungeGo > 0) return fly(world, tuning, f, dt);
    if (v.lungeBack > 0) return springBack(tuning, f, dt);
    if (f.stunT > 0 || f.pullById || v.dashT > 0) v.lungeT = 0; // interrupted
    if (!(v.lungeT > 0)) v.lungeFake = 0;
    if (v.lungeFake > 0) return hop(world, tuning, f, dt);
    if (f.hitstunT > 0) return; // (a hit only holds it up for a moment)

    if (v.lungeT >= l.minCharge && !v.lungeFaked && input.buttons.primary && !f.prevButtons.primary) {
      aimLunge(world, tuning, f);
      v.lungeFake = l.feintRange / l.speed;
      v.lungeFaked = 1;
      return;
    }

    if (v.lungeT > 0) {
      const before = v.lungeT;
      // A quick tap still draws back for a moment, so there's always something to see.
      if (held || v.lungeT < l.minCharge) {
        v.lungeT += dt;
        if (before < l.chargeTime && v.lungeT >= l.chargeTime) emitSound(world, 'hammer_ready', f.x, f.y);
      } else go(world, tuning, f);
    } else if (pressed && isReady(f, slot)) {
      v.lungeT = dt;
      v.lungeFaked = 0;
      if (v.riposteT > 0) v.lungeT = l.chargeTime; // a well timed sidestep: fully charged at once
      v.riposteT = 0;
      emitSound(world, 'lunge_charge', f.x, f.y);
    }
  },
};

/** The lunge he'd do if he let go now. `target` = who his dagger is stuck in, if he's roughly facing them. */
export function lungePlan(world: World, tuning: Tuning, f: Fighter, aim: number): { angle: number; reach: number; damage: number; target?: Fighter } {
  const l = tuning.fencer.lunge;
  const k = clamp(f.vars.lungeT / l.chargeTime, 0, 1);
  const damage = lerp(l.minDamage, l.maxDamage, k);
  const reach = lerp(l.minRange, l.maxRange, k);
  const target = world.fighters.find((o) => o.vars.daggerBy === f.id && o.vars.daggerT > 0 && DMath.cos(DMath.atan2(o.y - f.y, o.x - f.x) - aim) > 0);
  if (!target) return { angle: aim, reach, damage };
  return { angle: DMath.atan2(target.y - f.y, target.x - f.x), reach: Math.max(reach, dist(f.x, f.y, target.x, target.y) + 30), damage, target };
}

/** The start of a lunge, real or not: which way, and everything the other player sees and hears of it. */
function aimLunge(world: World, tuning: Tuning, f: Fighter) {
  const v = f.vars;
  const plan = lungePlan(world, tuning, f, f.aimAngle);
  v.lungeDX = DMath.cos(plan.angle);
  v.lungeDY = DMath.sin(plan.angle);
  v.lungeX = f.x;
  v.lungeY = f.y;
  v.stepT = 0;
  f.kbVx = f.kbVy = 0;
  emitSound(world, 'lunge_go', f.x, f.y);
  return plan;
}

function go(world: World, tuning: Tuning, f: Fighter): void {
  const plan = aimLunge(world, tuning, f);
  f.vars.lungeHit = plan.damage;
  f.vars.lungeGo = plan.reach / tuning.fencer.lunge.speed;
  f.vars.lungeT = 0;
  untouchable(f);
}

/** The feint: a short hop that stops at anything solid. */
function hop(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const v = f.vars;
  const time = Math.min(dt, v.lungeFake);
  const steps = Math.max(1, Math.ceil((tuning.fencer.lunge.speed * time) / STEP));
  const size = tuning.world.arenaSize - f.radius;
  v.lungeFake -= time;
  f.rootedT = Math.max(f.rootedT, 0.02);
  for (let i = 0; i < steps; i++) {
    const x = clamp(f.x + (v.lungeDX * tuning.fencer.lunge.speed * time) / steps, f.radius, size);
    const y = clamp(f.y + (v.lungeDY * tuning.fencer.lunge.speed * time) / steps, f.radius, size);
    const solid =
      world.placeables.some((p) => !passes(world, p, f.id) && distanceTo(p, x, y) < f.radius + p.radius) ||
      world.objects.some((o) => getObjectKind(o.kind)?.solid && dist(o.x, o.y, x, y) < f.radius + o.radius) ||
      world.fighters.some((o) => o.id !== f.id && !isDown(o) && dist(o.x, o.y, x, y) < f.radius + o.radius);
    if (solid) return;
    f.x = x;
    f.y = y;
  }
}

/** Nothing can hit him, and he can't steer. */
function untouchable(f: Fighter): void {
  f.rootedT = Math.max(f.rootedT, 0.04);
  f.invulnT = Math.max(f.invulnT, 0.04);
}

function fly(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const l = tuning.fencer.lunge;
  const v = f.vars;
  untouchable(f);
  const time = Math.min(dt, v.lungeGo);
  const steps = Math.max(1, Math.ceil((l.speed * time) / STEP));
  const size = tuning.world.arenaSize;
  for (let i = 0; i < steps; i++) {
    f.x += (v.lungeDX * l.speed * time) / steps;
    f.y += (v.lungeDY * l.speed * time) / steps;
    for (const t of world.fighters) {
      if (!canHit(world, f.id, t) || t.invulnT > 0 || dist(f.x, f.y, t.x, t.y) > f.radius + t.radius + l.tip) continue;
      return strike(world, tuning, f, t);
    }
    if (f.x < f.radius || f.y < f.radius || f.x > size - f.radius || f.y > size - f.radius) return miss(world, tuning, f);
    // Walls, mirrors, furniture: he runs right into them. (Not the ones he's leaning against while lunging away.)
    for (const p of world.placeables) {
      if (passes(world, p, f.id) || distanceTo(p, f.x, f.y) > f.radius + p.radius) continue;
      const n = surfaceNormal(p, f.x, f.y);
      if (n.x * v.lungeDX + n.y * v.lungeDY >= 0) continue;
      if (!sameTeam(world, p.ownerId, f.id)) damagePlaceable(world, p, l.structureDamage);
      return miss(world, tuning, f);
    }
    for (const o of world.objects) {
      if (!getObjectKind(o.kind)?.solid || dist(o.x, o.y, f.x, f.y) > f.radius + o.radius || (o.x - f.x) * v.lungeDX + (o.y - f.y) * v.lungeDY <= 0) continue;
      if (o.ownerId === f.id || !sameTeam(world, o.ownerId, f.id)) damageObject(world, o, l.structureDamage);
      return miss(world, tuning, f);
    }
  }
  v.lungeGo -= time;
  if (v.lungeGo <= 0.0001) miss(world, tuning, f);
}

/** Touché. */
function strike(world: World, tuning: Tuning, f: Fighter, t: Fighter): void {
  const l = tuning.fencer.lunge;
  const v = f.vars;
  const dagger = t.vars.daggerT > 0 && t.vars.daggerBy === f.id; // driven right through: more damage, and they go flying
  if (!applyDamage(world, t, v.lungeHit + (dagger ? l.daggerBonus : 0), f.id, HEAVY_CLOSE)) return miss(world, tuning, f); // they kicked just in time
  applyHitstun(t, tuning.hitstun.lunge, tuning.world.tickRate);
  applyKnockback(t, DMath.atan2(v.lungeDY, v.lungeDX), dagger ? l.daggerKnockback : l.knockback);
  if (dagger) {
    emitFeat(world, 'giveback', f.id);
    emitFx(world, 'ring', t.x, t.y, '#ffffff', 130, 0.3);
    emitSound(world, 'kama_fling', t.x, t.y);
  }
  if (dagger) t.vars.daggerT = 0; // he takes it back out
  v.lungeGo = 0;
  v.lungeBack = l.hang + l.returnTime;
  v.lungeBX = f.x;
  v.lungeBY = f.y;
  startCooldown(world, f, 'secondary', l.cooldown);
  emitFx(world, 'burst', t.x, t.y, '#ffffff', 40, 0.3);
  emitSound(world, 'lunge_hit', t.x, t.y);
}

/** Nobody there: wide open. */
function miss(world: World, tuning: Tuning, f: Fighter): void {
  const l = tuning.fencer.lunge;
  f.vars.lungeGo = 0;
  f.invulnT = f.rootedT = 0;
  f.vars.recoverT = f.vars.dizzyT = l.missTime;
  startCooldown(world, f, 'secondary', l.cooldown);
  emitSound(world, 'lunge_miss', f.x, f.y);
}

function springBack(tuning: Tuning, f: Fighter, dt: number): void {
  const l = tuning.fencer.lunge;
  const v = f.vars;
  v.lungeBack = Math.max(0, v.lungeBack - dt);
  untouchable(f);
  v.airT = v.lungeBack; // over everything
  const k = clamp(1 - v.lungeBack / Math.max(0.001, l.returnTime), 0, 1);
  f.x = lerp(v.lungeBX, v.lungeX, k);
  f.y = lerp(v.lungeBY, v.lungeY, k);
}
