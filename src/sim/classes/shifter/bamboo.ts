/**
 * SHIFTER, as a PANDA - C - Bamboo (hold to aim, placeable)
 * A thick clump of bamboo. Cover like any other, but it's also food for the other two:
 *  - roll into it as the Panda and he eats it, for a good bit of health (panda.ts)
 *  - clap at it as the Gorilla and it flies off as a spray of spears (gorilla.ts)
 * Numbers: tuning.shifter.panda.bamboo
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, PlaceableKindDef } from '../../abilities.ts';
import type { Fighter, Placeable, World } from '../../types.ts';
import { holdToPlace, startCooldown } from '../../abilities.ts';
import { canPlaceAt, removePlaceable, spawnPlaceable } from '../../placeables.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { BAMBOO } from './names.ts';

export const bamboo: AbilityDef = {
  id: 'shifter_bamboo',
  name: 'Bamboo',
  type: 'placeable',
  activation: 'instant',
  icon: 'icon_shifter_bamboo',
  cooldown: (t) => t.shifter.panda.bamboo.cooldown,

  preview(world, tuning, f, x, y) {
    const { radius } = tuning.shifter.panda.bamboo;
    const p = spot(tuning, f, x, y);
    return { sprite: BAMBOO, ...p, angle: 0, radius, valid: canPlaceAt(world, tuning, p.x, p.y, radius) };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const b = tuning.shifter.panda.bamboo;
    const p = spot(tuning, f, f.aimX, f.aimY);
    if (!canPlaceAt(world, tuning, p.x, p.y, b.radius)) return emitSound(world, 'fizzle', f.x, f.y);
    const mine = world.placeables.filter((q) => q.kind === BAMBOO && q.ownerId === f.id);
    for (const old of mine.slice(0, Math.max(0, mine.length + 1 - b.max))) removePlaceable(world, old);
    spawnPlaceable(world, { ownerId: f.id, kind: BAMBOO, ...p, angle: 0, radius: b.radius, hp: b.hp, maxHp: b.hp, breakT: b.life });
    startCooldown(world, f, slot, b.cooldown);
    emitSound(world, 'bamboo_grow', p.x, p.y);
  },
};

/** The crosshair, but no further away than he can reach and not in the wall. */
function spot(tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number } {
  const { range, radius } = tuning.shifter.panda.bamboo;
  const k = Math.min(1, range / (dist(f.x, f.y, x, y) || 1));
  const edge = tuning.world.arenaSize - radius;
  return { x: clamp(f.x + (x - f.x) * k, radius, edge), y: clamp(f.y + (y - f.y) * k, radius, edge) };
}

/** The Gorilla's shockwave went through it: a fan of spears, the way the wave was going. */
export function splinter(world: World, tuning: Tuning, p: Placeable, angle: number): void {
  const b = tuning.shifter.panda.bamboo;
  removePlaceable(world, p);
  for (let i = 0; i < b.spears; i++)
    spawnProjectile(world, tuning, {
      ownerId: p.ownerId,
      kind: 'shifter_dart',
      behavior: 'shifter_spear',
      x: p.x,
      y: p.y,
      angle: angle + ((i / Math.max(1, b.spears - 1) - 0.5) * b.spread * Math.PI) / 180,
      speed: b.spearSpeed,
      radius: b.spearSize,
      damage: b.spearDamage,
      life: b.spearRange / b.spearSpeed,
    });
  emitSound(world, 'bamboo_break', p.x, p.y);
}

export const bambooStructure: PlaceableKindDef = { kind: BAMBOO, update() {} };
