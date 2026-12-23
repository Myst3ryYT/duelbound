/**
 * DJ - SPACE - Crossfade (instant, misc)
 * Swap places with your speaker closest to the crosshair. Nothing can hit you for a moment.
 * With no speaker down it's a plain dash instead.
 * Numbers: tuning.dj.crossfade, tuning.dj.dash
 */
import { isReady, startCooldown, type AbilityDef } from '../../abilities.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';
import { makeDash } from '../shared/dash.ts';
import { ownSpeakers } from './speaker.ts';

const dash = makeDash('dj_crossfade', 'icon_dj_crossfade', (t) => t.dj.dash);

export const crossfade: AbilityDef = {
  ...dash,
  name: 'Crossfade',
  cooldown: (t) => t.dj.crossfade.cooldown,

  update(ctx) {
    const { world, tuning, fighter: f, slot, pressed } = ctx;
    const speakers = ownSpeakers(world, f.id);
    if (!speakers.length || f.vars.dashT > 0) {
      dash.update!(ctx);
      return;
    }
    if (!pressed || !isReady(f, slot) || f.stunT > 0 || f.hitstunT > 0 || f.pullById) return;
    const c = tuning.dj.crossfade;
    const s = speakers.reduce((a, b) => (dist(b.x, b.y, f.aimX, f.aimY) < dist(a.x, a.y, f.aimX, f.aimY) ? b : a));
    const from = { x: f.x, y: f.y };
    f.x = s.x;
    f.y = s.y;
    s.x = from.x;
    s.y = from.y;
    f.kbVx = f.kbVy = 0;
    f.invulnT = Math.max(f.invulnT, c.invincible);
    for (const p of [f, s]) emitFx(world, 'ring', p.x, p.y, '#ff4fa0', 60, 0.25);
    startCooldown(world, f, slot, c.cooldown);
    emitSound(world, 'crossfade', f.x, f.y);
  },
};
