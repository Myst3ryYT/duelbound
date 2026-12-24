/**
 * SLUGGER - V - Curveball (instant, object)
 * The ball is back in your hand right away, wherever it was (a fresh one: it loses the speed it had built up). Then click: left click pitches it out to the
 * left, right click to the right, and either way it curves back and crosses your line of aim exactly at the
 * crosshair. So it goes around cover. Pressing V again just drops it.
 * Fighter variables: hand = 1 while holding the ball, handT = seconds held, handX / handY = where the ball was
 * (only for drawing it fly back).
 * Numbers: tuning.slugger.curve
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityContext, AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { ownBall, putBall } from './ball.ts';

export const curveball: AbilityDef = {
  id: 'slugger_curveball',
  name: 'Curveball',
  type: 'object',
  activation: 'instant',
  icon: 'icon_slugger_curveball',
  cooldown: (t) => t.slugger.curve.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const v = f.vars;
    if (v.hand) v.handT += dt;
    if (!pressed || v.gloveT > 0) return;
    if (v.hand) {
      v.hand = 0; // changed our mind
      putBall(world, tuning, f, f.x + DMath.cos(f.aimAngle) * f.radius, f.y + DMath.sin(f.aimAngle) * f.radius);
      return;
    }
    if (!isReady(f, slot)) return;
    const o = ownBall(world, f);
    v.handX = o ? o.x : f.x;
    v.handY = o ? o.y : f.y;
    v.handT = v.popT = v.batT = 0;
    v.hand = 1;
    world.objects = world.objects.filter((x) => x !== o);
    emitSound(world, 'ball_pop', f.x, f.y);
  },
};

/**
 * The curve: an arc that leaves `angle` off to the side and crosses the line of aim again at `reach`.
 * Returns the starting direction, the turning speed (radians per second) and how long it turns.
 */
export function curvePath(t: Tuning, f: { x: number; y: number }, aimX: number, aimY: number, side: 1 | -1) {
  const c = t.slugger.curve;
  const off = (c.angle * Math.PI) / 180;
  const reach = clamp(dist(f.x, f.y, aimX, aimY), c.minReach, c.maxReach);
  const turn = (2 * DMath.sin(off) * c.speed) / reach;
  return { angle: DMath.atan2(aimY - f.y, aimX - f.x) + side * off, turn: -side * turn, time: (2 * off) / turn };
}

/** Throw the ball we're holding. side: -1 = out to the left, 1 = out to the right. */
export function pitch({ world, tuning, fighter: f }: AbilityContext, side: 1 | -1): void {
  const c = tuning.slugger.curve;
  const p = curvePath(tuning, f, f.aimX, f.aimY, side);
  f.vars.hand = 0;
  const o = putBall(world, tuning, f, f.x, f.y);
  o.vx = DMath.cos(p.angle) * c.speed;
  o.vy = DMath.sin(p.angle) * c.speed;
  o.curve = p.turn;
  o.curveT = p.time;
  o.armed = 1;
  startCooldown(world, f, 'ability2', c.cooldown);
  emitSound(world, 'pitch', f.x, f.y);
}
