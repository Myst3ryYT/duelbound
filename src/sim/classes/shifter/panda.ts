/**
 * SHIFTER, as a PANDA: keeps his distance, and eats bamboo to get his health back.
 *  - LC Blowdart (hold): a plain dart out of a bamboo pipe.
 *  - RC Roll: curls up and rolls off towards the crosshair, bouncing off walls and structures. He knocks over
 *    whoever he rolls into, and eats his own bamboo on the way: the only thing that heals him.
 *    The movement keys bend his path, and it's all about momentum: rolling straight on or through wide, smooth
 *    turns makes him faster and faster, and so does bowling someone over. Pulling him round sharply (a key more than
 *    tuning.shifter.panda.roll.smooth degrees away from where he's going) turns him quicker, but costs speed.
 *    The faster he is, the harder he hits. Someone with the Cobra's venom in them bursts: extra damage, extra speed. All he can do meanwhile is swap (swap.ts); otherwise he's dizzy for a moment after.
 *  - C Bamboo: see bamboo.ts
 * Fighter variables: rollingT = seconds left, rollX / rollY = direction, rollV = speed, ramCd = until he can bump someone again.
 * Numbers: tuning.shifter.panda
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, PlayerInput, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { whiff } from '../../heavy.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { distanceTo, passes, removePlaceable, surfaceNormal } from '../../placeables.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { hurt } from './animals.ts';
import { targets } from '../shared/melee.ts';
import { BAMBOO, busy, PANDA } from './names.ts';

export const blowdart: AbilityDef = {
  id: 'shifter_blowdart',
  name: 'Blowdart',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_shifter_blowdart',
  cooldown: (t) => t.shifter.panda.dart.interval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot) || busy(f)) return;
    const d = tuning.shifter.panda.dart;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'shifter_dart',
      behavior: 'shifter_dart',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + 20),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + 20),
      angle: f.aimAngle,
      speed: d.speed,
      radius: d.size,
      damage: d.damage,
      physics: d.physics,
      life: d.range / d.speed,
      from: { x: f.x, y: f.y },
    });
    startCooldown(world, f, slot, d.interval);
    emitSound(world, 'blowdart', f.x, f.y);
  },
};

export const roll: AbilityDef = {
  id: 'shifter_roll',
  name: 'Roll',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_roll',
  cooldown: (t) => t.shifter.panda.roll.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const r = tuning.shifter.panda.roll;
    const v = f.vars;
    if (!(v.rollingT > 0)) {
      if (!pressed || !isReady(f, slot) || busy(f) || f.pullById) return;
      v.rollingT = r.duration;
      v.rollV = r.speed;
      v.rollX = DMath.cos(f.aimAngle);
      v.rollY = DMath.sin(f.aimAngle);
      v.ramCd = v.holding = v.rammed = 0;
      startCooldown(world, f, slot, r.cooldown);
      emitSound(world, 'panda_roll', f.x, f.y);
    }
    v.rollingT -= dt;
    if (v.rollingT <= 0 || f.stunT > 0 || f.pullById) {
      v.rollingT = 0;
      if (!v.rammed) whiff(world, tuning, f); // bowled nobody over
      return;
    }
    f.rootedT = Math.max(f.rootedT, dt * 2); // no walking...
    v.recoverT = Math.max(v.recoverT, dt * 2); // ...or anything else
    if (f.hitstunT > 0) return;
    steer(tuning, f, input, dt);
    f.x += v.rollX * v.rollV * dt;
    f.y += v.rollY * v.rollV * dt;
    f.vx = v.rollX * v.rollV; // (so others can see how fast he's going)
    f.vy = v.rollY * v.rollV;
    bounce(world, tuning, f);
    ram(world, tuning, f, dt);
  },
};

/** Turn towards where the movement keys point, and gain or lose speed for it. */
function steer(tuning: Tuning, f: Fighter, input: PlayerInput, dt: number): void {
  const r = tuning.shifter.panda.roll;
  const v = f.vars;
  if (Math.abs(input.moveX) < 0.01 && Math.abs(input.moveY) < 0.01) {
    v.rollV = Math.min(r.maxSpeed, v.rollV + r.gain * dt);
    return;
  }
  const len = DMath.hypot(input.moveX, input.moveY);
  const [mx, my] = [input.moveX / len, input.moveY / len];
  const off = DMath.atan2(v.rollX * my - v.rollY * mx, v.rollX * mx + v.rollY * my);
  const smooth = (r.smooth * Math.PI) / 180;
  const sharp = clamp((Math.abs(off) - smooth) / (Math.PI - smooth), 0, 1); // 0 = a smooth turn, 1 = the way he came
  v.rollV = sharp > 0 ? Math.max(r.minSpeed, v.rollV - r.brake * (0.4 + sharp) * dt) : Math.min(r.maxSpeed, v.rollV + r.gain * dt);
  const most = (r.turn * (1 + sharp * 1.5) * Math.PI * dt) / 180;
  const a = DMath.atan2(v.rollY, v.rollX) + clamp(off, -most, most);
  v.rollX = DMath.cos(a);
  v.rollY = DMath.sin(a);
}

/** Off the arena walls and off structures. His own bamboo he eats. */
function bounce(world: World, tuning: Tuning, f: Fighter): void {
  const v = f.vars;
  const size = tuning.world.arenaSize;
  let hit = false;
  if ((f.x < f.radius && v.rollX < 0) || (f.x > size - f.radius && v.rollX > 0)) {
    v.rollX = -v.rollX;
    hit = true;
  }
  if ((f.y < f.radius && v.rollY < 0) || (f.y > size - f.radius && v.rollY > 0)) {
    v.rollY = -v.rollY;
    hit = true;
  }
  f.x = clamp(f.x, f.radius, size - f.radius);
  f.y = clamp(f.y, f.radius, size - f.radius);
  for (const p of [...world.placeables]) {
    const overlap = f.radius + p.radius - distanceTo(p, f.x, f.y);
    if (overlap <= 0 || passes(world, p, f.id)) continue;
    if (p.kind === BAMBOO && p.ownerId === f.id) {
      removePlaceable(world, p);
      f.hp = Math.min(f.maxHp, f.hp + tuning.shifter.panda.bamboo.heal);
      emitFx(world, 'ring', f.x, f.y, '#7ae89a', 60, 0.35);
      emitSound(world, 'bamboo_eat', f.x, f.y);
      continue;
    }
    const n = surfaceNormal(p, f.x, f.y);
    f.x += n.x * overlap;
    f.y += n.y * overlap;
    const into = v.rollX * n.x + v.rollY * n.y;
    if (into >= 0) continue;
    v.rollX -= 2 * into * n.x;
    v.rollY -= 2 * into * n.y;
    hit = true;
  }
  if (hit) emitSound(world, 'panda_bounce', f.x, f.y);
}

/** Bowl people over. */
function ram(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const r = tuning.shifter.panda.roll;
  f.vars.ramCd = Math.max(0, f.vars.ramCd - dt);
  if (f.vars.ramCd > 0) return;
  for (const t of targets(world, f, (x, y, s) => dist(f.x, f.y, x, y) <= f.radius + s + 6)) {
    const power = Math.min(r.maxPower, f.vars.rollV / r.speed); // 1 = the speed he starts with
    const pop = t.vars.venomT > 0 && t.vars.venomBy === f.id;
    hurt(world, t, r.damage * power + (pop ? r.popDamage : 0), f, PANDA);
    applyHitstun(t, tuning.hitstun.trample, tuning.world.tickRate);
    applyKnockback(t, DMath.atan2(t.y - f.y, t.x - f.x), r.knockback * power);
    f.vars.rollV = Math.min(r.maxSpeed, f.vars.rollV + r.hitGain + (pop ? r.popGain : 0));
    f.vars.ramCd = r.ramDelay;
    f.vars.rammed = 1;
    emitSound(world, 'panda_ram', t.x, t.y);
    if (!pop) continue;
    t.vars.venomT = 0;
    emitFx(world, 'ring', t.x, t.y, '#9be84a', 130, 0.35);
    emitSound(world, 'venom_pop', t.x, t.y);
  }
}
