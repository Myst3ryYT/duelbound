/** Cards: the background of the portrait, and the frame around it. */
import type { Item } from '../../config/cosmetics.ts';
import { edgeGlow, foil, light, liquid, sheen } from '../glow.ts';
import type { Ctx } from '../particles.ts';
import { shape } from '../shapes.ts';
import { INK, TAU } from './shared.ts';

/** Fill w x h (already clipped) at (x, y). `u` = size of one pixel. */
type Card = (g: Ctx, x: number, y: number, w: number, h: number, u: number, t: number, i: Item) => void;
const box = (g: Ctx, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
};
const noise = (n: number) => Math.abs(Math.sin(n * 127.1) * 43758.5453) % 1;
const CARDS: Record<string, Card> = {
  liquid: (g, x, y, w, h, _u, t, i) => {
    liquid(g, x, y, w, h, t, i.colors!);
    sheen(g, x, y, w, h, t, '#ffffff', 0.35, 5);
  },
  // Trading card foil over a pattern of little diamonds.
  foil: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    for (let r = 0; r * u < h; r++) for (let c = 0; c * u < w; c++) if ((c + r) % 8 === 0 || (c - r + 800) % 8 === 0) box(g, x + c * u, y + r * u, u, u, i.colors![1]);
    foil(g, x, y, w, h, t, 0.95);
    sheen(g, x, y, w, h, t, '#ffffff', 0.6, 3);
  },
  stripes: (g, x, y, w, h, u, t, i) => {
    for (let r = 0; r * u < h; r++) for (let c = -8; c * 8 * u < w + 16 * u; c++) box(g, x + (c * 8 + ((r + Math.floor(t * 5)) % 8)) * u, y + r * u, 8 * u, u, i.colors![Math.abs(c) % 2]);
  },
  dots: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    const s = Math.floor(t * 4) % 8;
    for (let r = -1; r * 4 * u < h; r++) for (let c = -1; c * 8 * u < w + 8 * u; c++) box(g, x + (c * 8 + (Math.abs(r) % 2) * 4 + s) * u, y + (r * 4 + 1) * u, 2 * u, 2 * u, i.colors![1]);
  },
  checker: (g, x, y, w, h, u, t, i) => {
    for (let r = 0; r * 4 * u < h; r++) for (let c = 0; c * 4 * u < w; c++) {
      const wave = Math.round(Math.sin(t * 3 + c * 0.7) * 1.2) * u;
      box(g, x + c * 4 * u, y + r * 4 * u + wave, 4 * u, 5 * u, i.colors![(r + c) % 2]);
    }
  },
  icons: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    const s = shape(i.shape!, i.colors![1]);
    const off = Math.floor(t * 5) % 9;
    for (let r = -1; r * 9 * u < h; r++) for (let c = -1; c * 10 * u < w; c++) g.drawImage(s, x + (c * 10 + (Math.abs(r) % 2) * 5) * u, y + (r * 9 + off) * u, s.width * u, s.height * u);
  },
  rain: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    for (let n = 0; n < (w * h) / (u * u) / 22; n++) box(g, x + Math.floor(noise(n) * (w / u)) * u, y + ((Math.floor(noise(n + 99) * (h / u) + t * (30 + noise(n + 7) * 20)) % Math.ceil(h / u + 4)) - 3) * u, u, 3 * u, i.colors![1]);
  },
  warp: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    for (let n = 0; n < 46; n++) {
      const a = noise(n) * TAU;
      const k = (noise(n + 31) + t * 0.6) % 1;
      for (let s = 0; s < 1 + k * 4; s++) {
        const d = (k ** 2 * 0.75 + s * 0.02) * Math.max(w, h);
        box(g, x + Math.floor((w / 2 + Math.cos(a) * d) / u) * u, y + Math.floor((h / 2 + Math.sin(a) * d) / u) * u, u, u, i.colors![n % 3 ? 1 : 2]);
      }
    }
  },
  sunset: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    const rows = Math.ceil(h / u);
    const r = Math.min(w, h) / u / 2.6;
    const cy = rows * 0.5;
    for (let k = -Math.floor(r); k < r * 0.45; k++) {
      if (k > -r * 0.2 && (k + 40) % 3 === 0) continue;
      const half = Math.floor(Math.sqrt(r * r - k * k));
      box(g, x + w / 2 - half * u, y + Math.floor(cy + k) * u, half * 2 * u, u, i.colors![k < -r * 0.2 ? 2 : 1]);
    }
    const hz = Math.floor(cy + r * 0.45);
    box(g, x, y + hz * u, w, h, '#17042a');
    for (let k = 0; k < 5; k++) box(g, x, y + Math.floor(hz + ((k + ((t * 1.2) % 1)) / 5) ** 2 * (rows - hz)) * u, w, u, i.colors![3]);
    for (let c = -5; c <= 5; c++) for (let q = hz; q < rows; q++) box(g, x + Math.floor((w / 2 + c * (2 + (q - hz) * 0.9) * 1.6 * u) / u) * u, y + q * u, u, u, i.colors![3]);
  },
  code: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    for (let c = 0; c * 3 * u < w; c++) for (let k = 0; k < 7; k++) {
      const head = Math.floor(noise(c) * 60 + t * (7 + noise(c + 5) * 9)) % Math.ceil(h / u / 3 + 7);
      if (noise(c * 7 + k + Math.floor(t * 5)) > 0.2) box(g, x + c * 3 * u, y + (head - k) * 3 * u, 2 * u, 2 * u, k ? i.colors![k < 3 ? 1 : 2] : '#ffffff');
    }
  },
  fire: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, '#2a0a0a');
    const rows = Math.ceil(h / u);
    for (let c = 0; c * u < w; c++) {
      const flame = 0.45 + 0.2 * Math.sin(c * 0.7 + t * 5) + 0.15 * Math.sin(c * 1.9 - t * 8) + noise(c + Math.floor(t * 12)) * 0.12;
      [[1, 3], [0.72, 2], [0.45, 1], [0.2, 0]].forEach(([k, n]) => box(g, x + c * u, y + (rows - Math.floor(rows * flame * k)) * u, u, h, i.colors![n]));
    }
  },
  aurora: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![0]);
    for (let n = 0; n < 20; n++) box(g, x + Math.floor((noise(n) * w) / u) * u, y + Math.floor((noise(n + 50) * h) / u) * u, u, u, '#c8d8f0');
    for (let b = 0; b < 3; b++) for (let c = 0; c * u < w; c++) {
      const top = h * (0.18 + b * 0.16) + Math.sin(c * 0.22 + t * (0.8 + b * 0.3) + b * 2) * h * 0.1;
      const long = h * (0.22 + 0.08 * Math.sin(c * 0.5 + t * 1.7));
      g.globalAlpha = 0.55;
      box(g, x + c * u, y + Math.floor(top / u) * u, u, Math.floor(long / u) * u, i.colors![1 + b]);
      g.globalAlpha = 1;
    }
  },
  metal: (g, x, y, w, h, u, t, i) => {
    box(g, x, y, w, h, i.colors![1]);
    for (let r = 0; r * u < h; r++) if (noise(r) > 0.6) box(g, x, y + r * u, w, u, i.colors![0]);
    const at = Math.floor(((t * 0.4) % 1.6) * (w / u + 30)) - 20;
    for (let r = 0; r * u < h; r++) {
      box(g, x + (at - Math.floor(r / 2)) * u, y + r * u, 5 * u, u, i.colors![2]);
      box(g, x + (at + 7 - Math.floor(r / 2)) * u, y + r * u, 2 * u, u, i.colors![2]);
    }
    for (const [a, b] of [[1, 1], [w / u - 3, 1]]) box(g, x + a * u, y + b * u, 2 * u, 2 * u, i.colors![0]);
  },
  facets: (g, x, y, w, h, u, t, i) => {
    for (let r = 0; r * u < h; r++) for (let c = 0; c * u < w; c++) {
      const [a, b] = [Math.floor((c + r) / 7), Math.floor((c - r + 700) / 7)];
      box(g, x + c * u, y + r * u, u, u, i.colors![Math.floor(noise(a * 13 + b * 7) * 3 + 0.9 + Math.sin(t * 2 + a + b) * 0.9) & 3]);
    }
  },
};
/** What lies over a background: light, sheen. */
const CARD_LIGHT: Record<string, Card> = {
  warp: (g, x, y, w, h, _u, t, i) => light(g, x + w / 2, y + h / 2, w * (0.5 + 0.05 * Math.sin(t * 3)), i.colors![2], 0.6, w * 0.5, true),
  sunset: (g, x, y, w, h, _u, _t, i) => {
    light(g, x + w / 2, y + h * 0.42, w * 0.75, i.colors![1], 0.55, w * 0.75, true);
    light(g, x + w / 2, y + h * 0.66, w, i.colors![3], 0.4, h * 0.1, true);
  },
  code: (g, x, y, w, h, _u, _t, i) => light(g, x + w / 2, y + h * 0.4, w * 0.8, i.colors![1], 0.28, h * 0.6, true),
  fire: (g, x, y, w, h, _u, t, i) => light(g, x + w / 2, y + h, w, i.colors![2], 0.6 + 0.1 * Math.sin(t * 9), h * 0.7, true),
  aurora: (g, x, y, w, h, _u, t, i) => {
    for (let n = 0; n < 3; n++) light(g, x + w * (0.5 + 0.35 * Math.sin(t * 0.5 + n * 2)), y + h * (0.22 + n * 0.15), w * 0.6, i.colors![1 + n], 0.4, h * 0.2, true);
  },
  metal: (g, x, y, w, h, _u, t) => sheen(g, x, y, w, h, t),
  facets: (g, x, y, w, h, _u, t) => {
    foil(g, x, y, w, h, t, 0.35);
    sheen(g, x, y, w, h, t, '#ffffff', 0.5, 4);
  },
};
export const cardFx = (i: Item | undefined): Card | undefined => withLight(CARDS[i?.fx ?? ''], CARD_LIGHT[i?.fx ?? '']);
const withLight = (draw: Card | undefined, over: Card | undefined): Card | undefined =>
  draw && over ? (...a) => {
    draw(...a);
    over(...a);
  } : draw;


/** One pixel of a frame: s = how far along the edge (clockwise, of `len`), d = how far in from it. null = nothing there. */
type Cell = (s: number, d: number, len: number, t: number, c: string[]) => string | null;
/** Pixels go round the edge, `thick` deep (and `reach` more, for things that stick out into the picture). */
function rim(g: Ctx, x: number, y: number, w: number, h: number, u: number, t: number, c: string[], reach: number, cell: Cell): void {
  const [cols, rows] = [Math.floor(w / u), Math.floor(h / u)];
  const deep = thick(w, u) + reach;
  const len = 2 * (cols + rows);
  for (let r = 0; r < rows; r++) for (let k = 0; k < cols; k++) {
    const d = Math.min(r, k, rows - 1 - r, cols - 1 - k);
    if (d >= deep) {
      k = cols - 1 - deep; // (skip the middle)
      continue;
    }
    const s = d === r ? k : d === cols - 1 - k ? cols + r : d === rows - 1 - r ? cols + rows + (cols - k) : 2 * cols + rows + (rows - r);
    const col = cell(s, d, len, t, c);
    if (col) box(g, x + k * u, y + r * u, u, u, col);
  }
}
export const thick = (w: number, u: number): number => (w / u < 30 ? 2 : w / u < 50 ? 3 : 4);
/** `reach` = how much further in than a plain frame it can go. */
const CELLS: Record<string, { reach?: number; cell: Cell }> = {
  solid: { cell: (_s, d, _l, _t, c) => c[Math.min(d, 2)] },
  stripes: { cell: (s, d, _l, t, c) => c[Math.floor((s + d + t * 5) / 4) % 2] },
  film: { cell: (s, d, _l, t, c) => (d === 1 && Math.floor(s + t * 4) % 5 < 2 ? c[1] : c[0]) },
  chain: { cell: (s, d, _l, _t, c) => (s % 7 < 4 ? (d === 0 || d === 2 || s % 7 === 0 || s % 7 === 3 ? c[1] : c[0]) : d === 1 ? c[2] : c[0]) },
  teeth: { reach: 3, cell: (s, d, _l, _t, c) => (d < 1 ? c[0] : d < 5 - Math.abs((s % 7) - 3) * 1.4 ? c[1] : d < 2 ? c[0] : null) },
  stitch: { cell: (s, d, _l, _t, c) => (d === 1 && s % 6 < 3 ? c[1] : c[0]) },
  ice: { reach: 5, cell: (s, d, _l, t, c) => (d < 2 + noise(Math.floor(s / 2)) * 6 * (s % 2 ? 1 : 0.6) ? (noise(s * 3 + d + Math.floor(t * 3)) > 0.93 ? '#ffffff' : c[Math.min(3, 1 + Math.floor(d / 2))]) : null) },
  chase: { cell: (s, d, _l, t, c) => (d !== 1 ? c[0] : s % 4 > 1 ? c[0] : c[1 + ((Math.floor(s / 4) + Math.floor(t * 6)) % 3)]) },
  circuit: { reach: 2, cell: (s, d, len, t, c) => {
    if (d === 1) return Math.abs(((t * 22) % len) - s) < 3 ? c[3] : c[2];
    const wire = noise(Math.floor(s / 6)) > 0.45 && s % 6 === 2;
    return d < 1 || d === 2 ? (wire && d === 2 ? c[1] : c[0]) : wire && d < 6 ? (d === 5 ? c[2] : c[1]) : null;
  } },
  glitch: { reach: 4, cell: (s, d, _l, t, c) => {
    const n = noise(Math.floor(s / 5) + Math.floor(t * 9) * 17);
    return d < 1 ? '#0b0b0e' : n > 0.7 && d < 2 + n * 5 ? c[Math.floor(n * 37) % 3] : d < 2 ? c[Math.floor(s / 9) % 2] : null;
  } },
  flow: { cell: (s, d, _l, t, c) => (d === 0 ? '#0b0b0e' : c[Math.floor(s / 7 + t * 5) % c.length]) },
  fire: { reach: 5, cell: (s, d, _l, t, c) => {
    const tall = 3 + 2.4 * Math.sin(s * 0.55 + t * 6) + 1.6 * Math.sin(s * 1.7 - t * 9) + noise(s + Math.floor(t * 12)) * 1.6;
    return d < Math.max(1, tall) ? c[Math.min(4, Math.floor((d / Math.max(1, tall)) * 4))] : null;
  } },
  bolt: { reach: 3, cell: (s, d, _l, t, c) => {
    const at = Math.round(2 + Math.sin(s * 0.9 + Math.floor(t * 11) * 2.3) * 1.3 + Math.sin(s * 0.37 + Math.floor(t * 11)) * 1.2);
    return d === at ? (noise(s + Math.floor(t * 11)) > 0.6 ? c[2] : c[1]) : d === at + 1 && noise(s * 3 + Math.floor(t * 11)) > 0.8 ? c[3] : d < 2 ? c[0] : null;
  } },
  shine: { cell: (s, d, len, t, c) => (Math.abs(((t * 34 + d * 2) % (len * 1.4)) - s) < 5 ? c[2] : d === 1 ? c[1] : c[0]) },
  ornate: { cell: (s, d, _l, t, c) => (d === 0 ? c[0] : noise(s * 5 + Math.floor(t * 2)) > 0.985 ? '#ffffff' : d === 1 ? c[2] : d === 2 ? (s % 6 < 3 ? c[3] : c[1]) : c[1]) },
};
const FRAMES: Record<string, Card> = Object.fromEntries(Object.entries(CELLS).map(([name, f]) => [name, (g, x, y, w, h, u, t, i) => rim(g, x, y, w, h, u, t, i.colors!, w / u < 30 ? Math.min(2, f.reach ?? 0) : (f.reach ?? 0), f.cell)]));
const corners = (x: number, y: number, w: number, h: number) => [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]] as const;
const plainOrnate = FRAMES.ornate;
FRAMES.ornate = (g, x, y, w, h, u, t, i) => {
  plainOrnate(g, x, y, w, h, u, t, i);
  if (w / u < 30) return;
  // Curls in the corners.
  for (const [cx, cy, sx, sy] of corners(x, y, w, h))
    for (let n = 0; n < 9; n++) for (let m = 0; m < 9 - n; m++) if (n + m > 5 || (n + m) % 3 === 0) box(g, cx + sx * (4 + n) * u - (sx < 0 ? u : 0), cy + sy * (4 + m) * u - (sy < 0 ? u : 0), u, u, i.colors![(n + m) % 3 ? 2 : 3]);
};
FRAMES.flowers = (g, x, y, w, h, u, t, i) => {
  const c = i.colors!;
  rim(g, x, y, w, h, u, t, c, 1, (s, d) => (d === Math.round(1 + Math.sin(s * 0.5)) ? c[0] : d === Math.round(1 + Math.sin(s * 0.5)) + 1 && s % 5 === 0 ? '#5ab84a' : null));
  if (w / u < 30) return;
  for (const [n, [cx, cy, sx, sy]] of corners(x, y, w, h).entries())
    for (const [a, b] of [[4, 4], [13, 3], [3, 13]]) {
      const s = shape(i.shape!, c[1 + ((n + a) % 3)]);
      g.drawImage(s, cx + sx * a * u - (s.width * u) / 2, cy + sy * b * u - (s.height * u) / 2 + Math.round(Math.sin(t * 2 + a + n)) * u, s.width * u, s.height * u);
    }
};
/** Draws a frame on the edge of w x h at (x, y). */
/** Smooth neon: a tube with a white core, that buzzes now and then. */
FRAMES.neon = (g, x, y, w, h, u, t, i) => {
  const on = noise(Math.floor(t * 14)) > 0.95 ? 0.35 : 1;
  const small = w / u < 30;
  const at = small ? u * 1.2 : u * 3;
  box(g, x, y, w, u, INK), box(g, x, y + h - u, w, u, INK), box(g, x, y, u, h, INK), box(g, x + w - u, y, u, h, INK);
  edgeGlow(g, x, y, w, h, small ? u * 5 : u * 11, i.colors![0], 0.75 * on);
  g.save();
  g.globalAlpha = 0.3 + 0.7 * on;
  g.lineJoin = 'round';
  for (const [c, wide] of [[INK, 2.6], [i.colors![0], 1.9], [i.colors![1], 1.1], ['#ffffff', 0.5]] as const) {
    g.strokeStyle = c;
    g.lineWidth = u * wide * (small ? 0.7 : 1);
    g.strokeRect(x + at, y + at, w - at * 2, h - at * 2);
  }
  g.restore();
};
/** Foil on the edge only. */
FRAMES.holo = (g, x, y, w, h, u, t, i) => {
  const deep = thick(w, u) * u;
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.rect(x + deep, y + deep, w - deep * 2, h - deep * 2);
  g.clip('evenodd');
  box(g, x, y, w, h, i.colors![0]);
  foil(g, x, y, w, h, t * 1.6, 1);
  sheen(g, x, y, w, h, t, '#ffffff', 0.9, 2.6);
  g.restore();
  for (const [a, b, c, d] of [[x, y, w, u / 2], [x, y + h - u / 2, w, u / 2], [x, y, u / 2, h], [x + w - u / 2, y, u / 2, h]]) box(g, a, b, c, d, INK);
};
/** The light a frame throws into the picture, or a shine that runs over it. */
const FRAME_LIGHT: Record<string, Card> = {
  chase: (g, x, y, w, h, u, _t, i) => edgeGlow(g, x, y, w, h, u * 9, i.colors![1], 0.4),
  circuit: (g, x, y, w, h, u, t, i) => edgeGlow(g, x, y, w, h, u * 9, i.colors![2], 0.28 + 0.08 * Math.sin(t * 4)),
  flow: (g, x, y, w, h, u, t, i) => edgeGlow(g, x, y, w, h, u * 11, i.colors![Math.floor(t * 2) % i.colors!.length], 0.4),
  fire: (g, x, y, w, h, u, t, i) => edgeGlow(g, x, y, w, h, u * 13, i.colors![2], 0.45 + 0.08 * Math.sin(t * 11)),
  bolt: (g, x, y, w, h, u, t, i) => edgeGlow(g, x, y, w, h, u * 12, i.colors![3], noise(Math.floor(t * 11)) > 0.5 ? 0.6 : 0.3),
  ice: (g, x, y, w, h, u, _t, i) => edgeGlow(g, x, y, w, h, u * 12, i.colors![1], 0.35),
  shine: (g, x, y, w, h, _u, t, i) => sheen(g, x, y, w, h, t, i.colors![2], 0.5, 3),
  ornate: (g, x, y, w, h, u, t, i) => {
    edgeGlow(g, x, y, w, h, u * 8, i.colors![2], 0.3);
    sheen(g, x, y, w, h, t, i.colors![3], 0.5, 3.4);
  },
};
export const frameFx = (i: Item | undefined): Card | undefined => {
  const [draw, over] = [FRAMES[i?.fx ?? ''], FRAME_LIGHT[i?.fx ?? '']];
  if (!draw || !over) return draw;
  // The light goes under the frame itself, so its pixels stay crisp.
  return (g, x, y, w, h, u, t, item) => {
    if (item.fx === 'shine' || item.fx === 'ornate') draw(g, x, y, w, h, u, t, item), over(g, x, y, w, h, u, t, item);
    else over(g, x, y, w, h, u, t, item), draw(g, x, y, w, h, u, t, item);
  };
};
