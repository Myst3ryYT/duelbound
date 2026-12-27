/**
 * BOXER: everything he does is about getting someone into his ring.
 * Out in the open he only has a glove on a spring. Step In gets him close (and back out) untouched, and every hit gives
 * him his legs back. The Ring only holds if they're in it when the ropes are up. Then they can't use anything any more,
 * and he has his fists: click as fast as you can. The Haymaker sends them into the ropes, and the ropes send them back.
 * Each ability lives in its own file in this folder.
 */
import type { ClassDef } from '../../abilities.ts';
import { fists, footwork, jab } from './jab.ts';
import { stepIn } from './stepIn.ts';
import { haymaker, haymakerBar } from './haymaker.ts';
import { ring, ringZone } from './ring.ts';
import { makeDash } from '../shared/dash.ts';
import { emitSound } from '../../events.ts';

export const BOXER: ClassDef = {
  id: 'boxer',
  name: 'Boxer',
  sprite: 'class_boxer',
  ratings: { difficulty: 3, mobility: 5, damage: 4, defense: 3 },
  abilities: {
    primary: jab, // LC
    secondary: stepIn, // RC
    ability1: haymaker, // C
    ability2: ring, // V
    mobility: makeDash('boxer_dash', 'icon_boxer_dash', (t) => t.boxer.dash), // SPACE
  },
  zones: [ringZone],

  projectileHooks: {
    boxer_spring: (world, tuning, p, target) => {
      const f = world.fighters.find((o) => o.id === p.ownerId);
      if (f?.classId === 'boxer') footwork(tuning, f);
      emitSound(world, 'spring_hit', target.x, target.y);
    },
  },

  // His fists, in the ring. Right click again = back out.
  abilityNow(f, slot) {
    if (slot === 'primary' && fists(f)) return { name: 'Fists', icon: 'icon_boxer_jab' };
    return slot === 'secondary' && f.vars.outT > 0 ? { name: 'Step Out', icon: 'icon_boxer_out' } : this.abilities[slot];
  },

  tick(_world, tuning, f) {
    f.vars.selfSlow = tuning.boxer.footwork.walk * (f.vars.hayT > 0 ? tuning.boxer.haymaker.slow : 1);
  },

  crosshairBar: haymakerBar,
};
