/**
 * SLUGGER: one bat, one glove, one ball. Green and white, pinstripes.
 * Everything is about the ball: pop it up, smash it, throw the bat through it, or pitch it round a corner.
 * Each ability lives in its own file in this folder; ball.ts also has the ball itself.
 */
import { PINK } from '../../../config/palette.ts';
import type { ClassDef } from '../../abilities.ts';
import { bat, batObject, updateBat } from './bat.ts';
import { ballObject, pop, updateBall } from './ball.ts';
import { glove } from './glove.ts';
import { curveball } from './curveball.ts';
import { makeDash } from '../shared/dash.ts';

export const SLUGGER: ClassDef = {
  id: 'slugger',
  name: 'Slugger',
  sprite: 'class_slugger',
  ratings: { difficulty: 4, mobility: 3, damage: 4, defense: 3 },
  abilities: {
    primary: bat, // LC
    secondary: pop, // RC
    ability1: glove, // C
    ability2: curveball, // V
    mobility: makeDash('slugger_dash', 'icon_slugger_dash', (t) => t.slugger.dash), // SPACE
  },
  objects: [ballObject, batObject],
  tick(world, tuning, f, dt) {
    updateBall(world, tuning, f, dt);
    updateBat(world, tuning, f, dt);
    const v = f.vars;
    v.selfSlow = v.gloveT > 0 || v.gloveThrowT > 0 ? tuning.slugger.glove.slow : 1;
  },
  crosshairBar(f, t) {
    const { gloveT = 0, batT = 0 } = f.vars;
    if (gloveT > 0) return { fill: gloveT / t.slugger.glove.time, rate: -1 / t.slugger.glove.time, color: '#ffffff' };
    if (batT > 0.1) return { fill: Math.min(1, batT / t.slugger.bat.holdTime), rate: 1 / t.slugger.bat.holdTime, color: batT >= t.slugger.bat.holdTime ? PINK : '#ffffff' };
    return null;
  },
};
