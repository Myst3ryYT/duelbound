/**
 * INKWELL: the rules for paint. Everything he does leaves some on the floor.
 *  - Paint is a ground zone: a round blot, a stripe (x, y) to (x2, y2), or a filled shape (poly).
 *  - He runs faster on his own. To everyone else it's just a wet floor, until it turns into spikes (spikes.ts).
 * Numbers: tuning.inkwell.paint
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { LandHook, ProjectileHook, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, Projectile, World, Zone } from '../../types.ts';
import { spawnZone } from '../../zones.ts';
import { emitSound } from '../../events.ts';

export const PAINT = 'inkwell_paint';

/** All the paint this fighter has on the floor. */
export const paintOf = (world: World, f: Fighter): Zone[] => world.zones.filter((z) => z.kind === PAINT && z.ownerId === f.id);

export const paintZone: ZoneKindDef = {
  kind: PAINT,
  onFighter(_world, tuning, z, f) {
    if (f.id === z.ownerId) f.vars.speedMult = tuning.inkwell.paint.ownSpeed;
  },
};

/** A round blot. With too many of them the oldest goes. */
function blot(world: World, tuning: Tuning, ownerId: number, x: number, y: number): void {
  const p = tuning.inkwell.paint;
  spawnZone(world, { ownerId, kind: PAINT, x, y, radius: p.blotSize, life: p.life });
  const mine = world.zones.filter((z) => z.kind === PAINT && z.ownerId === ownerId && z.x2 === undefined && !z.poly);
  if (mine.length > p.maxBlots) world.zones = world.zones.filter((z) => z !== mine[0]);
  emitSound(world, 'ink_splat', x, y);
}

/** LC: whatever it hits, or wherever it lands, there's a blot. */
export const blotHit: ProjectileHook = (world, tuning, p) => blot(world, tuning, p.ownerId, p.x, p.y);
export const blotLands: LandHook = (world, tuning, p) => blot(world, tuning, p.ownerId, p.x, p.y);

/** RC: the wave leaves a stripe behind it. (After bouncing off a mirror it starts a new one.) */
export function paintStripe(world: World, tuning: Tuning, p: Projectile): void {
  const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy) || 1;
  const mine = world.zones.filter((z) => z.kind === PAINT && z.vars?.wave === p.id);
  const last = mine[mine.length - 1];
  const straight = last && Math.abs((p.x - last.x) * p.vy - (p.y - last.y) * p.vx) < speed * 3;
  if (straight) {
    last.x2 = p.x;
    last.y2 = p.y;
    return;
  }
  const from = last ? { x: last.x2!, y: last.y2! } : { x: p.x - (p.vx / speed) * p.traveled, y: p.y - (p.vy / speed) * p.traveled };
  spawnZone(world, { ownerId: p.ownerId, kind: PAINT, ...from, x2: p.x, y2: p.y, radius: tuning.inkwell.stroke.width, life: tuning.inkwell.paint.life, vars: { wave: p.id } });
}
export const stripeHit: ProjectileHook = (world, tuning, p) => paintStripe(world, tuning, p);
export const stripeLands: LandHook = (world, tuning, p) => paintStripe(world, tuning, p);
