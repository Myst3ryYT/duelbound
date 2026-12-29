/**
 * CONDUCTOR - V - All Aboard (instant, misc)
 * Calls a train on your track closest to the crosshair. The rails flash, and a blink later
 * the train thunders through the whole arena: it hits the enemy very hard and throws
 * them off the rails, smashes structures, sends objects flying and blocks enemy shots.
 * It never hurts your own team. The train belongs to its track: its state lives in the zone's `vars`
 *   warnT = seconds of warning left,  head = how far along the track its nose is (-1 = no train)
 * Numbers: tuning.conductor.train
 */
import { BREAKS } from '../../block.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { distanceTo } from '../../placeables.ts';
import { distToZone } from '../../zones.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { clamp, dist, distToSegment } from '../../math.ts';
import { ownTracks } from './track.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';

export const train: AbilityDef = {
  id: 'conductor_train',
  name: 'All Aboard!',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_conductor_train',
  cooldown: (t) => t.conductor.train.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    const free = ownTracks(world, f).filter((z) => !trainOn(z));
    if (free.length === 0) {
      emitSound(world, 'fizzle', f.x, f.y); // no track: lay one first (no cooldown used)
      return;
    }
    const z = free.reduce((a, b) => (distToZone(b, f.aimX, f.aimY) < distToZone(a, f.aimX, f.aimY) ? b : a));
    const t = tuning.conductor.train;
    const { sparkX = 0, sparkAt = 0, side = 0 } = z.vars ?? {};
    z.vars = { warnT: t.warning, head: 0, sparkX, sparkAt, side }; // (sparks run on)
    // The track has to outlast the train.
    z.life = Math.max(z.life, t.warning + (trackLength(z) + t.length) / t.speed + 0.5);
    z.maxLife = Math.max(z.maxLife, z.life);
    startCooldown(world, f, slot, t.cooldown);
    emitSound(world, 'train_whistle', f.x, f.y);
  },
};

/** Is a train coming, or running, on this track? */
export function trainOn(z: Zone): boolean {
  return (z.vars?.head ?? -1) >= 0;
}

export function trackLength(z: Zone): number {
  return dist(z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
}

/** The part of the track the train covers right now, or null (no train, or still on its way). */
export function trainSpan(z: Zone, tuning: Tuning): { ax: number; ay: number; bx: number; by: number } | null {
  if (!trainOn(z) || z.vars!.warnT > 0) return null;
  const len = trackLength(z) || 1;
  const dx = ((z.x2 ?? z.x) - z.x) / len;
  const dy = ((z.y2 ?? z.y) - z.y) / len;
  const b = clamp(z.vars!.head, 0, len);
  const a = clamp(z.vars!.head - tuning.conductor.train.length, 0, len);
  return { ax: z.x + dx * a, ay: z.y + dy * a, bx: z.x + dx * b, by: z.y + dy * b };
}

/** Run the train on this track for one tick (called by the track's zone update). */
export function updateTrain(world: World, tuning: Tuning, z: Zone, dt: number): void {
  if (!trainOn(z)) return;
  const t = tuning.conductor.train;
  const v = z.vars!;
  if (v.warnT > 0) {
    v.warnT -= dt;
    if (v.warnT <= 0) emitSound(world, 'train_pass', z.x, z.y);
    return;
  }
  v.head += t.speed * dt;
  if (v.head > trackLength(z) + t.length) {
    v.head = -1; // it has left
    return;
  }
  const s = trainSpan(z, tuning)!;
  const along = DMath.atan2(s.by - s.ay, s.bx - s.ax);
  const hits = (x: number, y: number, size: number) => distToSegment(x, y, s.ax, s.ay, s.bx, s.by) <= t.halfWidth + size;
  /** The angle that leads straight off the rails, on whichever side (x, y) is. */
  const offRails = (x: number, y: number) => {
    const side = DMath.cos(along) * (y - s.ay) - DMath.sin(along) * (x - s.ax);
    return along + (side >= 0 ? 1 : -1) * Math.PI * 0.36; // mostly sideways, a bit forwards
  };

  for (const f of world.fighters) {
    if (!canHit(world, z.ownerId, f) || f.invulnT > 0 || v['hit' + f.id] || !hits(f.x, f.y, f.radius)) continue;
    v['hit' + f.id] = 1; // one hit per train
    applyDamage(world, f, t.damage, z.ownerId, BREAKS);
    if (f.vars.tiedT > 0 || f.pullById === z.ownerId) emitFeat(world, 'ontime', z.ownerId);
    applyHitstun(f, tuning.hitstun.train, tuning.world.tickRate);
    applyKnockback(f, offRails(f.x, f.y), t.knockback);
    emitFx(world, 'ring', f.x, f.y, '#ffb347', 90, 0.35);
    emitSound(world, 'train_hit', f.x, f.y);
  }
  for (const p of world.placeables) if (distanceTo(p, s.bx, s.by) <= t.halfWidth + p.radius) p.hp = 0; // smashed by its nose
  for (const o of world.objects) {
    if (!hits(o.x, o.y, o.radius)) continue;
    const a = offRails(o.x, o.y);
    o.vx = DMath.cos(a) * t.objectFling;
    o.vy = DMath.sin(a) * t.objectFling;
  }
  world.projectiles = world.projectiles.filter((p) => {
    if (sameTeam(world, p.ownerId, z.ownerId) || !hits(p.x, p.y, 0)) return true;
    emitFx(world, 'burst', p.x, p.y, '#ffd34d', 14, 0.2); // pings off the side of the train
    return false;
  });
}
