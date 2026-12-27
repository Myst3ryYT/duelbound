/**
 * REFRACTOR: multiplies and ricochets shots with mirrors. Glassy, refractive look.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { shotgun } from './shotgun.ts';
import { ray } from './ray.ts';
import { mirror } from './mirror.ts';
import { makeDash } from '../shared/dash.ts';
import { PELLET, vanish, vanishedHit } from './vanish.ts';

export const REFRACTOR: ClassDef = {
  id: 'refractor',
  name: 'Refractor',
  sprite: 'class_refractor',
  ratings: { difficulty: 4, mobility: 3, damage: 5, defense: 2 },
  abilities: {
    primary: shotgun, // LC
    secondary: ray, // RC
    ability1: mirror, // C
    ability2: vanish, // V
    mobility: makeDash('refractor_dash', 'icon_refractor_dash', (t) => t.refractor.dash), // SPACE
  },

  projectileHooks: { [PELLET]: vanishedHit },

  crosshairCharges: 'ability1', // mirrors left, shown above the crosshair

  // Mind Ray resource pool, shown next to the crosshair whenever it isn't full.
  crosshairBar(f, t) {
    const r = t.refractor.ray;
    const pool = f.vars.rayPool ?? r.pool;
    if (pool >= r.pool && !f.vars.rayOn) return null;
    const refilling = !f.vars.rayOn && (f.vars.rayIdle ?? 0) >= r.refillDelay;
    const rate = f.vars.rayOn ? -r.drain / r.pool : refilling ? r.refill / r.pool : 0;
    return { fill: pool / r.pool, rate, color: '#c58cff' };
  },
};
