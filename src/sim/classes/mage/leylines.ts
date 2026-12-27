/**
 * MAGE - RC - Ley Lines (instant, misc)
 * Lines light up between her and all her crystals. First a moment of thin, harmless lines as a warning, then
 * they burn whoever touches them. They follow her: jumping to a crystal while they're lit (blink.ts) sweeps
 * them right across the arena. Does nothing without a crystal.
 * Fighter variables: leyT = seconds left (warning included), leyHitT = seconds until they can burn again,
 * leyX / leyY = where she stood last tick.
 * Numbers: tuning.mage.ley
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { distToSegment } from '../../math.ts';
import { crystalsOf } from './crystal.ts';
import { canHit } from '../../teams.ts';

export interface Line {
  x: number;
  y: number;
  x2: number;
  y2: number;
}

export const leyLines: AbilityDef = {
  id: 'mage_ley',
  name: 'Ley Lines',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_mage_ley',
  cooldown: (t) => t.mage.ley.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    if (!crystalsOf(world, tuning, f).length) return emitSound(world, 'fizzle', f.x, f.y);
    const l = tuning.mage.ley;
    f.vars.leyT = l.warning + l.time;
    f.vars.leyHitT = 0;
    f.vars.leyX = f.x;
    f.vars.leyY = f.y;
    startCooldown(world, f, slot, l.cooldown);
    emitSound(world, 'ley_charge', f.x, f.y);
  },
};

/** Every line: from her to each crystal, and between the crystals. */
export function linesOf(world: World, tuning: Tuning, f: Fighter): Line[] {
  const c = crystalsOf(world, tuning, f);
  const lines = c.map((p) => ({ x: f.x, y: f.y, x2: p.x, y2: p.y }));
  c.forEach((p, i) => c.slice(i + 1).forEach((q) => lines.push({ x: p.x, y: p.y, x2: q.x, y2: q.y })));
  return lines;
}

/** Runs every tick: count down, and burn. */
export function updateLeyLines(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const l = tuning.mage.ley;
  const v = f.vars;
  if (!(v.leyT > 0)) return;
  const wasHot = v.leyT <= l.time;
  v.leyT -= dt;
  v.leyHitT -= dt;
  const from = { x: v.leyX, y: v.leyY };
  v.leyX = f.x;
  v.leyY = f.y;
  if (v.leyT > l.time) return;
  if (!wasHot) {
    v.leyHits = 0;
    emitSound(world, 'ley_fire', f.x, f.y);
  }
  if (v.leyHitT > 0) return;
  for (const t of world.fighters) {
    if (!canHit(world, f.id, t) || t.invulnT > 0) continue;
    const touched = linesOf(world, tuning, f).some((s) => {
      if (distToSegment(t.x, t.y, s.x, s.y, s.x2, s.y2) <= t.radius + l.width / 2) return true;
      return s.x === f.x && s.y === f.y && inTriangle(t, from, f, { x: s.x2, y: s.y2 }); // swept across them since the last tick
    });
    if (!touched) continue;
    v.leyHitT = l.hitGap;
    if (++v.leyHits === 3) emitFeat(world, 'dots', f.id);
    applyDamage(world, t, l.damage, f.id);
    applyHitstun(t, tuning.hitstun.ley, tuning.world.tickRate);
    emitFx(world, 'burst', t.x, t.y, '#16c7c0', 30, 0.25);
    emitSound(world, 'ley_hit', t.x, t.y);
  }
}

type P = { x: number; y: number };
function inTriangle(p: P, a: P, b: P, c: P): boolean {
  const side = (u: P, w: P) => (w.x - u.x) * (p.y - u.y) - (w.y - u.y) * (p.x - u.x);
  const [s1, s2, s3] = [side(a, b), side(b, c), side(c, a)];
  return (s1 > 0 && s2 > 0 && s3 > 0) || (s1 < 0 && s2 < 0 && s3 < 0);
}
