/**
 * Small drawing helpers that keep everything on the pixel-art grid: chunky circles, bars,
 * barcodes and text in the game's own pixel fonts (made by tools/art/make_font.py).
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

/**
 * A picture that never changes, drawn once and kept: far cheaper than hundreds of little squares every frame (most of all
 * in Firefox). `draw` gets a canvas with (0, 0) in its middle, `half` units to every side; it's put down at (x, y).
 */
const kept = new Map<string, HTMLCanvasElement>();
const FINE = 2 / P; // canvas pixels per unit: half an art pixel is a whole one
export function keep(ctx: Ctx, key: string, x: number, y: number, half: number, draw: (g: Ctx) => void): void {
  const size = Math.ceil(half / P) * P;
  let c = kept.get(key);
  if (!c) {
    if (kept.size > 250) kept.clear();
    c = document.createElement('canvas');
    c.width = c.height = size * 2 * FINE;
    const g = c.getContext('2d')!;
    g.scale(FINE, FINE);
    g.translate(size, size);
    draw(g);
    kept.set(key, c);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(c, snap(x) - size, snap(y) - size, size * 2, size * 2);
}

/** A little framed bar (health, charge...), centred on x. `grey` = a paler bit after it (health that can come back). */
export function pixelBar(ctx: Ctx, x: number, y: number, w: number, fill: number, color: string, h: number = P, grey = 0): void {
  const left = snap(x - w / 2);
  const top = snap(y);
  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(left - P, top - P, w + P * 2, h + P * 2);
  ctx.fillStyle = '#4a4a55';
  ctx.fillRect(left, top, w, h);
  if (grey > 0) {
    ctx.fillStyle = '#b8b8c4';
    ctx.fillRect(left, top, Math.ceil((w * Math.min(1, fill + grey)) / 2) * 2, h);
  }
  ctx.fillStyle = color;
  ctx.fillRect(left, top, Math.ceil((w * Math.max(0, Math.min(1, fill))) / 2) * 2, h);
}

/** The game's two fonts (tools/art/make_font.py): plain, and wide + heavy for titles and numbers. */
const FONT = 'Duelbound';
const WIDE = '"Duelbound Wide", Duelbound';
const font = (size: number, wide: boolean) => `${size}px ${wide ? WIDE : FONT}, monospace`;

/**
 * Pixel text, flat. `y` is the top of the letters. Sizes should be a multiple of 8 (8 = one unit per pixel).
 * `edge` draws an outline in that colour, for text over the arena.
 */
export function text(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'left', edge = '', wide = false): void {
  const u = size / 8;
  ctx.font = font(size, wide);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const w = ctx.measureText(str).width - u;
  const left = Math.round(align === 'center' ? x - w / 2 : align === 'right' ? x - w : x);
  const base = Math.round(y) + size - u;
  if (edge) {
    ctx.fillStyle = edge;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) ctx.fillText(str, left + dx * u, base + dy * u);
  }
  ctx.fillStyle = color;
  ctx.fillText(str, left, base);
}

/** The same, in the wide font (capitals only). */
export function title(ctx: Ctx, str: string, x: number, y: number, size: number, color: string, align: 'left' | 'center' | 'right' = 'left', edge = ''): void {
  text(ctx, str.toUpperCase(), x, y, size, color, align, edge, true);
}

/** A strip of barcode: always the same for the same `seed`. `u` = width of the thinnest bar. */
export function barcode(ctx: Ctx, x: number, y: number, w: number, h: number, color: string, seed = 1, u = 4): void {
  ctx.fillStyle = color;
  let r = seed * 7919 + 13;
  for (let i = 0; i < w; ) {
    r = (r * 16807) % 2147483647;
    const bar = (1 + (r % 3)) * u;
    ctx.fillRect(x + i, y, Math.min(bar, w - i), h);
    i += bar + (1 + ((r >> 5) % 2)) * u;
  }
}

/** A turning wireframe globe, thin lines. `t` in seconds. */
export function globe(ctx: Ctx, cx: number, cy: number, r: number, t: number, color: string): void {
  ctx.fillStyle = color;
  const dot = (x: number, y: number) => ctx.fillRect(Math.round(cx + x), Math.round(cy + y), 1, 1);
  for (let a = 0; a < 130; a++) {
    const s = (a / 130) * Math.PI * 2;
    dot(Math.cos(s) * r, Math.sin(s) * r);
    for (let m = 0; m < 3; m++) dot(Math.cos(s) * r * Math.cos(t * 0.25 + (m * Math.PI) / 3), Math.sin(s) * r);
  }
  for (const lat of [-0.6, 0, 0.6]) {
    const w = Math.cos(lat) * r;
    for (let x = -w; x <= w; x += 1) dot(x, Math.sin(lat) * r);
  }
}

export function textWidth(ctx: Ctx, str: string, size: number, wide = false): number {
  ctx.font = font(size, wide);
  return ctx.measureText(str).width;
}
