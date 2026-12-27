/**
 * BOXER - LC - Jab (hold to keep punching, melee)
 * Left, right, left, right: fast and short. Every third punch in a row that lands is a cross: it hurts more, and
 * shoves them back a little.
 * Footwork: every punch that lands brings his dash and his Step In back sooner, so he moves the most when he's hitting.
 * Fighter variables: jabN = punches that landed in a row (0..2), jabGap = seconds until that's forgotten, jabT = seconds
 * left of the punch (looks only), jabA = its direction, jabSide = which hand (0 / 1), jabBig = 1 for a cross.
 * Numbers: tuning.boxer.jab, tuning.boxer.footwork
 */
import type { AbilityDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { inArc } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { smash, targets } from '../shared/melee.ts';
import { darting } from './stepIn.ts';

export const jab: AbilityDef = {
  id: 'boxer_jab',
  name: 'Jab',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_boxer_jab',
  cooldown: (t) => t.boxer.jab.interval,

  update({ world, tuning, fighter: f, slot, held, dt }) {
    const j = tuning.boxer.jab;
    const v = f.vars;
    v.jabT = Math.max(0, (v.jabT ?? 0) - dt);
    v.jabGap = Math.max(0, (v.jabGap ?? 0) - dt);
    if (v.jabGap <= 0) v.jabN = 0;
    if (!held || !isReady(f, slot) || darting(f) || v.hayT > 0) return;
    const cross = v.jabN >= 2;
    v.jabT = j.swingTime;
    v.jabA = f.aimAngle;
    v.jabSide = v.jabSide ? 0 : 1;
    v.jabBig = cross ? 1 : 0;
    startCooldown(world, f, slot, cross ? j.crossInterval : j.interval);

    const touches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, j.range, j.arcDegrees, x, y, size);
    const damage = cross ? j.crossDamage : j.damage;
    const hit = targets(world, f, touches);
    for (const t of hit) {
      applyDamage(world, t, damage, f.id);
      applyHitstun(t, cross ? tuning.hitstun.cross : tuning.hitstun.jab, tuning.world.tickRate);
      applyKnockback(t, DMath.atan2(t.y - f.y, t.x - f.x), cross ? j.crossKnockback : j.knockback);
      emitSound(world, cross ? 'cross_hit' : 'jab_hit', t.x, t.y);
    }
    const other = smash(world, f, f.x, f.y, touches, damage, j.fling);
    if (hit.length) {
      v.jabN = cross ? 0 : (v.jabN ?? 0) + 1;
      v.jabGap = j.memory;
      footwork(tuning, f);
    } else emitSound(world, other ? 'jab_hit' : 'jab', f.x, f.y);
  },
};

/** A punch landed: his legs are ready again sooner. */
export function footwork(tuning: Tuning, f: Fighter): void {
  const w = tuning.boxer.footwork;
  f.cooldowns.mobility = Math.max(0, f.cooldowns.mobility - w.dash);
  f.cooldowns.secondary = Math.max(0, f.cooldowns.secondary - w.stepIn);
}
