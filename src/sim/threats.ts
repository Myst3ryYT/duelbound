/**
 * What's about to hit someone, and which button deals with it: the kick for things flying at them, the parry for
 * attacks. For the key that pops up over your head (game/Session.ts), and for the bots.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PhysObject, World } from './types.ts';
import { flingDanger, hammerDanger } from './classes/builder/hammer.ts';
import { winding } from './heavy.ts';
import { flyingAt } from './kick.ts';
import { dist } from './math.ts';
import { DMath } from './dmath.ts';
import { pathHits } from './placeables.ts';
import { sameTeam } from './teams.ts';

export interface Threat {
  id: number; // the thing's id, or minus the attacker's
  button: 'kick' | 'parry';
  t: number; // seconds until pressing it would work
  sure: boolean; // it's on its way (an attack that's only being wound up can still be held, or faked)
}

/** The next one within `horizon` seconds that will really hit: not what flies past, or hits a wall on the way. */
export function nextThreat(world: World, tuning: Tuning, f: Fighter, horizon: number): Threat | null {
  let best: Threat | null = null;
  const add = (id: number, button: Threat['button'], t: number, sure: boolean) => {
    if (t <= horizon && (!best || t < best.t)) best = { id, button, t, sure };
  };
  if (tuning.rules.kick) {
    for (const o of world.objects) {
      if (!flyingAt(world, tuning, f, o)) continue;
      // Seen from where we're walking: stepping out of its way counts too.
      const vx = o.vx - f.vx;
      const vy = o.vy - f.vy;
      const speed = DMath.hypot(vx, vy);
      if (speed < 100 || (f.x - o.x) * vx + (f.y - o.y) * vy <= 0) continue;
      if (Math.abs((f.x - o.x) * vy - (f.y - o.y) * vx) / speed > f.radius + o.radius || blocked(world, o, f)) continue;
      add(o.id, 'kick', Math.max(0, dist(o.x, o.y, f.x, f.y) - f.radius - tuning.kick.catchReach - o.radius) / speed, true);
    }
    for (const b of world.fighters) {
      const t = sameTeam(world, b.id, f.id) ? null : flingDanger(world, tuning, b, f);
      if (t !== null) add(-b.id, 'kick', t, b.vars.strikeT > 0);
    }
  }
  if (tuning.rules.parry) {
    for (const b of world.fighters) {
      const t = sameTeam(world, b.id, f.id) || b.hp <= 0 ? null : attack(world, tuning, b, f);
      if (t) add(-b.id, 'parry', t.t, t.sure);
    }
  }
  return best;
}

/** The heavy move `b` is doing, if it would reach `f` from here: when it could land. */
function attack(world: World, t: Tuning, b: Fighter, f: Fighter): { t: number; sure: boolean } | null {
  const v = b.vars;
  const d = dist(b.x, b.y, f.x, f.y) - f.radius;
  const facing = (x: number, y: number, degrees: number) => ((f.x - b.x) * x + (f.y - b.y) * y) / Math.max(1, d + f.radius) > DMath.cos((degrees * Math.PI) / 180);
  const aimed = (degrees: number) => facing(DMath.cos(b.aimAngle), DMath.sin(b.aimAngle), degrees);
  const left = (whole: number) => Math.max(0, 1 - winding(t, b)) * whole;
  const g = t.shifter.gorilla;
  if (v.hamT > 0 || v.strikeT > 0) {
    const s = hammerDanger(world, t, b, f, true);
    return s === null ? null : { t: s, sure: v.strikeT > 0 };
  }
  if (v.lungeGo > 0) return d < t.fencer.lunge.maxRange && facing(v.lungeDX, v.lungeDY, 25) ? { t: d / t.fencer.lunge.speed, sure: true } : null;
  if (v.lungeT > 0) return d < t.fencer.lunge.maxRange && aimed(20) ? { t: left(t.fencer.lunge.minCharge) + d / t.fencer.lunge.speed, sure: false } : null;
  if (v.clapT > 0) return d < g.clap.range && aimed(g.clap.arcDegrees / 2) ? { t: left(g.clap.windup) + d / g.clap.speed, sure: false } : null;
  if (v.leapT > 0) return dist(v.leapX, v.leapY, f.x, f.y) < g.leap.radius + f.radius ? { t: v.leapT, sure: true } : null;
  const coil = t.shifter.cobra.coil;
  if (v.coilT > 0) return d < coil.distance + coil.reach + b.radius && aimed(35) ? { t: left(coil.windup) + d / coil.speed, sure: v.coilT <= coil.distance / coil.speed } : null;
  const kama = t.shinobi.kusarigama;
  if (v.kamaT > 0) return d < kama.reach ? { t: left(kama.windup) + kama.swingTime * 0.4, sure: v.kamaT <= kama.swingTime } : null;
  if (v.mountT > 0) return d < 220 && facing(v.mountDX, v.mountDY, 20) ? { t: Math.max(0, d - t.sheriff.horse.size) / t.sheriff.horse.speed, sure: true } : null;
  return null;
}

/** Is there a structure between this thing and `f`? */
const blocked = (world: World, o: PhysObject, f: Fighter): boolean => world.placeables.some((p) => pathHits(p, o.x, o.y, f.x, f.y, o.radius * 0.5) >= 0);
