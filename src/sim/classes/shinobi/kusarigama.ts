/**
 * SHINOBI - RC - Kusarigama (instant, melee)
 * A sickle on a chain, swung in one big circle around him, starting behind his back. If it (or the chain)
 * catches someone it snaps tight, swings back the other way with them on it, and lets go when they reach his
 * crosshair: they fly off exactly where he's pointing. The crosshair counts all the way round, so he can still pick.
 * Thrown into a wall, a structure or furniture they take extra damage and are stunned (checkSlam in status.ts).
 * Walls, mirrors and furniture in between protect them, and a stun makes him drop it.
 * Fighter variables: kamaT = seconds left of the circle, kamaA = where the sickle is now, kamaDir = which way round,
 * hookId = who's on it (0 = nobody), hookT = seconds since then, hookR = how far away they are,
 * kamaOut = seconds until the sickle is back in his hand (looks only).
 * Numbers: tuning.shinobi.kusarigama
 */
import { HEAVY_CLOSE, stopWindup, whiff } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, fling } from '../../status.ts';
import { pathHits } from '../../placeables.ts';
import { getObjectKind } from '../registry.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist, distToSegment, lerp, segmentCircle } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { busy } from './busy.ts';
import { canHit, sameTeam } from '../../teams.ts';

const TAU = Math.PI * 2;
const STEPS = 4; // checks per tick on the way round

export const kusarigama: AbilityDef = {
  id: 'shinobi_kusarigama',
  name: 'Kusarigama',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shinobi_kusarigama',
  cooldown: (t) => t.shinobi.kusarigama.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const k = tuning.shinobi.kusarigama;
    const v = f.vars;
    if (v.hookId > 0) return carry(world, tuning, f, dt);
    if (f.stunT > 0 || f.pullById) v.kamaT = 0; // dropped it

    if (v.kamaT > 0) {
      v.kamaT = Math.max(0, v.kamaT - dt);
      if (v.kamaT > k.swingTime) return; // still winding up
      for (let i = 0; i < STEPS; i++) {
        v.kamaA += (v.kamaDir * TAU * dt) / k.swingTime / STEPS;
        const target = world.fighters.find((t) => canHit(world, f.id, t) && t.invulnT <= 0 && t.hp > 0 && touches(world, k.reach, f, t));
        if (target) return hook(world, tuning, f, target);
      }
      if (v.kamaT <= 0) whiff(world, tuning, f);
      return;
    }

    if (!pressed || !isReady(f, slot) || busy(f)) return;
    v.kamaT = k.windup + k.swingTime;
    v.kamaDir = v.kamaDir === 1 ? -1 : 1; // the other way round every time
    v.kamaA = f.aimAngle + Math.PI; // from behind him
    startCooldown(world, f, slot, k.cooldown);
    emitSound(world, 'kama_swing', f.x, f.y);
  },
};

/** Is `t` on the chain right now, with nothing solid in between? */
function touches(world: World, reach: number, f: Fighter, t: Fighter): boolean {
  const a = f.vars.kamaA;
  const [x, y] = [f.x + DMath.cos(a) * reach, f.y + DMath.sin(a) * reach];
  if (distToSegment(t.x, t.y, f.x, f.y, x, y) > t.radius + 8) return false;
  if (world.placeables.some((p) => !sameTeam(world, p.ownerId, f.id) && pathHits(p, f.x, f.y, t.x, t.y, 0) >= 0)) return false;
  return !world.objects.some((o) => getObjectKind(o.kind)?.solid && !sameTeam(world, o.ownerId, f.id) && segmentCircle(f.x, f.y, t.x, t.y, o.x, o.y, o.radius) >= 0);
}

/** Got them: turn around. */
function hook(world: World, tuning: Tuning, f: Fighter, t: Fighter): void {
  const k = tuning.shinobi.kusarigama;
  const v = f.vars;
  v.kamaT = 0;
  if (!applyDamage(world, t, k.damage, f.id, HEAVY_CLOSE)) return; // they kicked just in time
  v.hookId = t.id;
  v.kamaDir = -v.kamaDir;
  v.kamaA = DMath.atan2(t.y - f.y, t.x - f.x);
  v.hookR = dist(f.x, f.y, t.x, t.y);
  v.hookT = 0;
  applyHitstun(t, tuning.hitstun.kusarigama, tuning.world.tickRate);
  // Whatever they were doing is over.
  const w = t.vars;
  stopWindup(t);
  w.dashT = w.rollT = w.bladeT = w.hookId = w.catchT = 0;
  t.pullById = 0;
  t.kbVx = t.kbVy = w.flungBy = 0;
  emitFx(world, 'burst', t.x, t.y, '#ffffff', 34, 0.25);
  emitSound(world, 'kama_hook', t.x, t.y);
}

/** Swing whoever is on the chain round to the crosshair, and let go. */
function carry(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const k = tuning.shinobi.kusarigama;
  const v = f.vars;
  const t = world.fighters.find((x) => x.id === v.hookId);
  if (!t || t.hp <= 0 || f.stunT > 0 || f.pullById) {
    v.hookId = 0; // dropped them
    return;
  }
  v.hookT += dt;
  let there = v.hookT >= k.hold + k.carryTime * 1.2; // (someone spinning his crosshair can't keep them forever)
  if (v.hookT >= k.hold) {
    // How far round it still is, going this way. (Nearly there, or just past it: that's close enough.)
    const round = ((f.aimAngle - v.kamaA) * v.kamaDir) % TAU;
    const left = round < 0 ? round + TAU : round;
    const step = (TAU / Math.max(0.01, k.carryTime)) * dt;
    if (left <= step || left > TAU - k.close || left < k.close) there = true;
    else v.kamaA += v.kamaDir * step;
  }
  v.hookR = lerp(v.hookR, k.reach * 0.75, 0.2);
  t.x = f.x + DMath.cos(v.kamaA) * v.hookR;
  t.y = f.y + DMath.sin(v.kamaA) * v.hookR;
  if (!(t.stunT > 0)) t.vars.stunBig = 1;
  t.stunT = Math.max(t.stunT, 0.05);
  f.rootedT = Math.max(f.rootedT, 0.04); // he stands firm meanwhile
  if (!there) return;
  v.hookId = 0;
  applyDamage(world, t, k.flingDamage, f.id);
  fling(t, f.aimAngle, k.fling, f.id);
  emitSound(world, 'kama_fling', t.x, t.y);
}
