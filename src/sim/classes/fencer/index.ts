/**
 * FENCER: in, one perfect hit, and back out before they turn around. White jacket, green sash.
 * Everything leads to the Lunge: the dagger lets it find them from anywhere, a well timed sidestep
 * charges it for free, a feint baits out their dash first, and the Cut keeps them busy from a distance in between.
 * Each ability lives in its own file in this folder.
 */
import { PINK } from '../../../config/palette.ts';
import type { ClassDef } from '../../abilities.ts';
import { canHit } from '../../teams.ts';
import { cut } from './cut.ts';
import { lunge } from './lunge.ts';
import { sidestep } from './sidestep.ts';
import { dagger, daggerHit } from './dagger.ts';
import { makeDash } from '../shared/dash.ts';

export const FENCER: ClassDef = {
  id: 'fencer',
  name: 'Fencer',
  sprite: 'class_fencer',
  ratings: { difficulty: 4, mobility: 5, damage: 4, defense: 2 },
  abilities: {
    primary: cut, // LC
    secondary: lunge, // RC
    ability1: sidestep, // C
    ability2: dagger, // V
    mobility: makeDash('fencer_dash', 'icon_fencer_dash', (t) => t.fencer.dash), // SPACE
  },
  projectileHooks: { dagger: daggerHit },

  tick(world, tuning, f, dt) {
    const v = f.vars;
    v.dizzyT = Math.max(0, (v.dizzyT ?? 0) - dt);
    v.riposteT = Math.max(0, (v.riposteT ?? 0) - dt);
    const l = tuning.fencer.lunge;
    v.selfSlow = v.dizzyT > 0 ? l.missSlow : v.lungeT > 0 ? l.slow : 1;
    for (const o of world.fighters) if (canHit(world, f.id, o) && (o.vars.daggerBy ?? f.id) === f.id) o.vars.daggerT = Math.max(0, (o.vars.daggerT ?? 0) - dt);
  },

  // The lunge charging up. Pink = full power.
  crosshairBar(f, t) {
    const { lungeT = 0 } = f.vars;
    if (!(lungeT > 0)) return null;
    const k = lungeT / t.fencer.lunge.chargeTime;
    return { fill: Math.min(1, k), rate: 1 / t.fencer.lunge.chargeTime, color: k >= 1 ? PINK : '#ffffff' };
  },
};
