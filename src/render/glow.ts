/**
 * The soft things: light, sheen, foil, liquid. Everything else in the game is hard pixels, so these are only for the
 * things that should really stand out (the fancier cosmetics). Plain canvas drawing, no filters: `ctx.filter` doesn't
 * work in every browser. All of it is off with "Glow and ripples" in the settings.
 */
import { COMFORT } from '../platform/comfort.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const spots = new Map<string, HTMLCanvasElement>();

/** A round spot that fades to nothing, made once per colour (#rrggbb). */
function spot(color: string): HTMLCanvasElement {
  let c = spots.get(color);
  if (!c) {
    c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 'ff'], [0.25, 'b0'], [0.55, '40'], [0.8, '10'], [1, '00']] as const) fade.addColorStop(at, color + a);
    g.fillStyle = fade;
    g.fillRect(0, 0, 64, 64);
    spots.set(color, c);
  }
  return c;
}

/** Soft light around (x, y). `add` = brightens what's under it (good on dark), otherwise it's a coloured haze (good on anything). */
export function light(g: Ctx, x: number, y: number, r: number, color: string, alpha = 0.5, ry = r, add = false): void {
  if (!COMFORT.effects || !(r > 0) || !(ry > 0) || !(alpha > 0)) return;
  g.save();
  g.imageSmoothingEnabled = true;
  if (add) g.globalCompositeOperation = 'lighter';
  g.globalAlpha *= Math.min(1, alpha);
  g.drawImage(spot(color), x - r, y - ry, r * 2, ry * 2);
  g.restore();
}

/** A camera flare: a bright core with a long thin streak through it. */
export function flare(g: Ctx, x: number, y: number, r: number, color: string, alpha = 0.8): void {
  light(g, x, y, r, color, alpha * 0.6, r, true);
  light(g, x, y, r * 2.6, color, alpha * 0.8, r * 0.07, true);
  light(g, x, y, r * 0.3, '#ffffff', alpha, r * 0.3, true);
}

/** Beams of light turning around a point. */
export function beams(g: Ctx, x: number, y: number, r: number, n: number, turn: number, colors: readonly string[], alpha: number): void {
  if (!COMFORT.effects || !(r > 0)) return;
  g.save();
  g.translate(x, y);
  g.globalAlpha *= alpha;
  for (let i = 0; i < n; i++) {
    const color = colors[i % colors.length];
    const fade = g.createRadialGradient(0, 0, 0, 0, 0, r);
    fade.addColorStop(0, `${color}cc`);
    fade.addColorStop(1, `${color}00`);
    g.fillStyle = fade;
    const a = turn + (i / n) * TAU;
    const half = (0.22 + 0.1 * Math.sin(turn * 3 + i * 2.1)) * (6 / n);
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a - half) * r, Math.sin(a - half) * r);
    g.lineTo(Math.cos(a + half) * r, Math.sin(a + half) * r);
    g.fill();
  }
  g.restore();
}

/** Fill the w x h box with a gradient. */
function wash(g: Ctx, x: number, y: number, w: number, h: number, fill: CanvasGradient, alpha: number, mode: GlobalCompositeOperation): void {
  g.save();
  g.globalAlpha *= alpha;
  g.globalCompositeOperation = mode;
  g.fillStyle = fill;
  g.fillRect(x, y, w, h);
  g.restore();
}

/** A soft diagonal shine that crosses the box every few seconds. */
export function sheen(g: Ctx, x: number, y: number, w: number, h: number, t: number, color = '#ffffff', alpha = 0.45, every = 3.5): void {
  if (!COMFORT.effects) return;
  const long = w + h;
  const at = ((t / every) % 1) * long * 1.8 - long * 0.4;
  const [cx, cy] = [x + at * 0.75, y + at * 0.66];
  const half = long * 0.09;
  const band = g.createLinearGradient(cx - half, cy - half, cx + half, cy + half);
  band.addColorStop(0, `${color}00`);
  band.addColorStop(0.5, `${color}ff`);
  band.addColorStop(1, `${color}00`);
  wash(g, x, y, w, h, band, alpha, 'overlay');
  wash(g, x, y, w, h, band, alpha * 0.4, 'lighter');
}

/** Trading card foil: rainbow bands that slide as if you tilted it. */
export function foil(g: Ctx, x: number, y: number, w: number, h: number, t: number, alpha = 0.6): void {
  if (!COMFORT.effects) return;
  const long = w + h;
  const tilt = Math.sin(t * 0.7) * long * 0.35;
  const rainbow = g.createLinearGradient(x + tilt - w * 0.3, y, x + tilt + w * 1.2, y + h);
  for (let i = 0; i <= 18; i++) rainbow.addColorStop(i / 18, `hsl(${(i * 60 + t * 25) % 360}, 95%, ${i % 3 === 1 ? 70 : 55}%)`);
  wash(g, x, y, w, h, rainbow, alpha, 'overlay');
  wash(g, x, y, w, h, rainbow, alpha * 0.28, 'lighter');
}

/** Light coming in from the edges of the box. */
export function edgeGlow(g: Ctx, x: number, y: number, w: number, h: number, size: number, color: string, alpha: number): void {
  if (!COMFORT.effects) return;
  for (const [x0, y0, x1, y1] of [[x, y, x + size, y], [x + w, y, x + w - size, y], [x, y, x, y + size], [x, y + h, x, y + h - size]]) {
    const fade = g.createLinearGradient(x0, y0, x1, y1);
    fade.addColorStop(0, `${color}ff`);
    fade.addColorStop(0.35, `${color}66`);
    fade.addColorStop(1, `${color}00`);
    wash(g, x, y, w, h, fade, alpha, 'source-over');
  }
}

/** Slow liquid in up to four colours: worked out at 20 x 28 points, then blown up smoothly. */
const pool = document.createElement('canvas');
pool.width = 20;
pool.height = 28;
export function liquid(g: Ctx, x: number, y: number, w: number, h: number, t: number, colors: readonly string[]): void {
  const p = pool.getContext('2d')!;
  const d = p.createImageData(pool.width, pool.height);
  const c = colors.map((hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)));
  for (let r = 0; r < pool.height; r++) for (let q = 0; q < pool.width; q++) {
    const wave = Math.sin(q * 0.32 + t * 0.9 + Math.sin(r * 0.21 + t * 0.6) * 2) + Math.sin(r * 0.27 - t * 0.7 + Math.sin(q * 0.25 - t * 0.4) * 2.2);
    const k = ((wave + 2) / 4) * (c.length - 1);
    const i = Math.min(c.length - 2, Math.floor(k));
    const at = (r * pool.width + q) * 4;
    for (let ch = 0; ch < 3; ch++) d.data[at + ch] = c[i][ch] + (c[i + 1][ch] - c[i][ch]) * (k - i);
    d.data[at + 3] = 255;
  }
  p.putImageData(d, 0, 0);
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  // (half a point in from the edge, or the browser fades the border out)
  g.drawImage(pool, 0.5, 0.5, pool.width - 1, pool.height - 1, x, y, w, h);
  g.restore();
}
