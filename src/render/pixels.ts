/**
 * Small drawing helpers that keep everything on the pixel-art grid: chunky circles, glows, bars and
 * text in the game's own pixel font (public/fonts/duelbound.ttf, made by tools/art/make_font.py).
 */
import { ART_PIXEL } from '../config/assets.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;
export const snap = (v: number) => Math.round(v / P) * P;

/** A circle outline made of art-sized pixels. */
export function pixelRing(ctx: Ctx, x: number, y: number, r: number, color: string, thick = 1, dashed = 0): void {
  ctx.fillStyle = color;
  const n = Math.max(8, Math.ceil((r * Math.PI * 2) / P));
  for (let i = 0; i < n; i++) {
    if (dashed && Math.floor(i / dashed) % 2) continue;
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(snap(x + Math.cos(a) * r) - (thick * P) / 2, snap(y + Math.sin(a) * r) - (thick * P) / 2, thick * P, thick * P);
  }
}

/** A filled ellipse made of art-sized rows. */
export function pixelDisc(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  const cx = snap(x);
  const cy = snap(y);
  for (let dy = -snap(ry); dy < ry; dy += P) {
    const w = snap(rx * Math.sqrt(Math.max(0, 1 - ((dy + P / 2) / ry) ** 2)));
    if (w > 0) ctx.fillRect(cx - w, cy + dy, w * 2, P);
  }
}

const glows = new Map<string, HTMLCanvasElement>();
/** A soft, dithered light (additive). `r` = radius in world units. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 0.5): void {
  const n = Math.max(3, Math.round(r / P));
  const key = color + n;
  let c = glows.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = n * 2;
    const g = c.getContext('2d')!;
    g.fillStyle = color;
    for (let j = 0; j < n * 2; j++)
      for (let i = 0; i < n * 2; i++) {
        const k = 1 - Math.hypot(i + 0.5 - n, j + 0.5 - n) / n;
        if (k <= 0) continue;
        g.globalAlpha = Math.min(1, Math.ceil(k * 5 - ((i + j) % 2) * 0.5) / 6); // a few flat steps, with a checker between them
        g.fillRect(i, j, 1, 1);
      }
    glows.set(key, c);
  }
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  ctx.drawImage(c, snap(x) - n * P, snap(y) - n * P, n * 2 * P, n * 2 * P);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

/** A little framed bar (health, charge...), centred on x. */
export function pixelBar(ctx: Ctx, x: number, y: number, w: number, fill: number, color: string, h: number = P): void {
  const left = snap(x - w / 2);
  const top = snap(y);
  ctx.fillStyle = '#140c14';
  ctx.fillRect(left - P, top - P, w + P * 2, h + P * 2);
  ctx.fillStyle = '#3a2630';
  ctx.fillRect(left, top, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(left, top, Math.ceil((w * Math.max(0, Math.min(1, fill))) / 2) * 2, h);
}

export const FONT = 'Duelbound';

/**
 * Pixel text. `y` is the top of the letters. Sizes should be a multiple of 8 (8 = one unit per pixel).
 * `edge` draws a dark outline; every line also gets a hard shadow below it.
 */
export function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'left', edge = '#140c14'): void {
  const u = size / 8;
  ctx.font = `${size}px ${FONT}, monospace`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const w = ctx.measureText(str).width - u;
  const left = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const base = Math.round(y) + size - u;
  if (edge) {
    ctx.fillStyle = edge;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [0, 2], [1, 2]]) ctx.fillText(str, left + dx * u, base + dy * u);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, left, base);
}

export function textWidth(ctx: Ctx, str: string, size: number): number {
  ctx.font = `${size}px ${FONT}, monospace`;
  return ctx.measureText(str).width;
}
