/**
 * What being stunned looks like (the rules: stun() in sim/status.ts). Two kinds, and nobody should have to think about which:
 *  - small: a start. White lines jump off their head, and that's it.
 *  - big: dazed. Yellow stars circle over their head for as long as it lasts.
 * If it's you, the edges of the screen close in in the same colours: a thin white flicker, or yellow teeth.
 */
import type { Fighter } from '../sim/types.ts';
import { stamp } from './fx/shared.ts';
import { INK, P } from './painter.ts';
import { snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
export const STUN = '#ffd800';

/** Stunned? (Falling into a pit uses the same timer, but that's something else.) */
export const isStunned = (f: Fighter): boolean => f.stunT > 0 && f.hp > 0 && !(f.vars.fallT > 0);

/** Over their head. (x, y) = the middle of the fighter. */
export function drawStun(ctx: Ctx, f: Fighter, x: number, y: number, clock: number): void {
  if (f.vars.stunBig) {
    const n = 3;
    const at = Array.from({ length: n }, (_, i) => clock * 5 + (i * Math.PI * 2) / n).sort((a, b) => Math.sin(a) - Math.sin(b)); // (the ones behind first)
    for (const a of at) stamp(ctx, snap(x + Math.cos(a) * 33), snap(y - 50 + Math.sin(a) * 9), 'dizzy', Math.sin(a) > -0.3 ? STUN : '#d89a00');
    return;
  }
  // Lines fanning out from the top of their head, jumping in and out.
  const out = Math.floor(clock * 14) % 2 ? 6 : 0;
  for (const a of [-2.5, -1.95, -1.19, -0.64]) {
    for (let r = 0; r < 4; r++) {
      const [lx, ly] = [snap(x + Math.cos(a) * (36 + out + r * P)), snap(y - 20 + Math.sin(a) * (30 + out + r * P))];
      ctx.fillStyle = INK;
      ctx.fillRect(lx - P, ly - P, P * 3, P * 3);
    }
    for (let r = 0; r < 4; r++) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(snap(x + Math.cos(a) * (36 + out + r * P)), snap(y - 20 + Math.sin(a) * (30 + out + r * P)), P, P);
    }
  }
}

/** Around the screen of whoever is stunned: from (x, y), w by h. It lets go in the last moments. */
export function drawStunEdge(ctx: Ctx, f: Fighter, x: number, y: number, w: number, h: number, clock: number): void {
  const big = !!f.vars.stunBig;
  const k = Math.min(1, f.stunT / (big ? 0.3 : 0.2));
  const step = P * 4;
  const deep = (big ? 36 : 15) * k;
  const beat = Math.floor(clock * (big ? 9 : 16));
  /** How far a tooth reaches in: different for each, and again on every beat. */
  const tooth = (i: number) => {
    const r = Math.sin(i * 12.9898 + beat * 3.7) * 43758.5453;
    return deep * (0.2 + 0.8 * (r - Math.floor(r)));
  };
  const layer = (color: string, alpha: number, reach: number) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    for (let i = 0; i * step < w; i++) {
      const [a, b] = [snap(tooth(i) * reach), snap(tooth(i + 500) * reach)];
      ctx.fillRect(x + i * step, y, step, a);
      ctx.fillRect(x + i * step, y + h - b, step, b);
    }
    for (let i = 0; i * step < h; i++) {
      const [a, b] = [snap(tooth(i + 1000) * reach), snap(tooth(i + 1500) * reach)];
      ctx.fillRect(x, y + i * step, a, step);
      ctx.fillRect(x + w - b, y + i * step, b, step);
    }
  };
  ctx.save();
  if (big) {
    layer(INK, 0.3, 1.4);
    layer(STUN, 0.9, 1);
  } else layer('#ffffff', 0.75, 1);
  ctx.restore();
}
