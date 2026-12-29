/**
 * DEALER - V - Hole Card (instant, zone)
 * Hold V to see where it goes, let go to slide a card there, face down. It takes a moment to settle. Whoever
 * steps on it after that turns it over: two aces stick in them at once and they can't walk for a moment
 * (they can still fight, dash and kick). Both players can see it.
 * Numbers: tuning.dealer.hole
 */
import { PASSES } from '../../block.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter } from '../../types.ts';
import { holdToPlace, startCooldown } from '../../abilities.ts';
import { capZones, spawnZone } from '../../zones.ts';
import { applyDamage } from '../../damage.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { stick } from './aces.ts';
import { canHit } from '../../teams.ts';

export const HOLE_CARD = 'dealer_hole';

/** The crosshair, but no further away than he can reach. */
function spot(tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number } {
  const { range, radius } = tuning.dealer.hole;
  const k = Math.min(1, range / (dist(f.x, f.y, x, y) || 1));
  const edge = tuning.world.arenaSize - radius;
  return { x: clamp(f.x + (x - f.x) * k, radius, edge), y: clamp(f.y + (y - f.y) * k, radius, edge) };
}

export const holeCard: AbilityDef = {
  id: 'dealer_hole',
  name: 'Hole Card',
  type: 'placeable',
  activation: 'instant',
  icon: 'icon_dealer_hole',
  cooldown: (t) => t.dealer.hole.cooldown,

  preview(_world, tuning, f, x, y) {
    return { sprite: HOLE_CARD, ...spot(tuning, f, x, y), angle: 0, radius: tuning.dealer.hole.radius, valid: true };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const h = tuning.dealer.hole;
    const p = spot(tuning, f, f.aimX, f.aimY);
    spawnZone(world, { ownerId: f.id, kind: HOLE_CARD, ...p, radius: h.radius, life: h.life });
    capZones(world, f.id, HOLE_CARD, 1);
    startCooldown(world, f, slot, h.cooldown);
    emitSound(world, 'card_place', p.x, p.y);
  },
};

export const holeCardZone: ZoneKindDef = {
  kind: HOLE_CARD,
  onFighter(world, tuning, z, f) {
    const h = tuning.dealer.hole;
    if (!canHit(world, z.ownerId, f) || f.invulnT > 0 || z.maxLife - z.life < h.settle) return;
    z.life = 0; // turned over
    applyDamage(world, f, h.damage, z.ownerId, PASSES);
    f.rootedT = Math.max(f.rootedT, h.hold);
    f.vars.pinnedT = h.hold; // (looks)
    emitSound(world, 'card_flip', z.x, z.y);
    stick(world, tuning, z.ownerId, f, h.aces);
  },
};
