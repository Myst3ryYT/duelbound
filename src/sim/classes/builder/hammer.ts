/**
 * BUILDER - RC - Sledge Hammer (instant, melee)
 * A big swing in front of the Builder. Everything in the swing:
 *  - enemy players take damage
 *  - your own brick walls break instantly and fire their bricks straight out of the wall (on the crosshair's side)
 *  - your own furniture gets flung the way you're facing (it hurts the enemy it hits)
 *  - enemy structures and furniture take heavy damage
 * Numbers: tuning.builder.hammer (bricks: tuning.builder.wall)
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, Placeable, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { closestPoint, damagePlaceable, removePlaceable, isBuilt } from '../../placeables.ts';
import { damageObject } from '../../objects.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';

export const hammer: AbilityDef = {
  id: 'builder_hammer',
  name: 'Sledge Hammer',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_builder_hammer',
  cooldown: (t) => t.builder.hammer.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    if (f.vars.swingT > 0) f.vars.swingT = Math.max(0, f.vars.swingT - dt); // swing animation
    if (!pressed || !isReady(f, slot)) return;
    const h = tuning.builder.hammer;
    f.vars.swingT = h.swingTime;
    f.vars.swingAngle = f.aimAngle;

    /** Is the point (x, y), with some extra size, inside the swing? */
    const inSwing = (x: number, y: number, size: number) => {
      const d = dist(f.x, f.y, x, y);
      if (d > f.radius + h.range + size) return false;
      if (d < f.radius + size) return true; // right on top of us
      let diff = Math.atan2(y - f.y, x - f.x) - f.aimAngle;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      return Math.abs(diff) <= (h.arcDegrees * Math.PI) / 360;
    };

    let hitSomething = false;
    for (const target of world.fighters) {
      if (target.id === f.id || target.invulnT > 0 || !inSwing(target.x, target.y, target.radius)) continue;
      applyDamage(world, target, h.damage, f.id);
      applyHitstun(target, tuning.hitstun.hammer, tuning.world.tickRate);
      applyKnockback(target, Math.atan2(target.y - f.y, target.x - f.x), h.knockback);
      hitSomething = true;
    }
    for (const p of [...world.placeables]) {
      const c = closestPoint(p, f.x, f.y);
      if (!inSwing(c.x, c.y, p.radius)) continue;
      hitSomething = true;
      if (p.ownerId === f.id && p.kind === 'builder_wall') {
        if (isBuilt(p, tuning)) breakWall(world, tuning, f, p);
      }
      else if (p.ownerId !== f.id) damagePlaceable(world, p, h.structureDamage);
    }
    for (const o of world.objects) {
      if (!inSwing(o.x, o.y, o.radius)) continue;
      hitSomething = true;
      if (o.ownerId === f.id && o.kind.startsWith('builder_furniture')) {
        if (tuning.builder.furniture.life - o.life < tuning.build.time) continue; // still being put together
        // Fling it!
        o.vx = Math.cos(f.aimAngle) * h.flingSpeed;
        o.vy = Math.sin(f.aimAngle) * h.flingSpeed;
        o.armed = 1;
      } else if (o.maxHp <= 0) {
        // Not breakable (a tumbleweed): knock it away.
        const a = Math.atan2(o.y - f.y, o.x - f.x);
        o.vx = Math.cos(a) * h.flingSpeed;
        o.vy = Math.sin(a) * h.flingSpeed;
      } else if (o.ownerId !== f.id) damageObject(world, o, h.structureDamage);
    }

    startCooldown(world, f, slot, h.cooldown);
    emitSound(world, hitSomething ? 'hammer_hit' : 'hammer_swing', f.x, f.y);
  },
};

/** Smash one of your own walls: it's gone, and its bricks fly the way you're facing. */
function breakWall(world: World, tuning: Tuning, f: Fighter, p: Placeable): void {
  const w = tuning.builder.wall;
  const count = Math.max(1, Math.round(w.bricks));
  // Bricks leave straight out of the wall, on whichever side the crosshair is.
  const wallAngle = Math.atan2(p.y2 - p.y1, p.x2 - p.x1);
  let out = wallAngle + Math.PI / 2;
  if (Math.cos(out) * (f.aimX - p.x) + Math.sin(out) * (f.aimY - p.y) < 0) out += Math.PI;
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
