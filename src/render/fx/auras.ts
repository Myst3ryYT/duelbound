/** Auras: drawn around a fighter all the time, once behind them and once in front. And the light their paint gives off. */
import type { Item } from '../../config/cosmetics.ts';
import { beams, flare, light } from '../glow.ts';
import { type Ctx, type Particles, pick, rand } from '../particles.ts';
import { pixelDisc, snap } from '../pixels.ts';
import { shape } from '../shapes.ts';
import { FEET, INK, P, TAU, bolt, dot, stamp } from './shared.ts';

/** `front` = this call is over the fighter (it's called once behind them too). p is for things that fly off. */
type Aura = (g: Ctx, p: Particles, x: number, y: number, t: number, dt: number, front: boolean, i: Item) => void;
export const often = (perSecond: number, dt: number) => Math.random() < perSecond * dt;
/** Something going round the fighter: only draws the half that's behind or in front. */
const around = (front: boolean, t: number, n: number, speed: number, rx: number, ry: number, draw: (x: number, y: number, k: number) => void) => {
  for (let k = 0; k < n; k++) {
    const a = t * speed + (k * TAU) / n;
    if (Math.sin(a) > 0 === front) draw(Math.cos(a) * rx, Math.sin(a) * ry, k);
  }
};
const AURAS: Record<string, Aura> = {
  flies: (g, _p, x, y, t, _dt, front, i) => around(front, t, 4, 3.1, 30, 12, (ox, oy, k) => dot(g, x + ox + Math.sin(t * 9 + k * 2) * 8, y - 26 + oy + Math.cos(t * 7 + k) * 8, i.colors![k % 2])),
  fireflies: (g, _p, x, y, t, _dt, front, i) =>
    around(front, t, 6, 0.9, 40, 20, (ox, oy, k) => {
      const on = Math.sin(t * 3 + k * 2.2);
      if (on > -0.3) dot(g, x + ox + Math.sin(t * 2 + k) * 10, y + oy + Math.cos(t * 1.7 + k * 3) * 22, i.colors![on > 0.5 ? 0 : 1], on > 0.75 ? 2 : 1);
    }),
  rise: (_g, p, x, y, _t, dt, front, i) => {
    if (front && often(16, dt)) p.add({ x: x + rand(-26, 26), y: y + FEET + rand(-6, 4), vz: rand(30, 80), sway: 5, life: rand(0.6, 1.3), size: pick([1, 1, 2]), colors: i.colors! });
  },
  riseShape: (_g, p, x, y, _t, dt, front, i) => {
    if (front && often(2.4, dt)) p.add({ x: x + rand(-28, 28), y: y + rand(-10, 20), vz: rand(30, 60), drag: 0.4, sway: 7, life: rand(1, 1.6), shape: i.shape, colors: [pick(i.colors!)] });
  },
  snowfall: (_g, p, x, y, _t, dt, front, i) => {
    if (!front) return;
    if (often(12, dt)) p.add({ x: x + rand(-44, 44), y: y + FEET + rand(-10, 10), z: 110, vz: -60, sway: 8, drag: 0, life: 1.7, size: pick([1, 1, 2]), colors: i.colors!.slice(0, 2) });
    if (often(1.2, dt)) p.add({ x: x + rand(-40, 40), y: y + FEET, z: 110, vz: -55, sway: 10, drag: 0, life: 1.8, shape: i.shape, colors: [i.colors![0]] });
  },
  orbit: (g, _p, x, y, t, _dt, front, i) => around(front, t, 3, 2.4, 40, 14, (ox, oy, k) => stamp(g, x + ox, y - 4 + oy + Math.sin(t * 3 + k * 2) * 5, i.shape!, i.colors![k % i.colors!.length])),
  halo: (g, p, x, y, t, dt, front, i) => {
    const cy = y - 54 + Math.sin(t * 2.4) * 3;
    for (let k = 0; k < 22; k++) {
      const a = (k / 22) * TAU;
      if (Math.sin(a) > 0 === front) dot(g, x + Math.cos(a) * 21 - P / 2, cy + Math.sin(a) * 7, i.colors![(k + Math.floor(t * 9)) % 11 === 0 ? 0 : 1], 1, 1);
    }
    if (front && often(3, dt)) p.add({ x: x + rand(-22, 22), y: cy, life: 0.5, shape: 'spark', colors: [i.colors![0]] });
  },
  storm: (g, p, x, y, t, dt, front, i) => {
    if (!front) return;
    const cy = y - 68;
    for (const [ox, oy, rx] of [[-14, 3, 14], [13, 4, 15], [0, -3, 16]]) pixelDisc(g, x + ox + Math.sin(t * 1.3) * 3, cy + oy, rx, 8, i.colors![0]);
    pixelDisc(g, x - 3 + Math.sin(t * 1.3) * 3, cy - 5, 10, 4, i.colors![1]);
    if (often(26, dt)) p.add({ x: x + rand(-24, 24), y: y + FEET, z: 92, vz: -300, drag: 0, life: 0.31, size: 1, colors: [i.colors![2]] });
    if (t % 3.1 < 0.14) bolt(g, x + 8, cy + 8, x + 26, y + 20, ['#ffffff', i.colors![3]], 9, 2);
  },
  static: (g, _p, x, y, t, _dt, front, i) => {
    if (!front || t % 1.7 > 0.5) return;
    for (let k = 0; k < 4; k++) {
      const r = Math.abs(Math.sin(Math.floor(t * 18) * 12.9 + k * 78.2)) * 43758;
      dot(g, x - 36 + (r % 1) * 46, y - 40 + ((r * 7) % 1) * 78, i.colors![k % 3], 3 + Math.floor((r * 13) % 7), 1);
    }
  },
  runes: (g, p, x, y, t, dt, front, i) => {
    if (front) {
      if (often(7, dt)) p.add({ x: x + rand(-34, 34), y: y + FEET, vz: rand(40, 80), life: rand(0.5, 1), size: 1, colors: i.colors! });
      return;
    }
    const cy = y + FEET - 2;
    for (const [r, n, dir] of [[52, 44, 1], [38, 30, -1]]) for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + t * 0.5 * dir;
      if (k % 6 !== 5) dot(g, x + Math.cos(a) * r - 1, cy + Math.sin(a) * r * 0.5, i.colors![(k + Math.floor(t * 8)) % 15 === 0 ? 2 : 0]);
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + t * 0.5;
      const [rx, ry] = [x + Math.cos(a) * 45, cy + Math.sin(a) * 22.5];
      dot(g, rx - P, ry - P, i.colors![1], 1, 3);
      dot(g, rx, ry - (k % 3) * P + P, i.colors![1], 2, 1);
    }
  },
  planets: (g, _p, x, y, t, _dt, front, i) => {
    if (!front) for (let k = 0; k < 40; k++) if (k % 2) dot(g, x + Math.cos((k / 40) * TAU) * 46, y + Math.sin((k / 40) * TAU) * 17, 'rgba(255,255,255,0.35)');
    around(front, t, 4, 1.5, 46, 17, (ox, oy, k) => stamp(g, x + ox * (1 - (k % 2) * 0.25), y + oy, 'planet', i.colors![k]));
  },
  inferno: (_g, p, x, y, _t, dt, front, i) => {
    if (!front) for (let n = 0; n < 3; n++) if (often(26, dt)) p.add({ x: x + rand(-24, 24), y: y + FEET - 2, z: rand(0, 40), vz: rand(60, 150), sway: 4, life: rand(0.3, 0.75), size: rand(2, 4.5), colors: i.colors!, under: true });
    if (front && often(9, dt)) p.add({ x: x + rand(-22, 22), y: y + FEET, z: rand(20, 70), vz: rand(50, 120), sway: 6, life: rand(0.4, 0.8), size: 1, colors: i.colors! });
  },
  charge: (g, _p, x, y, t, _dt, front, i) => {
    if (!front || Math.floor(t * 12) % 5 > 1) return;
    const a = Math.floor(t * 12) * 2.4;
    bolt(g, x + Math.cos(a) * 24, y + Math.sin(a) * 34, x + Math.cos(a + 0.9) * 32, y + Math.sin(a + 0.9) * 42, i.colors!, 9, 1);
  },
  // Lit from behind, like a movie poster.
  star: (g, p, x, y, t, dt, front, i) => {
    if (!front) {
      beams(g, x, y - 6, 104 + 8 * Math.sin(t * 1.7), 9, t * 0.35, i.colors!, 0.55);
      light(g, x, y - 6, 62, i.colors![0], 0.7);
      return;
    }
    const a = t * 0.8;
    flare(g, x + Math.cos(a) * 30, y - 22 + Math.sin(a) * 10, 22 + 5 * Math.sin(t * 5), i.colors![0], 0.75);
    if (often(3, dt)) p.add({ x: x + rand(-40, 40), y: y + rand(-30, 30), vz: 25, life: 0.8, shape: 'spark', light: 20, colors: ['#ffffff'] });
  },
  crown: (g, p, x, y, t, dt, front, i) => {
    if (!front) return;
    const cy = y - 58 + Math.sin(t * 2) * 3;
    const s = shape('crown', i.colors![1]);
    g.drawImage(shape('crown', INK), snap(x - 11) - P, snap(cy) - P, s.width * P + P * 2, s.height * P + P * 2);
    g.drawImage(s, snap(x - 11), snap(cy), s.width * P, s.height * P);
    if (often(4, dt)) p.add({ x: x + rand(-16, 16), y: cy, vz: rand(-20, 20), life: 0.5, shape: 'spark', colors: i.colors!.slice(0, 2) });
  },
};
/** The soft light that belongs to an aura, on the floor behind them. */
const AURA_LIGHT: Record<string, (g: Ctx, x: number, y: number, t: number, c: string[]) => void> = {
  fireflies: (g, x, y, t, c) => light(g, x, y, 62, c[1], 0.22 + 0.1 * Math.sin(t * 3)),
  rise: (g, x, y, t, c) => light(g, x, y + FEET, 58, c[2], 0.35 + 0.08 * Math.sin(t * 9), 26),
  halo: (g, x, y, _t, c) => light(g, x, y - 50, 48, c[0], 0.65, 34),
  storm: (g, x, y, t, c) => t % 3.1 < 0.14 && light(g, x + 10, y - 30, 100, c[2], 0.8),
  runes: (g, x, y, t, c) => light(g, x, y + FEET, 84, c[0], 0.5 + 0.12 * Math.sin(t * 2.5), 44),
  planets: (g, x, y, _t, c) => light(g, x, y, 66, c[3], 0.35),
  inferno: (g, x, y, t, c) => light(g, x, y + 6, 84, c[2], 0.5 + 0.1 * Math.sin(t * 13) + 0.06 * Math.sin(t * 31)),
  charge: (g, x, y, t, c) => light(g, x, y, 66, c[2], Math.floor(t * 12) % 5 > 1 ? 0.2 : 0.5),
  crown: (g, x, y, t, c) => light(g, x, y - 46, 46, c[1], 0.5 + 0.12 * Math.sin(t * 2), 34),
};
export const auraFx = (i: Item | undefined): Aura | undefined => {
  const [draw, glow] = [AURAS[i?.fx ?? ''], AURA_LIGHT[i?.fx ?? '']];
  if (!draw || !glow) return draw;
  return (g, p, x, y, t, dt, front, item) => {
    if (!front) glow(g, x, y, t, item.colors!);
    draw(g, p, x, y, t, dt, front, item);
  };
};

/** Some paint glows. Drawn behind the fighter, `k` = how big they are (1 = in the arena). */
const PAINT_LIGHT: Record<string, (t: number) => [color: string, alpha: number]> = {
  'paint.neon': (t) => ['#ff3da8', 0.45 + 0.15 * Math.sin(t * 12)],
  'paint.police': (t) => [Math.floor(t * 4) % 2 ? '#ff2a3a' : '#2a6aff', 0.55],
  'paint.gold': (t) => ['#ffc82a', 0.32 + 0.06 * Math.sin(t * 2)],
  'paint.lava': (t) => ['#ff6a1a', 0.45 + 0.1 * Math.sin(t * 3)],
  'paint.ocean': (t) => ['#1a90d0', 0.4 + 0.08 * Math.sin(t * 2)],
  'paint.rainbow': (t) => [['#ff2a4a', '#ff8a00', '#ffd800', '#3cd84a', '#43b4ff', '#a34dff'][Math.floor(t * 3) % 6], 0.42],
  'paint.galaxy': (t) => ['#7a4dff', 0.42 + 0.1 * Math.sin(t * 1.5)],
  'paint.duelist': (t) => [Math.sin(t * 2) > 0 ? '#ffc82a' : '#ff5fb0', 0.45],
};
export function paintGlow(g: Ctx, paint: string | undefined, x: number, y: number, t: number, k = 1): void {
  const glow = PAINT_LIGHT[paint ?? '']?.(t);
  if (glow) light(g, x, y, 62 * k, glow[0], glow[1], 70 * k);
}
