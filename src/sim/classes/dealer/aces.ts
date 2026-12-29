/**
 * DEALER - LC - Ace (hold to keep throwing, projectile), and the rules for every card he has.
 *  - An ace that hits stays stuck in them. Nothing sticks for a while: they fall off again, one by one.
 *  - Five aces = a FLUSH. They spin around whoever it is for a moment, and then it blows up.
 *  - An ace that misses lands on the floor. It just lies there until he calls it back (reshuffle.ts).
 * Variables on whoever they're stuck in: aces = how many, acesBy = the Dealer who threw the last one, acesT = seconds until one falls off,
 * flushT = seconds until the flush blows up (0 = no flush).
 * Numbers: tuning.dealer.ace, tuning.dealer.flush
 */
import { PASSES } from '../../block.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, LandHook, ProjectileHook } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { capZones, spawnZone } from '../../zones.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitFeat, emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';

export const FLOOR_CARD = 'dealer_card';
export const FLUSH = 5; // a poker hand

/** One ace, thrown from his hand. */
export function throwAce(world: World, tuning: Tuning, f: Fighter, angle: number, damage: number): void {
  const a = tuning.dealer.ace;
  spawnProjectile(world, tuning, {
    ownerId: f.id,
    kind: 'dealer_ace',
    behavior: 'ace',
    x: f.x + DMath.cos(angle) * (f.radius + a.size),
    y: f.y + DMath.sin(angle) * (f.radius + a.size),
    angle,
    speed: a.speed,
    radius: a.size,
    damage,
    life: a.range / Math.max(1, a.speed),
    physics: a.physics,
    from: { x: f.x, y: f.y },
  });
}

export const ace: AbilityDef = {
  id: 'dealer_ace',
  name: 'Ace',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_dealer_ace',
  cooldown: (t) => t.dealer.ace.interval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot) || f.vars.dealLeft > 0) return;
    throwAce(world, tuning, f, f.aimAngle, tuning.dealer.ace.damage);
    startCooldown(world, f, slot, tuning.dealer.ace.interval);
    emitSound(world, 'card_throw', f.x, f.y);
  },
};

export const aceHit: ProjectileHook = (world, tuning, p, target) => stick(world, tuning, p.ownerId, target, 1);

/** It missed: there it lies. */
export const aceLands: LandHook = (world, tuning, p) => {
  const a = tuning.dealer.ace;
  const edge = tuning.world.arenaSize - 14;
  spawnZone(world, { ownerId: p.ownerId, kind: FLOOR_CARD, x: clamp(p.x, 14, edge), y: clamp(p.y, 14, edge), radius: 12, life: a.floorTime });
  capZones(world, p.ownerId, FLOOR_CARD, a.maxFloor);
};

/** `n` more of Dealer `by`'s aces are stuck in them. */
export function stick(world: World, tuning: Tuning, by: number, target: Fighter, n: number): void {
  const v = target.vars;
  if (v.flushT > 0 || target.hp <= 0) return; // it's already going up
  v.aces = Math.min(FLUSH, (v.aces ?? 0) + n);
  v.acesBy = by;
  v.acesT = tuning.dealer.ace.stuckTime;
  emitSound(world, 'card_stick', target.x, target.y);
  if (v.aces < FLUSH) return;
  v.flushT = tuning.dealer.flush.fuse;
  emitSound(world, 'flush_deal', target.x, target.y);
}

/** Every tick: cards that fall off, the flush, and cards on their way back to him. */
export function updateAces(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const { ace: a, flush } = tuning.dealer;
  for (const t of world.fighters) {
    const v = t.vars;
    if (v.acesBy !== f.id || !(v.aces > 0)) continue; // (each Dealer looks after his own)
    if (v.flushT > 0) {
      v.flushT -= dt;
      if (v.flushT > 0) continue;
      v.aces = v.flushT = 0;
      applyDamage(world, t, flush.damage, f.id, PASSES);
      emitFeat(world, 'flush', f.id);
      applyHitstun(t, tuning.hitstun.flush, tuning.world.tickRate);
      emitSound(world, 'flush', t.x, t.y);
      continue;
    }
    v.acesT -= dt;
    if (v.acesT > 0) continue;
    v.aces--;
    v.acesT = a.dropTime;
  }

  // Called back: they follow him home.
  world.projectiles = world.projectiles.filter((p) => {
    if (p.behavior !== 'aceBack' || p.ownerId !== f.id) return true;
    const d = dist(p.x, p.y, f.x, f.y);
    if (d < f.radius + p.radius + 6) return false; // back in the deck
    const speed = tuning.dealer.reshuffle.speed;
    p.vx = ((f.x - p.x) / d) * speed;
    p.vy = ((f.y - p.y) / d) * speed;
    return true;
  });
}
