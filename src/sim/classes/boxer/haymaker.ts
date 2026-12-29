/**
 * BOXER - C - Haymaker (hold to wind up, let go to swing, melee)
 * One huge punch. The longer he holds it (up to a point) the harder it hits and the further they fly: into the ropes,
 * if there's a ring, and straight back at him.
 * He can dash and step in and out while winding up, and lets go when he gets there. Letting go too early does nothing. Being kicked
 * or stunned interrupts it.
 * Fighter variables: hayT = seconds wound up (0 = not), hayGo = 1 when he has let go (it lands as soon as he's done
 * dashing), hayA / hayAnimT = direction and seconds left of the swing (looks only).
 * Numbers: tuning.boxer.haymaker
 */
import { BREAKS } from '../../block.ts';
import type { AbilityDef, ClassDef } from '../../abilities.ts';
import { PINK } from '../../../config/palette.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { clamp, inArc, lerp } from '../../math.ts';
import { smash, targets } from '../shared/melee.ts';
import { footwork } from './jab.ts';
import { darting } from './stepIn.ts';

export const haymaker: AbilityDef = {
  id: 'boxer_haymaker',
  name: 'Haymaker',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_boxer_haymaker',
  cooldown: (t) => t.boxer.haymaker.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, held, stunned, dt }) {
    const h = tuning.boxer.haymaker;
    const v = f.vars;
    v.hayAnimT = Math.max(0, (v.hayAnimT ?? 0) - dt);
    if (stunned || f.pullById) v.hayT = v.hayGo = 0;
    if (!(v.hayT > 0)) {
      v.hayGo = 0;
      if (!pressed || stunned || f.pullById || !isReady(f, slot)) return;
      v.hayT = dt;
      emitSound(world, 'haymaker_wind', f.x, f.y);
      return;
    }
    const before = v.hayT;
    if (!v.hayGo) v.hayT += dt;
    if (before < h.fullTime && v.hayT >= h.fullTime) emitSound(world, 'haymaker_full', f.x, f.y);
    if (!held) v.hayGo = 1;
    if (!v.hayGo || darting(f) || v.dashT > 0 || v.lockT > 0) return;
    const power = clamp((v.hayT - h.windup) / Math.max(0.01, h.fullTime - h.windup), 0, 1);
    const early = v.hayT < h.windup;
    v.hayT = v.hayGo = 0;
    if (early) return;

    startCooldown(world, f, slot, h.cooldown);
    v.hayAnimT = h.swingTime;
    v.hayA = f.aimAngle;
    v.lockT = Math.max(v.lockT, h.recovery);
    const touches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, h.range, h.arcDegrees, x, y, size);
    const hit = targets(world, f, touches);
    for (const t of hit) {
      applyDamage(world, t, lerp(h.minDamage, h.maxDamage, power), f.id, BREAKS);
      applyHitstun(t, tuning.hitstun.haymaker, tuning.world.tickRate);
      t.kbVx = t.kbVy = 0;
      applyKnockback(t, f.aimAngle, lerp(h.minKnockback, h.maxKnockback, power));
      emitSound(world, 'haymaker_hit', t.x, t.y);
    }
    const other = smash(world, f, f.x, f.y, touches, h.structureDamage, h.fling);
    if (hit.length) footwork(tuning, f);
    else emitSound(world, other ? 'hammer_hit' : 'haymaker_miss', f.x, f.y);
  },
};

/** Crosshair bar: how far it's wound up. Pink = full power. */
export const haymakerBar: NonNullable<ClassDef['crosshairBar']> = (f, t) => {
  if (!(f.vars.hayT > 0)) return null;
  const k = f.vars.hayT / t.boxer.haymaker.fullTime;
  return { fill: Math.min(1, k), rate: 1 / t.boxer.haymaker.fullTime, color: k >= 1 ? PINK : '#ffffff' };
};

