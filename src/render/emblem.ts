/**
 * Rank emblems, drawn in code: a shield in the rank's colour with a sword on it. Every rank adds something
 * (spikes, wings, a crown), and the marks underneath are the division.
 */
import { RANKS, tierOf } from '../config/ranks.ts';

export const EMBLEM = 64; // art pixels, both ways
const C = EMBLEM / 2;
const INK = '#0b0b0e';
type Point = [number, number];

/** A colour lighter (k > 0) or darker (k < 0). */
export function shade(hex: string, k: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)));
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** Fill a shape pixel by pixel (canvas would blur its edges). */
function poly(g: CanvasRenderingContext2D, pts: Point[], color: (x: number, y: number) => string): void {
  const ys = pts.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = 0; x < EMBLEM; x++) {
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const [[ax, ay], [bx, by]] = [pts[i], pts[j]];
        if (ay > y + 0.5 !== by > y + 0.5 && x + 0.5 < ((bx - ax) * (y + 0.5 - ay)) / (by - ay) + ax) inside = !inside;
      }
      if (!inside) continue;
      g.fillStyle = color(x, y);
      g.fillRect(x, y, 1, 1);
    }
}

const SHIELD: Point[] = [[-13, -14], [0, -18], [13, -14], [13, 3], [0, 18], [-13, 3]];
const at = (pts: Point[], k: number): Point[] => pts.map(([x, y]) => [C + x * k, C + y * k]);

const made = new Map<string, HTMLCanvasElement>();
/** The part that stands still. */
function still(level: number, division: number): HTMLCanvasElement {
  const key = `${level} ${division}`;
  let c = made.get(key);
  if (c) return c;
  made.set(key, (c = document.createElement('canvas')));
  c.width = c.height = EMBLEM;
  const g = c.getContext('2d')!;
  const { color } = RANKS[level];
  const [light, dark, deep] = [shade(color, 0.55), shade(color, -0.35), shade(color, -0.62)];

  // Wings, from Gold up: more feathers every rank
  for (let i = 0; i < level - 1 + (level > 1 ? 1 : 0); i++) {
    const y = C - 12 + i * 5;
    const len = 15 - i * 2;
    for (const s of [-1, 1]) {
      const feather: Point[] = [[C + s * 10, y + 2], [C + s * (13 + len), y - 6], [C + s * (15 + len), y - 6], [C + s * (12 + len * 0.7), y + 3], [C + s * 10, y + 7]];
      poly(g, feather.map(([x, yy]) => [x + s, yy + 1]), () => INK);
      poly(g, feather, (_x, yy) => (yy < y - 1 ? light : i % 2 ? color : dark));
    }
  }
  // The shield: outline, rim, and a face that's lit from the left
  poly(g, at(SHIELD, 1.14), () => INK);
  poly(g, at(SHIELD, 1), (x, y) => (x + y * 0.4 < C + 8 ? light : dark));
  poly(g, at(SHIELD, 0.8), (x) => (x < C ? color : dark));
  poly(g, at(SHIELD, 0.62), (x) => (x < C ? dark : deep));
  // The sword
  const px = (x: number, y: number, w: number, h: number, col: string) => {
    g.fillStyle = col;
    g.fillRect(C + x, C + y, w, h);
  };
  px(-2, -14, 4, 21, INK);
  px(-1, -13, 1, 19, '#ffffff');
  px(0, -13, 1, 19, '#c8ccd8');
  px(-6, 4, 12, 4, INK);
  px(-5, 5, 10, 2, light);
  px(-2, 8, 4, 6, INK);
  px(-1, 8, 2, 5, color);
  // The crown, for the last two
  if (level >= 4) {
    const crown: Point[] = [[C - 9, 13], [C - 10, 3], [C - 5, 8], [C, 1], [C + 5, 8], [C + 10, 3], [C + 9, 13]];
    poly(g, crown.map(([x, y]) => [x + (x < C ? -1 : x > C ? 1 : 0), y + (y > 10 ? 1 : -1)]), () => INK);
    poly(g, crown, (x, y) => (y > 10 ? '#b87814' : x < C ? '#fff6b0' : '#ffc82a'));
  }
  // Division marks: three for III, one for I
  for (let i = 0; i < division; i++) {
    const x = (i - (division - 1) / 2) * 9;
    const mark: Point[] = [[C + x, 53], [C + x + 4, 57], [C + x, 61], [C + x - 4, 57]];
    poly(g, mark.map(([a, b]) => [a + Math.sign(a - C - x), b + Math.sign(b - 57)]), () => INK);
    poly(g, mark, (_x, y) => (y < 57 ? light : color));
  }
  return c;
}

/** Draw the emblem for this many Duel Points onto a canvas (EMBLEM x EMBLEM). `t` = seconds, for the moving bits. */
export function drawEmblem(canvas: HTMLCanvasElement, dp: number, t = 0): void {
  if (canvas.width !== EMBLEM) canvas.width = canvas.height = EMBLEM;
  const g = canvas.getContext('2d')!;
  const { rank, division } = tierOf(dp);
  const level = RANKS.indexOf(rank);
  g.clearRect(0, 0, EMBLEM, EMBLEM);
  // Rays that turn slowly, from Platinum up
  if (level >= 3) {
    const n = 4 + level * 2;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.25;
      const r = i % 2 ? 31 : 27;
      poly(g, [[C + Math.cos(a - 0.09) * 12, C + Math.sin(a - 0.09) * 12], [C + Math.cos(a) * r, C + Math.sin(a) * r], [C + Math.cos(a + 0.09) * 12, C + Math.sin(a + 0.09) * 12]], () => shade(rank.color, i % 2 ? 0.2 : -0.4));
    }
  }
  g.drawImage(still(level, division), 0, 0);
  // A stripe of light every few seconds
  const s = (t % 5) * 60 - 20;
  if (t && s < EMBLEM + 30) {
    g.save();
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,255,255,0.6)';
    for (let y = 0; y < EMBLEM; y++) g.fillRect(Math.round(s) - (y >> 1), y, 5, 1);
    g.restore();
  }
  // Sparks rising off the top ranks
  if (t && level >= 4)
    for (let i = 0; i < level * 2; i++) {
      const k = (t * 0.45 + i * 0.37) % 1;
      const x = C + Math.sin(i * 7.3) * 26 + Math.sin(t * 2 + i) * 2;
      g.fillStyle = k > 0.6 ? rank.color : '#ffffff';
      g.fillRect(Math.round(x), Math.round(52 - k * 50), k > 0.75 ? 1 : 2, k > 0.75 ? 1 : 2);
    }
}
