/**
 * SHINOBI - LC - Shuriken (hold to keep throwing, projectile)
 * Three stars one right after the other, each where he's aiming at that moment. A stun stops the rest.
 * Stars that hit stay stuck in them. The sixth in a row stuns them for a moment, and all of them come out again.
 * One that misses (it hits a wall, or flies too far) and they fall out: he has to start over.
 * Fighter variables: burstLeft = stars still to come, burstT = seconds until the next.
 * On whoever he hits: stars = how many are stuck in them, starsBy = whose.
 * Numbers: tuning.shinobi.shuriken
 */
import type { AbilityDef, LandHook, ProjectileHook } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';
import { busy } from './busy.ts';
import { stun } from '../../status.ts';

export const shuriken: AbilityDef = {
  id: 'shinobi_shuriken',
  name: 'Shuriken',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_shinobi_shuriken',
  cooldown: (t) => t.shinobi.shuriken.interval,

  update({ world, tuning, fighter: f, slot, held, stunned, dt }) {
    const s = tuning.shinobi.shuriken;
    const v = f.vars;
    if (held && isReady(f, slot) && !busy(f)) {
      v.burstLeft = s.count;
      v.burstT = 0;
      startCooldown(world, f, slot, s.interval);
    }
    if (!(v.burstLeft > 0)) return;
    if (stunned || busy(f)) return void (v.burstLeft = 0);
    v.burstT -= dt;
    if (v.burstT > 0) return;
    v.burstT += s.gap;
    v.burstLeft--;
    throwOne(world, tuning, f);
  },
};

export const STAR = 'shuriken';

export const starHit: ProjectileHook = (world, tuning, p, target) => {
  const v = target.vars;
  if (v.starsBy !== p.ownerId) v.stars = 0;
  for (const o of world.fighters) if (o !== target && o.vars.starsBy === p.ownerId) o.vars.stars = 0; // (2v2: in a row on the same one)
  v.starsBy = p.ownerId;
  v.stars = (v.stars ?? 0) + 1;
  if (v.stars < tuning.shinobi.shuriken.inARow) return;
  v.stars = 0;
  stun(world, target, tuning.player.smallStun, false);
  emitSound(world, 'stars_out', target.x, target.y);
};

export const starMissed: LandHook = (world, _tuning, p) => {
  for (const o of world.fighters) if (o.vars.starsBy === p.ownerId) o.vars.stars = 0;
};

function throwOne(world: World, tuning: Tuning, f: Fighter): void {
  const s = tuning.shinobi.shuriken;
  spawnProjectile(world, tuning, {
    ownerId: f.id,
    kind: 'shinobi_shuriken',
    behavior: STAR,
    x: f.x + DMath.cos(f.aimAngle) * (f.radius + s.size),
    y: f.y + DMath.sin(f.aimAngle) * (f.radius + s.size),
    angle: f.aimAngle,
    speed: s.speed,
    radius: s.size,
    damage: s.damage,
    physics: s.physics,
    life: s.range / Math.max(1, s.speed),
    from: { x: f.x, y: f.y },
  });
  emitSound(world, 'shuriken_throw', f.x, f.y);
}
