/**
 * FENCER - LC - Cut (hold to keep cutting, melee / projectile)
 * A quick slash. If the blade itself reaches them it hits hard; if not, the edge of the cut flies on as a
 * thin crescent that hurts less, slows down and fades out. So he's never useless at range, only better up close.
 * Fighter variables: cutT = seconds left of the slash (looks only), cutAngle = its direction.
 * Numbers: tuning.fencer.cut
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { inArc } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { lunging } from './lunge.ts';
import { canHit } from '../../teams.ts';

export const cut: AbilityDef = {
  id: 'fencer_cut',
  name: 'Cut',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_fencer_cut',
  cooldown: (t) => t.fencer.cut.interval,

  update({ world, tuning, fighter: f, slot, held, dt }) {
    const c = tuning.fencer.cut;
    const v = f.vars;
    v.cutT = Math.max(0, (v.cutT ?? 0) - dt);
    if (!held || !isReady(f, slot) || lunging(f)) return;
    v.cutT = c.swingTime;
    v.cutAngle = f.aimAngle;
    startCooldown(world, f, slot, c.interval);
    emitSound(world, 'blade_cut', f.x, f.y);

    let hit = false;
    for (const target of world.fighters) {
      if (!canHit(world, f.id, target) || target.invulnT > 0 || !inArc(f, f.aimAngle, c.range, c.arcDegrees, target.x, target.y, target.radius)) continue;
      applyDamage(world, target, c.damage, f.id);
      applyHitstun(target, tuning.hitstun.cut, tuning.world.tickRate);
      applyKnockback(target, DMath.atan2(target.y - f.y, target.x - f.x), c.knockback);
      emitSound(world, 'blade_hit', target.x, target.y);
      hit = true;
    }
    if (hit) return;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'fencer_edge',
      x: f.x + DMath.cos(f.aimAngle) * (f.radius + c.edgeSize),
      y: f.y + DMath.sin(f.aimAngle) * (f.radius + c.edgeSize),
      angle: f.aimAngle,
      speed: c.edgeSpeed,
      radius: c.edgeSize,
      damage: c.edgeDamage,
      slowRange: c.edgeRange,
      physics: c.physics,
      from: { x: f.x, y: f.y },
    });
  },
};
