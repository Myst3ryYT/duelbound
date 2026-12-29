/**
 * BUILDER - V - Construction (instant, object)
 * Hold V to see where it will go, let go to build it (a tap builds it right away).
 * Builds a random piece of furniture (chair, table or couch - looks only, they all
 * work the same) just in front of the Builder. It's solid cover: it blocks players
 * and enemy shots, and breaks once the enemy has done enough damage to it.
 * Hit it with the Sledge Hammer to fling it: it deals big damage to the enemy it hits.
 * Once it slows down it's harmless. They can parry it (kick.ts), or kick a piece you haven't flung yet back at you.
 * Numbers: tuning.builder.furniture
 */
import { overPit } from '../../stage.ts';
import { HEAVY } from '../../heavy.ts';
import type { AbilityDef, ObjectKindDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World } from '../../types.ts';
import { holdToPlace, startCooldown } from '../../abilities.ts';
import { spawnObject } from '../../objects.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { distanceTo } from '../../placeables.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { canHit, isDown } from '../../teams.ts';

/** The furniture types (each one is a sprite in config/assets.ts). */
export const FURNITURE = ['builder_furniture_chair', 'builder_furniture_table', 'builder_furniture_couch'];

/** Where it goes when aiming at (x, y), and whether that spot is free: inside the arena, not on a player, structure or other object. */
function spot(world: World, tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number; free: boolean } {
  const c = tuning.builder.furniture;
  const a = DMath.atan2(y - f.y, x - f.x);
  const px = f.x + DMath.cos(a) * c.spawnDistance;
  const py = f.y + DMath.sin(a) * c.spawnDistance;
  const size = tuning.world.arenaSize;
  const free =
    px >= c.size &&
    py >= c.size &&
    px <= size - c.size &&
    py <= size - c.size &&
    !world.fighters.some((o) => !isDown(o) && dist(px, py, o.x, o.y) < c.size + o.radius) &&
    !overPit(world, px, py, c.size) &&
    !world.placeables.some((p) => distanceTo(p, px, py) < c.size + p.radius) &&
    !world.objects.some((o) => dist(px, py, o.x, o.y) < c.size + o.radius);
  return { x: px, y: py, free };
}

/** "Random" pick, worked out from how many things exist, so the preview and every computer agree on it. */
const nextKind = (world: World, f: Fighter) => FURNITURE[(world.objects.filter((o) => o.ownerId === f.id).length * 2 + Math.round(f.charges.ability2) + (world.match?.round ?? 0)) % FURNITURE.length];

export const construction: AbilityDef = {
  id: 'builder_construction',
  name: 'Construction',
  type: 'object',
  activation: 'instant',
  icon: 'icon_builder_construction',
  cooldown: (t) => t.builder.furniture.chargeTime,
  charges: (t) => t.builder.furniture.charges,

  preview(world, tuning, f, x, y) {
    const s = spot(world, tuning, f, x, y);
    return { sprite: nextKind(world, f), x: s.x, y: s.y, angle: 0, radius: tuning.builder.furniture.size, valid: s.free };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const c = tuning.builder.furniture;
    const { x, y, free } = spot(world, tuning, f, f.aimX, f.aimY);
    if (!free) {
      emitSound(world, 'fizzle', x, y);
      return;
    }
    const kind = nextKind(world, f);
    spawnObject(world, { ownerId: f.id, kind, x, y, vx: 0, vy: 0, radius: c.size, life: c.life, hp: c.hp, maxHp: c.hp });
    const mine = world.objects.filter((o) => o.makerId === f.id && o.kind.startsWith('builder_furniture')); // (the ones they kicked away from us count too)
    if (mine.length > c.maxFurniture) mine[0].life = 0; // the oldest falls apart
    startCooldown(world, f, slot, c.chargeTime);
    emitSound(world, 'furniture_build', x, y);
    emitFx(world, 'burst', x, y, '#c8a060', c.size * 1.5, 0.3);
  },
};

/** How furniture behaves as a physics object (one entry per furniture type). */
export const furnitureObjects: ObjectKindDef[] = FURNITURE.map((kind) => ({
  kind,
  solid: true,
  big: true,
  restitution: (t) => t.builder.furniture.restitution,
  pushShare: (t) => t.builder.furniture.pushShare,
  shotImpulse: (t) => t.builder.furniture.shotImpulse,
  // Barely slides when standing; flies far when flung.
  friction: (t, o) => (o.armed && DMath.hypot(o.vx, o.vy) > t.builder.furniture.minFlingSpeed ? t.builder.furniture.flungFriction : t.builder.furniture.friction),
  onTouch(world, tuning, o, f) {
    if (!o.armed) return false;
    if (DMath.hypot(o.vx, o.vy) < tuning.builder.furniture.minFlingSpeed) {
      o.armed = 0; // slowed down: harmless again
      return false;
    }
    if (!canHit(world, o.ownerId, f)) return false;
    if (!applyDamage(world, f, tuning.builder.furniture.flingDamage * o.power, o.ownerId, HEAVY)) return false;
    emitFeat(world, 'delivery', o.ownerId);
    applyHitstun(f, tuning.hitstun.furniture, tuning.world.tickRate);
    emitSound(world, 'furniture_hit', o.x, o.y);
    emitFx(world, 'burst', o.x, o.y, '#c8a060', o.radius * 2.5, 0.4);
    return true; // smashed to pieces on impact
  },
}));
