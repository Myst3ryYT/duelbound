/**
 * BUILDER - RC - Sledge Hammer (hold to wind up, let go to swing, melee)
 * Hold the button to raise the hammer (you walk slower and can't shoot). Let go once it's fully up and it
 * comes down on whatever is in front; let go too early and nothing happens. Both players see the area
 * it will hit. Once it's swinging you can't turn it, and missing everything leaves you open for a moment.
 * Being kicked, stunned or dashing interrupts it. The swing can be parried (sim/parry.ts), the furniture it flings can be kicked back (sim/kick.ts).
 * Everything in the swing:
 *  - enemy players take damage
 *  - your own brick walls break instantly and fire their bricks straight out of the wall (on the crosshair's side)
 *  - your own furniture gets flung the way you're facing (it hurts the enemy it hits, as long as it's still going fast)
 *  - crates and barrels fly the same way, whoever's they are
 *  - enemy structures and furniture take heavy damage
 * Fighter variables: hamT = seconds wound up so far (0 = not), strikeT = seconds until the swing lands.
 * Numbers: tuning.builder.hammer (bricks: tuning.builder.wall)
 */
import { HEAVY_CLOSE } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, PhysObject, Placeable, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { closestPoint, damagePlaceable, removePlaceable, isBuilt } from '../../placeables.ts';
import { damageObject } from '../../objects.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitFx, emitSound } from '../../events.ts';
import { inArc } from '../../math.ts';
import { isProp } from '../../props.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';

export const hammer: AbilityDef = {
  id: 'builder_hammer',
  name: 'Sledge Hammer',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_builder_hammer',
  cooldown: (t) => t.builder.hammer.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const h = tuning.builder.hammer;
    const v = f.vars;
    if (v.swingT > 0) v.swingT = Math.max(0, v.swingT - dt); // swing animation
    if (f.stunT > 0 || f.pullById || v.dashT > 0 || f.placing) v.hamT = v.strikeT = 0; // interrupted

    if (v.strikeT > 0) {
      v.strikeT -= dt;
      if (v.strikeT <= 0) swing(world, tuning, f);
    } else if (v.hamT > 0) {
      if (input.buttons[slot]) {
        const before = v.hamT;
        v.hamT += dt;
        if (before < h.windup && v.hamT >= h.windup) emitSound(world, 'hammer_ready', f.x, f.y);
      } else {
        // Let go: swing if it was all the way up, otherwise just put it down again.
        if (v.hamT >= h.windup) {
          v.strikeT = h.strikeTime;
          v.swingAngle = f.aimAngle; // no turning it from here on
          v.swingT = h.swingTime;
          emitSound(world, 'hammer_swing', f.x, f.y);
        }
        v.hamT = 0;
      }
    } else if (pressed && isReady(f, slot)) {
      v.hamT = dt;
      emitSound(world, 'hammer_charge', f.x, f.y);
    }
    v.selfSlow = v.hamT > 0 || v.strikeT > 0 || v.recoverT > 0 ? h.slow : 1;
  },
};

/** Is the point (x, y), with some extra size, inside a swing in the direction `angle`? */
function inSwing(tuning: Tuning, f: Fighter, angle: number, x: number, y: number, size: number): boolean {
  return inArc(f, angle, tuning.builder.hammer.range, tuning.builder.hammer.arcDegrees, x, y, size);
}

/** Our furniture, and any crate or barrel, that a swing in this direction would fling (finished pieces only, unless `soon`). */
export function flingable(world: World, tuning: Tuning, f: Fighter, angle: number, soon = false): PhysObject[] {
  return world.objects.filter((o) => (isProp(o.kind) || (o.ownerId === f.id && o.kind.startsWith('builder_furniture') && (soon || tuning.builder.furniture.life - o.life >= tuning.build.time))) && inSwing(tuning, f, angle, o.x, o.y, o.radius));
}

/** The hammer lands. */
function swing(world: World, tuning: Tuning, f: Fighter): void {
  const h = tuning.builder.hammer;
  const angle = f.vars.swingAngle;
  startCooldown(world, f, 'secondary', h.cooldown);

  let hitSomething = false;
  for (const target of world.fighters) {
    if (!canHit(world, f.id, target) || target.invulnT > 0 || !inSwing(tuning, f, angle, target.x, target.y, target.radius)) continue;
    applyDamage(world, target, h.damage, f.id, HEAVY_CLOSE);
    applyHitstun(target, tuning.hitstun.hammer, tuning.world.tickRate);
    applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), h.knockback);
    hitSomething = true;
  }
  for (const p of [...world.placeables]) {
    const c = closestPoint(p, f.x, f.y);
    if (!inSwing(tuning, f, angle, c.x, c.y, p.radius)) continue;
    hitSomething = true;
    if (p.ownerId === f.id && p.kind === 'builder_wall') {
      if (isBuilt(p, tuning)) breakWall(world, tuning, f, p);
    } else if (!sameTeam(world, p.ownerId, f.id)) damagePlaceable(world, p, h.structureDamage);
  }
  for (const o of flingable(world, tuning, f, angle)) {
    o.vx = DMath.cos(angle) * h.flingSpeed;
    o.vy = DMath.sin(angle) * h.flingSpeed;
    o.armed = 1;
    o.power = 1;
    o.ownerId = f.id;
    hitSomething = true;
  }
  for (const o of world.objects) {
    if ((sameTeam(world, o.ownerId, f.id) || isProp(o.kind)) && o.maxHp > 0) continue; // (done above)
    if (!inSwing(tuning, f, angle, o.x, o.y, o.radius)) continue;
    hitSomething = true;
    if (o.maxHp > 0) damageObject(world, o, h.structureDamage);
    else {
      // Not breakable (a tumbleweed, a baseball): knock it away. The ball is ours now.
      if (o.kind === 'slugger_ball') o.ownerId = f.id;
      o.air = o.curveT = 0;
      const a = DMath.atan2(o.y - f.y, o.x - f.x);
      o.vx = DMath.cos(a) * h.flingSpeed;
      o.vy = DMath.sin(a) * h.flingSpeed;
    }
  }

  if (hitSomething) emitSound(world, 'hammer_hit', f.x, f.y);
  else f.vars.recoverT = h.missRecovery; // whiffed: wide open
}

/** Smash one of your own walls: it's gone, and its bricks fly the way you're facing. */
function breakWall(world: World, tuning: Tuning, f: Fighter, p: Placeable): void {
  const w = tuning.builder.wall;
  const count = Math.max(1, Math.round(w.bricks));
  // Bricks leave straight out of the wall, on whichever side the crosshair is.
  const wallAngle = DMath.atan2(p.y2 - p.y1, p.x2 - p.x1);
  let out = wallAngle + Math.PI / 2;
  if (DMath.cos(out) * (f.aimX - p.x) + DMath.sin(out) * (f.aimY - p.y) < 0) out += Math.PI;
  for (let i = 0; i < count; i++) {
    const k = count === 1 ? 0.5 : i / (count - 1); // spread the bricks along the wall
    // Random-looking spread, worked out from the tick so it's the same on every computer.
    const wobble = (((world.tick * 37 + i * 53) % 11) / 10 - 0.5) * ((w.brickSpread * Math.PI) / 180);
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'builder_brick',
      x: p.x1 + (p.x2 - p.x1) * k,
      y: p.y1 + (p.y2 - p.y1) * k,
      angle: out + wobble,
      speed: w.brickSpeed,
      radius: w.brickSize,
      damage: w.brickDamage,
      physics: w.brickPhysics,
      slowRange: w.brickRange,
    });
  }
  removePlaceable(world, p);
  emitFx(world, 'burst', p.x, p.y, '#c0583a', 50, 0.35);
  emitSound(world, 'wall_break', p.x, p.y);
}

/**
 * Seconds until a hammer `b` is winding up could hit `f`, directly or with a piece of furniture
 * lined up with them. Null if it can't. (He can also hold it up for longer than that.)
 */
export function hammerDanger(world: World, tuning: Tuning, b: Fighter, f: Fighter, swingOnly = false): number | null {
  const s = coming(tuning, b);
  return s && inSwing(tuning, b, s.angle, f.x, f.y, f.radius) ? s.left : swingOnly ? null : flingDanger(world, tuning, b, f);
}

/** The swing `b` is winding up: seconds until it could land, and its direction. */
function coming(tuning: Tuning, b: Fighter): { left: number; angle: number } | null {
  const h = tuning.builder.hammer;
  const { hamT = 0, strikeT = 0, swingAngle } = b.vars;
  if (hamT <= 0 && strikeT <= 0) return null;
  return strikeT > 0 ? { left: strikeT, angle: swingAngle } : { left: Math.max(0, h.windup - hamT) + h.strikeTime, angle: b.aimAngle };
}

/** The same, for the furniture alone (that's what can be kicked back). */
export function flingDanger(world: World, tuning: Tuning, b: Fighter, f: Fighter): number | null {
  const h = tuning.builder.hammer;
  const s = coming(tuning, b);
  if (!s) return null;
  const { left, angle } = s;
  for (const o of flingable(world, tuning, b, angle, true)) {
    const along = (f.x - o.x) * DMath.cos(angle) + (f.y - o.y) * DMath.sin(angle);
    const miss = Math.abs((f.x - o.x) * DMath.sin(angle) - (f.y - o.y) * DMath.cos(angle));
    if (along > 0 && miss < f.radius + o.radius + 12) return left + Math.max(0, along - f.radius - tuning.kick.catchReach - o.radius) / h.flingSpeed;
  }
  return null;
}
