/** Small things all the cosmetic effects draw with. (x, y) is always the middle of the fighter; their feet are FEET lower. */
import { ART_PIXEL } from '../../config/assets.ts';
import { type Ctx, rand } from '../particles.ts';
import { snap } from '../pixels.ts';
import { shape } from '../shapes.ts';

export const P = ART_PIXEL;
export const TAU = Math.PI * 2;
export const FEET = 34;
export const INK = '#0b0b0e';
export const DUST = ['#d6d7d4', '#c4c6c3', '#98999a'];

/** One art-sized block (or a few). */
export const dot = (g: Ctx, x: number, y: number, color: string, w = 1, h = w) => {
  g.fillStyle = color;
  g.fillRect(snap(x), snap(y), w * P, h * P);
};
export const stamp = (g: Ctx, x: number, y: number, name: string, color: string, frame = 0, big = 1) => {
  const s = shape(name, color, frame);
  g.drawImage(s, snap(x - (s.width * P * big) / 2), snap(y - (s.height * P * big) / 2), s.width * P * big, s.height * P * big);
};
/** Straight up from the floor: a see-through column of light. */
export const column = (g: Ctx, x: number, y: number, half: number, color: string, alpha: number) => {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(snap(x - half), 0, snap(half) * 2, Math.max(0, snap(y)));
  g.globalAlpha = 1;
};

/** A jagged bolt between two points. */
export function bolt(g: Ctx, x0: number, y0: number, x1: number, y1: number, colors: readonly string[], jag = 22, thick = 3): void {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
  const pts = Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n + (i % n ? rand(-jag, jag) : 0), y: y0 + ((y1 - y0) * i) / n + (i % n ? rand(-jag / 2, jag / 2) : 0) }));
  for (const [color, w] of [[colors[1] ?? '#ffffff', thick], [colors[0], Math.max(1, thick - 2)]] as const)
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / P);
      for (let s = 0; s < steps; s++) dot(g, a.x + ((b.x - a.x) * s) / steps - (w * P) / 2, a.y + ((b.y - a.y) * s) / steps - (w * P) / 2, color, w);
    }
}
