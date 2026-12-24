/**
 * MAGE - C - Crystal (instant, placeable)
 * Hold C to see where it will stand, let go to place it (at the crosshair, up to `range` away). She can have
 * a few at once; one more replaces the oldest. She walks and shoots straight through them, the enemy can't.
 * A crystal does nothing by itself, and the enemy can shoot it down. The other abilities use them:
 * staff.ts, leylines.ts, blink.ts, banish.ts.
 * Numbers: tuning.mage.crystal
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, PlaceableKindDef } from '../../abilities.ts';
import type { Fighter, Placeable, World } from '../../types.ts';
import { holdToPlace, startCooldown } from '../../abilities.ts';
import { canPlaceAt, isBuilt, removePlaceable, spawnPlaceable } from '../../placeables.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';

const KIND = 'mage_crystal';

export const crystal: AbilityDef = {
  id: 'mage_crystal',
  name: 'Crystal',
  type: 'placeable',
  activation: 'instant',
  icon: 'icon_mage_crystal',
  cooldown: (t) => t.mage.crystal.chargeTime,
  charges: (t) => t.mage.crystal.charges,

  preview(world, tuning, f, x, y) {
    const c = tuning.mage.crystal;
    const p = spot(tuning, f, x, y);
    return { sprite: KIND, ...p, angle: 0, radius: c.radius, valid: canPlaceAt(world, tuning, p.x, p.y, c.radius) };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const c = tuning.mage.crystal;
    const p = spot(tuning, f, f.aimX, f.aimY);
    if (!canPlaceAt(world, tuning, p.x, p.y, c.radius)) return emitSound(world, 'fizzle', f.x, f.y);
    const mine = world.placeables.filter((q) => q.kind === KIND && q.ownerId === f.id);
    for (const old of mine.slice(0, Math.max(0, mine.length + 1 - c.maxCrystals))) removePlaceable(world, old);
    spawnPlaceable(world, { ownerId: f.id, kind: KIND, ...p, angle: 0, radius: c.radius, ownerPasses: true, hp: c.hp, maxHp: c.hp, breakT: c.life });
    startCooldown(world, f, slot, c.chargeTime);
    emitSound(world, 'crystal_place', p.x, p.y);
  },
};

/** The crosshair, but no further away than she can reach and not in the wall. */
function spot(tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number } {
  const { range, radius } = tuning.mage.crystal;
  const d = dist(f.x, f.y, x, y);
  const k = d > range ? range / d : 1;
  const edge = tuning.world.arenaSize - radius;
  return { x: clamp(f.x + (x - f.x) * k, radius, edge), y: clamp(f.y + (y - f.y) * k, radius, edge) };
}

/** Her finished crystals. */
export function crystalsOf(world: World, tuning: Tuning, f: Fighter): Placeable[] {
  return world.placeables.filter((p) => p.kind === KIND && p.ownerId === f.id && isBuilt(p, tuning));
}

/** The one closest to (x, y), if there is one within `reach`. */
export function crystalNear(world: World, tuning: Tuning, f: Fighter, x: number, y: number, reach = Infinity): Placeable | null {
  let best: Placeable | null = null;
  let bestD = reach;
  for (const p of crystalsOf(world, tuning, f)) {
    const d = dist(p.x, p.y, x, y);
    if (d <= bestD) [best, bestD] = [p, d];
  }
  return best;
}

export const crystalStructure: PlaceableKindDef = { kind: KIND, update() {} };
