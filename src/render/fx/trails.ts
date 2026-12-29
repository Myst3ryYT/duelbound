/** Dash trails: called for every few units of a dash. The catalogue is config/cosmetics.ts; `fx` there is a name here. */
import type { Item } from '../../config/cosmetics.ts';
import { light } from '../glow.ts';
import { type Particles, pick, rand } from '../particles.ts';
import { pixelDisc, snap, text } from '../pixels.ts';
import { DUST, FEET, P, bolt, dot, stamp } from './shared.ts';

/** (dx, dy) = the direction of the dash; n counts the steps. */
type Trail = (p: Particles, x: number, y: number, dx: number, dy: number, n: number, i: Item) => void;
const TRAILS: Record<string, Trail> = {
  ghosts: (p, x, y, _dx, _dy, n, i) => {
    if (n % 2 === 0) p.add({ x: x + rand(-18, 18), y: y + rand(-26, 26), life: rand(0.25, 0.5), size: 2, colors: i.colors! });
  },
  tyres: (p, x, y, dx, dy, n, i) => {
    for (const s of [-12, 12]) p.add({ x: x - dy * s, y: y + FEET + dx * s, life: 1.6, size: 3, colors: [i.colors![n % 2]], under: true });
    if (n % 3 === 0) p.puffs(x, y + FEET, 1, DUST, 40, 0.6);
  },
  shapes: (p, x, y, _dx, _dy, n, i) => {
    if (n % 2) return;
    p.add({ x: x + rand(-14, 14), y: y + rand(-10, 30), z: rand(20, 50), vx: rand(-60, 60), vy: rand(-30, 30), vz: rand(10, 60), gravity: 90, sway: 9, life: rand(0.8, 1.5), shape: i.shape, colors: [pick(i.colors!)] });
  },
  bubbles: (p, x, y, _dx, _dy, n, i) => {
    if (n % 2) return;
    p.add({ x: x + rand(-18, 18), y: y + rand(-20, 30), vz: rand(30, 90), drag: 0.5, sway: 8, life: rand(0.7, 1.4), shape: i.shape, colors: [pick(i.colors!)] });
  },
  coins: (p, x, y, _dx, _dy, n, i) => {
    if (n % 2 === 0) p.toss(x, y + 10, 1, i.shape!, i.colors!, 90, 0.9);
    p.add({ x: x + rand(-16, 16), y: y + rand(-26, 26), life: rand(0.2, 0.6), size: 1, colors: i.colors! });
  },
  fire: (p, x, y, _dx, _dy, _n, i) => {
    for (let k = 0; k < 3; k++) p.add({ x: x + rand(-14, 14), y: y + rand(0, FEET), vz: rand(60, 190), vx: rand(-20, 20), life: rand(0.3, 0.75), size: rand(2, 5), colors: i.colors! });
    p.add({ x: x + rand(-10, 10), y: y + FEET, life: 1.1, size: 3, colors: [i.colors![3], i.colors![4]], under: true });
    if (_n % 2 === 0) p.add({ x, y: y + 8, life: 0.5, size: 1, light: 62, colors: [i.colors![2]], under: true });
  },
  glitch: (p, x, y, _dx, _dy, n, i) => {
    for (let k = 0; k < 2; k++) {
      const wide = Math.random() < 0.4;
      for (let w = 0; w < (wide ? 6 : 1); w++) p.add({ x: x + rand(-4, 4) + w * P * 3 - 18, y: y + ((n * 17 + k * 31) % 72) - 36, life: rand(0.12, 0.55), size: 3, colors: [i.colors![(n + k) % 3]] });
    }
  },
  ink: (p, x, y, dx, dy, n, i) => {
    for (const s of [-9, 0, 9]) p.add({ x: x - dy * s + rand(-4, 4), y: y + FEET - 6 + dx * s, life: rand(1.6, 2.4), size: 4, colors: [i.colors![0], i.colors![1]], under: true });
    if (n % 2 === 0) p.add({ x: x + rand(-20, 20), y: y + 10, z: 30, vx: rand(-70, 70), vy: rand(-50, 50), vz: rand(30, 140), gravity: 520, life: rand(0.6, 1), size: pick([1, 2, 3]), colors: [pick(i.colors!)] });
  },
  flock: (p, x, y, dx, dy, n, i) => {
    if (n % 3) return;
    p.add({ x: x + rand(-16, 16), y: y + rand(-20, 10), vx: -dx * rand(20, 120) + rand(-90, 90), vy: -dy * rand(20, 120) + rand(-60, 60), vz: rand(40, 130), drag: 0.6, sway: 14, life: rand(0.8, 1.6), shape: i.shape, colors: [pick(i.colors!)] });
  },
  digits: (p, x, y, _dx, _dy, n, i) => {
    if (n % 2) return;
    const left = snap(x) - 3;
    const top = y - rand(30, 70);
    const code = Array.from({ length: 6 }, () => pick(['0', '1', '7', 'Z', '/', '=']));
    p.act(rand(0.7, 1.2), (g, age, k) => {
      const head = Math.floor(age * 16);
      code.forEach((ch, r) => {
        if (r > head || head - r > 6 || k > 0.96) return;
        text(g, ch, left, snap(top + r * 21), 24, i.colors![Math.min(3, head - r)]);
      });
    });
  },
  vines: (p, x, y, dx, dy, n, i) => {
    const wave = Math.sin(n * 0.7) * 14;
    p.add({ x: x - dy * wave, y: y + FEET - 4 + dx * wave, life: 1.9, size: 2, colors: [i.colors![0]], under: true });
    p.add({ x: x - dy * -wave, y: y + FEET - 4 + dx * -wave, life: 1.8, size: 1, colors: ['#4aa83a'], under: true });
    if (n % 3 === 0) {
      const [fx, fy, c] = [x + rand(-22, 22), y + FEET + rand(-14, 10), pick(i.colors!.slice(1))];
      const wait = rand(0.1, 0.35);
      p.act(rand(1.4, 2), (g, age, k) => {
        if (age < wait || k > 0.96) return;
        dot(g, fx, fy, i.colors![0], 1, 3);
        age < wait + 0.08 ? dot(g, fx - P, fy - P * 2, c, 2) : stamp(g, fx + 1, fy - P * 2, i.shape!, c);
      }, true);
    }
  },
  lightning: (p, x, y, dx, dy, n, i) => {
    if (n % 3) return;
    const [x0, y0] = [x - dx * 48, y - dy * 48];
    p.act(0.34, (g, age) => {
      if (Math.floor(age * 30) % 3 === 2) return;
      bolt(g, x0, y0 + rand(-8, 8), x, y + rand(-8, 8), i.colors!, 20, age < 0.12 ? 3 : 2);
    });
    p.spray(x, y + 10, 4, i.colors!, 340, 0.3);
    p.add({ x, y, life: 0.4, size: 1, light: 100, colors: [i.colors![2]], under: true });
    p.add({ x, y: y + FEET, life: 1.4, size: 2, colors: ['#2c2c34'], under: true });
  },
  rainbow: (p, x, y, dx, dy, _n, i) => {
    i.colors!.forEach((c, k) => {
      const off = (k - 2.5) * P * 3;
      p.add({ x: x - dy * off, y: y + dx * off + (Math.abs(dx) < 0.3 ? 0 : 6), life: 0.75, size: 3, drag: 0, colors: [c], under: true });
    });
    if (Math.random() < 0.4) p.add({ x: x + rand(-26, 26), y: y + rand(-26, 26), life: 0.6, shape: 'spark', colors: ['#ffffff'] });
  },
  void: (p, x, y, _dx, _dy, n, i) => {
    if (n % 3 === 0) p.add({ x, y: y + FEET - 8, life: 1, size: 1, light: 70, colors: [i.colors![1]], under: true });
    if (n % 3 === 0)
      p.act(1, (g, _age, k) => {
        const r = 30 * Math.sin(Math.PI * Math.min(1, k * 1.05)) ** 0.6;
        if (!(r > 3)) return;
        pixelDisc(g, x, y + FEET - 8, r + P * 2, (r + P * 2) * 0.55, i.colors![1]);
        pixelDisc(g, x, y + FEET - 8, r, r * 0.55, i.colors![3]);
      }, true);
    p.add({ x: x + rand(-40, 40), y: y + rand(-40, 40), to: { x, y: y + FEET - 8, pull: 900 }, life: 0.7, size: 2, colors: i.colors! });
  },
  comet: (p, x, y, dx, dy, _n, i) => {
    for (let k = 0; k < 4; k++) {
      const off = rand(-1, 1) ** 3 * 22;
      p.add({ x: x - dy * off, y: y + dx * off + 4, vx: -dx * 60, vy: -dy * 60, life: rand(0.25, 0.9) * (1 - Math.abs(off) / 40), size: 5 - Math.abs(off) / 7, colors: i.colors! });
    }
    if (_n % 2 === 0) p.add({ x, y, life: 0.45, size: 1, light: 70, colors: [i.colors![2]], under: true });
    if (Math.random() < 0.5) p.spray(x, y, 1, i.colors!.slice(0, 3), 420, 0.4, Math.atan2(-dy, -dx), 1.4);
  },
  // One smooth ribbon of light, white in the middle.
  ribbon: (p, x, y, dx, dy, n, i) => {
    const [x0, y0] = [x - dx * 11, y - dy * 11];
    const color = i.colors![Math.floor(n / 4) % i.colors!.length];
    p.act(0.7, (g, _a, k) => {
      if (n % 2 === 0) light(g, x, y, 46 * (1 - k * 0.5), color, 0.5 * (1 - k));
      g.lineCap = 'round';
      for (const [c, wide] of [[color, 26], ['#ffffff', 11]] as const) {
        g.strokeStyle = c;
        g.lineWidth = Math.max(0.1, wide * (1 - k) ** 1.5);
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x, y);
        g.stroke();
      }
    }, true);
  },
};
export const trailFx = (i: Item | undefined): Trail | undefined => TRAILS[i?.fx ?? ''];
