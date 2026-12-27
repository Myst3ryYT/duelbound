/**
 * BOXER - RC - Step In (instant, melee), and Step Out
 * Shoots forward to the crosshair and hits whoever is there with a body shot, stopping right in front of them. Nothing
 * can touch him on the way. For a moment after, right click again shoots him back out, away from the crosshair, just as safely.
 * Walls and structures stop him. A stun ends it.
 * Fighter variables: dartT = seconds left of the way in or out, dartDX / dartDY = direction, dartHits = 1 on the way in,
 * outT = seconds in which he can still step out.
 * Numbers: tuning.boxer.stepIn
 */
import type { AbilityDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { targets } from '../shared/melee.ts';
import { footwork } from './jab.ts';

export const darting = (f: Fighter): boolean => f.vars.dartT > 0;

export const stepIn: AbilityDef = {
  id: 'boxer_step',
  name: 'Step In',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_boxer_step',
  cooldown: (t) => t.boxer.stepIn.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned, dt }) {
    const s = tuning.boxer.stepIn;
    const v = f.vars;
    v.outT = Math.max(0, (v.outT ?? 0) - dt);
    if (stunned || f.pullById) v.dartT = 0;
    if (v.dartT > 0) return move(world, tuning, f, dt);
    if (!pressed || stunned || f.pullById || f.rootedT > 0) return;

    if (v.outT > 0) {
      v.outT = 0;
      go(f, f.aimAngle + Math.PI, s.outDistance / s.speed);
      emitSound(world, 'step_out', f.x, f.y);
    } else if (isReady(f, slot)) {
      go(f, f.aimAngle, clamp(dist(f.x, f.y, f.aimX, f.aimY), s.minDistance, s.distance) / s.speed);
      v.dartHits = 1;
      v.outT = s.outTime;
      startCooldown(world, f, slot, s.cooldown);
      emitSound(world, 'step_in', f.x, f.y);
    }
  },
};

function go(f: Fighter, angle: number, seconds: number): void {
  const v = f.vars;
  v.dartDX = DMath.cos(angle);
  v.dartDY = DMath.sin(angle);
  v.dartT = seconds;
  v.dartHits = v.dashT = 0;
  f.kbVx = f.kbVy = 0;
}

function move(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const s = tuning.boxer.stepIn;
  const v = f.vars;
  const step = Math.min(dt, v.dartT) * s.speed;
  v.dartT = Math.max(0, v.dartT - dt);
  f.x += v.dartDX * step;
  f.y += v.dartDY * step;
  f.rootedT = Math.max(f.rootedT, dt * 1.5);
  f.invulnT = Math.max(f.invulnT, dt * 1.5);
  if (!v.dartHits) return;
  const hit = targets(world, f, (x, y, size) => dist(f.x, f.y, x, y) < f.radius + size + s.reach);
  if (!hit.length) return;
  for (const t of hit) {
    applyDamage(world, t, s.damage, f.id);
    applyHitstun(t, tuning.hitstun.stepIn, tuning.world.tickRate);
    emitSound(world, 'body_shot', t.x, t.y);
  }
  v.dartT = v.dartHits = 0; // stop right here
  v.jabT = tuning.boxer.punch.swingTime;
  v.jabA = f.aimAngle;
  v.jabKind = 0;
  footwork(tuning, f);
}
