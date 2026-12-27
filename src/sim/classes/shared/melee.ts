/** What a swing or a punch hits, shared by the Shifter and the Boxer. `touches` says whether something is in its way. */
import type { Fighter, World } from '../../types.ts';
import { closestPoint, damagePlaceable } from '../../placeables.ts';
import { damageObject } from '../../objects.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';

/** Everyone he can hit that `touches` says yes to. */
export function targets(world: World, f: Fighter, touches: (x: number, y: number, size: number) => boolean): Fighter[] {
  return world.fighters.filter((t) => canHit(world, f.id, t) && t.invulnT <= 0 && touches(t.x, t.y, t.radius));
}

/** Hit whatever isn't a player: their buildings and furniture get damaged, loose things fly away from (x, y). Did it hit anything? */
export function smash(world: World, f: Fighter, x: number, y: number, touches: (x: number, y: number, size: number) => boolean, damage: number, fling: number): boolean {
  let hit = false;
  for (const p of world.placeables) {
    const c = closestPoint(p, x, y);
    if (sameTeam(world, p.ownerId, f.id) || !touches(c.x, c.y, p.radius)) continue;
    damagePlaceable(world, p, damage);
    hit = true;
  }
  for (const o of world.objects) {
    if (o.air > 0 || !touches(o.x, o.y, o.radius) || (o.maxHp > 0 && sameTeam(world, o.ownerId, f.id))) continue;
    hit = true;
    if (o.maxHp > 0) damageObject(world, o, damage);
    else {
      if (o.kind === 'slugger_bat') continue; // (it finds its own way back)
      if (o.kind === 'slugger_ball') o.ownerId = f.id; // the ball is ours now
      const a = DMath.atan2(o.y - y, o.x - x);
      o.curveT = 0;
      o.vx = DMath.cos(a) * fling;
      o.vy = DMath.sin(a) * fling;
    }
  }
  return hit;
}
