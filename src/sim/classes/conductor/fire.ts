/**
 * CONDUCTOR - on fire. Dashing across his own track sets him alight: he walks and shovels faster (coal.ts), for as long as
 * it lasts. The next dash blows it out again, unless that one goes across the track too.
 * So he has to choose: stay fast, or get out of the way.
 * Fighter variables: burning = 1 while he's on fire, dashed = 1 if he was dashing a tick ago, wasX / wasY = where he was then.
 * Numbers: tuning.conductor.burn
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { emitFx, emitSound } from '../../events.ts';
import { DMath } from '../../dmath.ts';

/** Once per tick. */
export function updateFire(world: World, tuning: Tuning, f: Fighter): void {
  const v = f.vars;
  const dashing = v.dashT > 0;
  if (dashing && !v.dashed && v.burning) {
    v.burning = 0;
    emitSound(world, 'burn_out', f.x, f.y);
  }
  const sliding = v.slideX || v.slideY; // (he skids on after a dash: that still counts)
  if ((dashing || v.dashed || sliding) && !v.burning && world.zones.some((z) => z.kind === 'conductor_track' && z.ownerId === f.id && crossed(z, f))) {
    v.burning = 1;
    emitFx(world, 'burst', f.x, f.y, '#ff8a00', 60, 0.3);
    emitSound(world, 'burn_start', f.x, f.y);
  }
  v.dashed = dashing ? 1 : 0;
  v.wasX = f.x;
  v.wasY = f.y;
  v.selfSlow = v.burning ? tuning.conductor.burn.walk : 1;
}

/** Has he just dashed over the middle of this track? (Not only along it. Starting right on top of it counts.) */
function crossed(z: Zone, f: Fighter): boolean {
  const v = f.vars;
  const [dx, dy] = [(z.x2 ?? z.x) - z.x, (z.y2 ?? z.y) - z.y];
  const len = DMath.hypot(dx, dy) || 1;
  const side = (x: number, y: number) => ((y - z.y) * dx - (x - z.x) * dy) / len; // how far to the side of it
  if (Math.abs(v.dashDY * dx - v.dashDX * dy) / len < 0.25) return false;
  const [before, now] = [side(v.wasX ?? f.x, v.wasY ?? f.y), side(f.x, f.y)];
  return Math.abs(before) < 6 || Math.abs(now) < 6 || before < 0 !== now < 0;
}
