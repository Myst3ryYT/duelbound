/**
 * INKWELL: a bottle of ink with a brush as big as he is. The floor is his canvas.
 * Everything he does leaves paint, he's fast on it, and V turns all of it into spikes at once.
 * The dream: draw a loop around someone (C), it fills in and holds them, and up come the spikes.
 * Each ability lives in its own file in this folder; paint.ts has the rules for the paint.
 */
import type { ClassDef } from '../../abilities.ts';
import { blot } from './blot.ts';
import { stroke } from './stroke.ts';
import { lineZone, outline } from './outline.ts';
import { spikes, spikesZone } from './spikes.ts';
import { blotHit, blotLands, paintStripe, paintZone, stripeHit, stripeLands } from './paint.ts';
import { makeDash } from '../shared/dash.ts';
import { PINK } from '../../../config/palette.ts';

export const INKWELL: ClassDef = {
  id: 'inkwell',
  name: 'Inkwell',
  sprite: 'class_inkwell',
  ratings: { difficulty: 4, mobility: 4, damage: 4, defense: 2 },
  abilities: {
    primary: blot, // LC
    secondary: stroke, // RC
    ability1: outline, // C
    ability2: spikes, // V
    mobility: makeDash('inkwell_dash', 'icon_inkwell_dash', (t) => t.inkwell.dash), // SPACE
  },
  zones: [paintZone, lineZone, spikesZone],
  projectileHooks: { blot: blotHit, stroke: stripeHit },
  landHooks: { blot: blotLands, stroke: stripeLands },

  tick(world, tuning, f, dt) {
    f.vars.selfSlow = f.vars.drawT > 0 ? tuning.inkwell.outline.speed : 1;
    for (const p of world.projectiles) if (p.ownerId === f.id && p.behavior === 'stroke') paintStripe(world, tuning, p);
    for (const o of world.fighters) if (o.id !== f.id) o.vars.spikedT = Math.max(0, (o.vars.spikedT ?? 0) - dt);
  },

  // How long he can keep drawing.
  crosshairBar(f, t) {
    return f.vars.drawT > 0 ? { fill: f.vars.drawT / t.inkwell.outline.time, rate: -1 / t.inkwell.outline.time, color: PINK } : null;
  },
};
