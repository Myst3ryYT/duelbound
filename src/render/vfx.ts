/**
 * What every cosmetic does (the catalogue is config/cosmetics.ts; `fx` there is a name here).
 *   TRAILS     called for every few units of a dash
 *   AURAS      drawn around a fighter all the time, once behind them and once in front
 *   ENTRANCES  the start of a round: the fighter appears after the number of seconds it returns
 *   KOS        the loser's end
 *   WINS       the winner's party, and how their body moves
 *   CARDS      the background of the portrait
 * (x, y) is always the middle of the fighter; their feet are FEET lower.
 */
import type { Item } from '../config/cosmetics.ts';
import { ART_PIXEL } from '../config/assets.ts';
import { COMFORT } from '../platform/comfort.ts';
import { beams, edgeGlow, flare, foil, light, liquid, sheen } from './glow.ts';
import { pick, rand, type Ctx, type Particles } from './particles.ts';
import { pixelDisc, pixelRing, snap, text, title } from './pixels.ts';
import { shape, petFlies, petPic } from './shapes.ts';

const P = ART_PIXEL;
const TAU = Math.PI * 2;
const FEET = 34;
const INK = '#0b0b0e';
const DUST = ['#d6d7d4', '#c4c6c3', '#98999a'];

/** One art-sized block (or a few). */
const dot = (g: Ctx, x: number, y: number, color: string, w = 1, h = w) => {
  g.fillStyle = color;
  g.fillRect(snap(x), snap(y), w * P, h * P);
};
const stamp = (g: Ctx, x: number, y: number, name: string, color: string, frame = 0, big = 1) => {
  const s = shape(name, color, frame);
  g.drawImage(s, snap(x - (s.width * P * big) / 2), snap(y - (s.height * P * big) / 2), s.width * P * big, s.height * P * big);
};
/** Straight up from the floor: a see-through column of light. */
const column = (g: Ctx, x: number, y: number, half: number, color: string, alpha: number) => {
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.fillRect(snap(x - half), 0, snap(half) * 2, Math.max(0, snap(y)));
  g.globalAlpha = 1;
};

/** A jagged bolt between two points. */
function bolt(g: Ctx, x0: number, y0: number, x1: number, y1: number, colors: readonly string[], jag = 22, thick = 3): void {
  const n = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
  const pts = Array.from({ length: n + 1 }, (_, i) => ({ x: x0 + ((x1 - x0) * i) / n + (i % n ? rand(-jag, jag) : 0), y: y0 + ((y1 - y0) * i) / n + (i % n ? rand(-jag / 2, jag / 2) : 0) }));
  for (const [color, w] of [[colors[1] ?? '#ffffff', thick], [colors[0], Math.max(1, thick - 2)]] as const)
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = [pts[i - 1], pts[i]];
      const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / P);
      for (let s = 0; s < steps; s++) dot(g, a.x + ((b.x - a.x) * s) / steps - (w * P) / 2, a.y + ((b.y - a.y) * s) / steps - (w * P) / 2, color, w);
    }
}

// ------------------------------------------------------------------ trails ----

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

// ------------------------------------------------------------------- auras ----

/** `front` = this call is over the fighter (it's called once behind them too). p is for things that fly off. */
type Aura = (g: Ctx, p: Particles, x: number, y: number, t: number, dt: number, front: boolean, i: Item) => void;
const often = (perSecond: number, dt: number) => Math.random() < perSecond * dt;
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

// --------------------------------------------------------------- entrances ----

/** Returns how many seconds until the fighter can be seen. */
type Entrance = (p: Particles, x: number, y: number, i: Item) => number;
const landing = (p: Particles, x: number, y: number, colors: readonly string[], n = 20) => {
  p.puffs(x, y + FEET, n, DUST, 260, 0.6);
  p.spray(x, y + FEET, n, colors, 520, 0.45);
};
const later = (p: Particles, seconds: number, go: () => void) => {
  let done = false;
  p.act(seconds + 0.2, (_g, age) => void (!done && age >= seconds && ((done = true), go())));
};
const ring = (p: Particles, x: number, y: number, r: number, life: number, color: string, thick = 2) => p.act(life, (g, _a, k) => pixelRing(g, x, y, r * (1 - (1 - k) ** 3), color, k < 0.5 ? thick : 1), true);

/** A flash of soft light that dies down. */
const burstOfLight = (p: Particles, x: number, y: number, r: number, life: number, color: string) => p.act(life, (g, _a, k) => light(g, x, y, r * (0.6 + k * 0.4), color, 0.9 * (1 - k) ** 1.5));

const ENTRANCES: Record<string, Entrance> = {
  // A hologram: a cone of light, and you're printed line by line.
  hologram: (p, x, y, i) => {
    p.act(1.4, (g, age, k) => {
      const on = Math.min(1, k * 6) * Math.min(1, (1 - k) * 4) * (Math.floor(age * 30) % 7 ? 1 : 0.5);
      const cone = g.createLinearGradient(0, y + FEET, 0, y - 90);
      cone.addColorStop(0, `${i.colors![0]}cc`);
      cone.addColorStop(1, `${i.colors![0]}00`);
      g.globalAlpha = on * 0.8;
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(x - 16, y + FEET);
      g.lineTo(x - 62, y - 90);
      g.lineTo(x + 62, y - 90);
      g.lineTo(x + 16, y + FEET);
      g.fill();
      g.globalAlpha = on;
      light(g, x, y + FEET, 74, i.colors![0], 0.8, 28);
      const line = y - 44 + ((age * 1.4) % 1) * 78;
      light(g, x, line, 62, i.colors![1], 0.9, 7);
      for (let r = 0; r < 26; r += 2) dot(g, x - 27, y - 40 + r * P, i.colors![r % 4 ? 0 : 1], 18, 1);
    });
    later(p, 0.7, () => burstOfLight(p, x, y, 110, 0.4, i.colors![1]));
    return 0.7;
  },
  smoke: (p, x, y, i) => {
    p.puffs(x, y + 6, 46, i.colors!, 190, 1.1, 2);
    return 0.12;
  },
  bubble: (p, x, y, i) => {
    p.act(0.75, (g, _a, k) => {
      const wob = Math.sin(k * 26) * 3;
      pixelRing(g, x, y - 90 * (1 - k), 46 + wob, i.colors![0], 1);
      dot(g, x - 24, y - 90 * (1 - k) - 22, '#ffffff', 3, 2);
    });
    later(p, 0.75, () => p.spray(x, y, 34, i.colors!, 460, 0.4));
    return 0.72;
  },
  drop: (p, x, y, i) => {
    p.act(0.45, (g, _a, k) => {
      pixelDisc(g, x, y + FEET, 10 + k * 22, 4 + k * 6, 'rgba(11,11,14,0.5)');
      for (let n = 0; n < 5; n++) dot(g, x - 20 + n * 10, (y - 40) * k ** 2 - 100 - n * 22, i.colors![n % 2], 1, 26);
      pixelDisc(g, x, y * k ** 2 - 20, 16, 26, INK);
    });
    later(p, 0.45, () => {
      landing(p, x, y, i.colors!, 30);
      ring(p, x, y + FEET, 120, 0.4, INK);
      ring(p, x, y + FEET, 70, 0.3, '#ffffff');
    });
    return 0.45;
  },
  whirl: (p, x, y, i) => {
    p.act(1.1, (g, age, k) => {
      for (let n = 0; n < 34; n++) {
        const h = (n / 34) * 96;
        const a = age * 11 + n * 0.9;
        const r = (18 + h * 0.3) * (k < 0.7 ? 1 : 1 + (k - 0.7) * 9);
        if (k > 0.7 && (n + Math.floor(age * 40)) % 3 === 0) continue;
        stamp(g, x + Math.cos(a) * r, y + FEET - h + Math.sin(a) * r * 0.35, i.shape!, i.colors![n % i.colors!.length]);
      }
    });
    return 0.7;
  },
  assemble: (p, x, y, i) => {
    for (let n = p.many(120); n > 0; n--) {
      const a = Math.random() * TAU;
      const d = rand(90, 240);
      const [tx, ty] = [x + rand(-22, 22), y + rand(-34, 34)];
      p.add({ x: tx + Math.cos(a) * d, y: ty + Math.sin(a) * d, to: { x: tx, y: ty, pull: 1900 }, life: rand(0.5, 0.85), size: pick([1, 2, 3]), colors: [pick(i.colors!)] });
    }
    p.act(0.8, (g, _a, k) => {
      g.strokeStyle = i.colors![1];
      dot(g, x - 30, y + 46, INK, 20, 3);
      dot(g, x - 27, y + 49, i.colors![1], Math.round(18 * k), 1);
    });
    later(p, 0.75, () => p.spray(x, y, 24, ['#ffffff', ...i.colors!], 380, 0.35));
    return 0.75;
  },
  glitch: (p, x, y, i) => {
    p.act(0.8, (g, age, k) => {
      for (let n = 0; n < 16; n++) if (Math.random() > k * 0.6) dot(g, x + rand(-60, 30) * (1 - k * 0.6), y + rand(-42, 40), i.colors![n % 3], Math.ceil(rand(2, 14)), pick([1, 1, 2]));
      if (Math.floor(age * 10) % 2) title(g, 'ERR', x, y - 74, 16, i.colors![0], 'center', INK);
    });
    return 0.5;
  },
  portal: (p, x, y, i) => {
    p.act(1.3, (g, age, k) => {
      const o = k < 0.25 ? k / 0.25 : k > 0.75 ? (1 - k) / 0.25 : 1;
      if (o <= 0.05) return;
      light(g, x, y, 100 * o, i.colors![0], 0.7, 120 * o);
      pixelDisc(g, x, y, 38 * o, 54 * o, i.colors![0]);
      pixelDisc(g, x, y, 32 * o, 48 * o, i.colors![1]);
      pixelDisc(g, x, y, 27 * o, 42 * o, INK);
      for (let n = 0; n < 18; n++) {
        const a = age * 7 + n * 0.35;
        dot(g, x + Math.cos(a) * 25 * o * (n / 18), y + Math.sin(a) * 40 * o * (n / 18), i.colors![n % 3]);
      }
      if (Math.random() < 0.7) p.spray(x + rand(-34, 34), y + rand(-44, 44), 1, i.colors!, 200, 0.4);
    }, true);
    return 0.5;
  },
  ufo: (p, x, y, i) => {
    p.act(1.5, (g, age, k) => {
      const come = Math.min(1, k * 4);
      const go = Math.max(0, (k - 0.75) * 4);
      const ux = x + (1 - come) ** 2 * -400 + go ** 2 * 600;
      const uy = y - 130 - go ** 2 * 260;
      if (k > 0.22 && k < 0.75) for (let r = 0; r < 34; r++) if ((r + Math.floor(age * 20)) % 4) {
        g.globalAlpha = 0.45;
        const half = 12 + r * 0.95;
        g.fillStyle = i.colors![r % 2];
        g.fillRect(snap(ux - half), snap(uy + 14 + r * 4.4), snap(half * 2), P);
        g.globalAlpha = 1;
      }
      saucer(g, ux, uy, age, i.colors!);
    });
    return 0.8;
  },
  strike: (p, x, y, i) => {
    p.act(0.6, (g, age, k) => {
      if (k < 0.35) return void (Math.floor(age * 24) % 2 && pixelRing(g, x, y + FEET - 4, 40 * (1 - k * 2), i.colors![1], 1, 2));
      light(g, x, y, 190 * (1.35 - k), i.colors![2], 0.8 * (1.2 - k));
      if (Math.floor(age * 30) % 4 !== 3) bolt(g, x + rand(-40, 40), -20, x, y + FEET - 6, i.colors!, 34, k < 0.7 ? 5 : 3);
    });
    later(p, 0.22, () => {
      landing(p, x, y, i.colors!, 34);
      ring(p, x, y + FEET, 110, 0.35, i.colors![1]);
      for (let n = 0; n < 26; n++) p.add({ x: x + rand(-40, 40), y: y + FEET + rand(-12, 12), life: rand(1, 2.4), size: 2, colors: ['#2c2c34'], under: true });
    });
    return 0.24;
  },
  meteor: (p, x, y, i) => {
    p.act(0.6, (g, _a, k) => {
      const [mx, my] = [x + (1 - k) * 420, y - (1 - k) * 620];
      pixelDisc(g, x, y + FEET, 40 * k, 14 * k, 'rgba(11,11,14,0.5)');
      light(g, mx, my, 110, i.colors![2], 0.8);
      pixelDisc(g, mx, my, 26, 26, i.colors![3]);
      pixelDisc(g, mx - 4, my + 4, 19, 19, i.colors![1]);
      pixelDisc(g, mx - 6, my + 6, 10, 10, '#ffffff');
      for (let n = 0; n < 5; n++) p.add({ x: mx + rand(-16, 22), y: my + rand(-22, 16), vx: 160, vy: -230, life: rand(0.3, 0.7), size: rand(2, 6), colors: i.colors! });
    });
    later(p, 0.6, () => {
      burstOfLight(p, x, y + 10, 230, 0.5, i.colors![2]);
      p.spray(x, y + 10, 90, i.colors!, 900, 0.7);
      p.puffs(x, y + 20, 40, ['#4a4a52', '#66676c', '#86888a'], 300, 1.2, 2);
      for (const [r, t] of [[90, 0.3], [180, 0.5]]) ring(p, x, y + FEET, r, t, i.colors![2]);
      for (let n = 0; n < 60; n++) {
        const a = Math.random() * TAU;
        const d = Math.random() ** 0.5 * 56;
        p.add({ x: x + Math.cos(a) * d, y: y + FEET + Math.sin(a) * d * 0.5, life: rand(1.5, 4), size: 3, colors: d < 20 ? [i.colors![2], i.colors![3], '#24242c'] : ['#24242c', '#3a3a44'], under: true });
      }
    });
    return 0.62;
  },
};
/** A flying saucer, seen a little from below. */
function saucer(g: Ctx, x: number, y: number, t: number, colors: readonly string[]): void {
  pixelDisc(g, x, y - 10, 21, 17, INK);
  pixelDisc(g, x, y - 10, 18, 14, '#a8f0ff');
  pixelDisc(g, x - 6, y - 15, 5, 4, '#ffffff');
  pixelDisc(g, x, y + 2, 51, 15, INK);
  pixelDisc(g, x, y + 1, 48, 12, colors[2]);
  pixelDisc(g, x, y - 3, 42, 6, '#c8d0e0');
  for (let n = 0; n < 5; n++) dot(g, x - 38 + n * 18, y + 3, (n + Math.floor(t * 8)) % 2 ? colors[0] : '#ffffff', 2);
}
/** Start an entrance. Returns the seconds until the fighter should be visible. */
export const entranceFx = (p: Particles, x: number, y: number, i: Item | undefined): number => ENTRANCES[i?.fx ?? '']?.(p, x, y, i!) ?? 0;

// -------------------------------------------------------------- knock-outs ----

/** `mark` leaves a stain on the floor (radius in art pixels), `shake` shakes the screen. */
export interface World2 {
  mark: (x: number, y: number, r: number, color: string) => void;
  shake: (amount: number) => void;
}
type Ko = (p: Particles, x: number, y: number, i: Item, w: World2) => void;
const KOS: Record<string, Ko> = {
  // Everything is pulled in, one bright point, and then it isn't a point any more.
  nova: (p, x, y, i, w) => {
    const [boom, end] = [0.55, 2.1];
    for (let n = p.many(60); n > 0; n--) {
      const [a, d] = [Math.random() * TAU, rand(120, 260)];
      p.add({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d, to: { x, y, pull: 2600 }, life: rand(0.35, 0.55), size: pick([1, 2]), light: 14, colors: i.colors! });
    }
    p.act(end, (g, age) => {
      if (age < boom) return flare(g, x, y, 20 + 70 * (age / boom) ** 3, i.colors![1], 0.4 + (age / boom) * 0.6);
      const k = (age - boom) / (end - boom);
      const fade = (1 - k) ** 1.6;
      beams(g, x, y, 420 * (1 - (1 - k) ** 3), 11, age * 0.5, i.colors!, 0.7 * fade);
      light(g, x, y, 330 * (0.5 + k * 0.5), i.colors![2], fade);
      light(g, x, y, 180 * (1 - k * 0.5), i.colors![0], fade, 180 * (1 - k * 0.5), !COMFORT.calm);
      flare(g, x, y, 260 * fade, i.colors![1], fade);
      // The shock ring: thin and smooth.
      g.globalAlpha = fade;
      g.strokeStyle = i.colors![0];
      g.lineWidth = 14 * fade + 1;
      g.beginPath();
      g.ellipse(x, y, 380 * (1 - (1 - k) ** 3), 250 * (1 - (1 - k) ** 3), 0, 0, TAU);
      g.stroke();
    });
    later(p, boom, () => {
      w.shake(18);
      w.mark(x, y + 20, 22, 'rgba(20,16,28,0.6)');
      p.spray(x, y, 100, i.colors!, 1200, 1);
    });
  },
  burst: (p, x, y, i) => {
    p.spray(x, y, 90, i.colors!, 820, 1.1);
    for (let n = p.many(70); n > 0; n--) p.add({ x, y, z: 10, vx: rand(-420, 420), vy: rand(-300, 300), vz: rand(150, 520), gravity: 460, sway: 8, drag: 1.5, life: rand(1, 2.2), size: pick([1, 2, 2]), colors: [pick(i.colors!)] });
  },
  ink: (p, x, y, i, w) => {
    p.spray(x, y, 70, i.colors!, 760, 1.1);
    for (let n = 0; n < 12; n++) w.mark(x + rand(-170, 170), y + rand(-130, 130), rand(9, 28), 'rgba(11,11,14,0.85)');
  },
  fountain: (p, x, y, i) => {
    let next = 0;
    p.act(1.3, (_g, age) => {
      while (next < age) {
        next += 0.03;
        p.toss(x + rand(-10, 10), y, 1, i.shape!, i.colors!, 330, 1.7, i.shape === 'feather' ? 160 : 640);
      }
    });
    p.toss(x, y, 26, i.shape!, i.colors!, 420, 1.8, i.shape === 'feather' ? 160 : 640);
    p.spray(x, y, 30, i.colors!, 620, 0.6);
  },
  flock: (p, x, y, i) => {
    for (let n = p.many(46); n > 0; n--) {
      const a = Math.random() * TAU;
      const s = rand(60, 340);
      p.add({ x: x + rand(-14, 14), y: y + rand(-24, 24), vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: rand(60, 220), drag: 0.5, sway: 18, life: rand(1.2, 2.8), shape: i.shape, colors: [pick(i.colors!)] });
    }
  },
  ghost: (p, x, y, i) => {
    p.act(3, (g, age, k) => {
      const gy = y - 20 - age * 62;
      const gx = x + Math.sin(age * 3) * 16;
      g.globalAlpha = k > 0.7 ? Math.max(0, (1 - k) / 0.3) : 0.9;
      const s = 2; // wings, body, halo
      for (const side of [-1, 1]) for (let n = 0; n < 5; n++) dot(g, gx + side * (24 + n * 6) - 3, gy - 6 - n * 5 + Math.sin(age * 12) * n * 3, i.colors![1], 2, 4 + n);
      pixelDisc(g, gx, gy, 24, 26, i.colors![0]);
      g.fillStyle = i.colors![0];
      for (let n = 0; n < 4; n++) g.fillRect(snap(gx - 24 + n * 12), snap(gy + 12), 12, 15 + ((n + Math.floor(age * 6)) % 2) * P * s);
      dot(g, gx - 11, gy - 8, INK, 2, 3);
      dot(g, gx + 5, gy - 8, INK, 2, 3);
      dot(g, gx - 3, gy + 5, INK, 2, 2);
      for (let n = 0; n < 16; n++) dot(g, gx + Math.cos((n / 16) * TAU) * 17, gy - 40 + Math.sin((n / 16) * TAU) * 5, '#ffc82a');
      if (Math.random() < 0.3) p.add({ x: gx + rand(-20, 20), y: gy + 20, life: 0.6, shape: 'spark', colors: ['#ffffff'] });
    });
  },
  tomb: (p, x, y, i) => {
    p.act(3.4, (g, age, k) => {
      const up = Math.min(1, age / 0.35);
      const h = 84 * up + (up < 1 ? 0 : Math.sin(Math.min(1, (age - 0.35) * 5) * Math.PI) * 6);
      const [bx, by] = [snap(x) - 33, snap(y + FEET + 6)];
      if (k > 0.94 && Math.floor(age * 20) % 2) return;
      g.fillStyle = INK;
      g.fillRect(bx - P, by - h, 72, h);
      g.fillRect(bx + P, by - h - P, 60, P);
      g.fillStyle = i.colors![0];
      g.fillRect(bx, by - h + P, 66, h - P);
      g.fillStyle = i.colors![1];
      g.fillRect(bx + 57, by - h + P, 9, h - P);
      if (h > 50) text(g, 'RIP', x, by - h + 24, 24, INK, 'center');
      if (up === 1) for (const [n, c] of [[0, 2], [1, 3], [2, 2]]) stamp(g, bx + 8 + n * 25, by - 4, i.shape!, i.colors![c]);
    });
    p.puffs(x, y + FEET, 30, DUST, 220, 0.8, 1.5);
  },
  garden: (p, x, y, i) => {
    for (let n = 0; n < 46; n++) {
      const a = Math.random() * TAU;
      const d = Math.random() ** 0.6 * 150;
      const [fx, fy, at, c, h] = [x + Math.cos(a) * d, y + FEET + Math.sin(a) * d * 0.7, d / 260 + rand(0, 0.15), pick(i.colors!), 3 + Math.floor(rand(0, 5))];
      p.act(3.2, (g, age, k) => {
        const grown = Math.min(1, (age - at) / 0.25);
        if (grown <= 0 || (k > 0.93 && Math.floor(age * 20) % 2)) return;
        const tall = Math.ceil(h * grown);
        dot(g, fx, fy - tall * P, '#2a8a3a', 1, tall);
        if (grown === 1) stamp(g, fx + 1, fy - tall * P - 4, i.shape!, c);
      }, n % 2 === 0);
    }
    p.spray(x, y, 30, i.colors!, 420, 0.7);
  },
  windows: (p, x, y, i) => {
    const words = ['FIGHTER.EXE', 'NOT RESPONDING', 'SKILL NOT FOUND', 'END TASK', 'HP = 0', 'TRY AGAIN?'];
    for (let n = 0; n < 6; n++) {
      const [ox, oy] = n ? [rand(-150, 90), rand(-120, 70)] : [-90, -40];
      p.act(2.8, (g, age, k) => {
        if (age < n * 0.13 || (k > 0.94 && Math.floor(age * 24) % 2)) return;
        const [wx, wy] = [snap(x + ox - 20), snap(y + oy)];
        g.fillStyle = INK;
        g.fillRect(wx - P, wy - P, 216, 78);
        g.fillStyle = i.colors![1];
        g.fillRect(wx, wy, 210, 72);
        g.fillStyle = i.colors![0];
        g.fillRect(wx, wy, 210, 21);
        dot(g, wx + 192, wy + 3, i.colors![2], 5);
        text(g, words[n], wx + 12, wy + 33, 24, INK);
      });
    }
  },
  anvil: (p, x, y, i, w) => {
    const base = y + FEET;
    p.act(2.6, (g, age, k) => {
      const fall = Math.min(1, age / 0.3);
      const ay = base - (1 - fall ** 2) * 900;
      if (fall < 1) pixelDisc(g, x, base, 20 + fall * 30, 8 + fall * 6, 'rgba(11,11,14,0.5)');
      if (k > 0.94 && Math.floor(age * 20) % 2) return;
      for (const [c, o] of [[INK, P], [i.colors![0], 0]] as const) {
        g.fillStyle = c;
        g.fillRect(snap(x - 30) - o, snap(ay - 12) - o, 60 + o * 2, 15 + o * 2);
        g.fillRect(snap(x - 15) - o, snap(ay - 33) - o, 30 + o * 2, 24 + o * 2);
        g.fillRect(snap(x - 42) - o, snap(ay - 63) - o, 78 + o * 2, 33 + o * 2);
        g.fillRect(snap(x + 36) - o, snap(ay - 60) - o, 18 + o * 2, 15 + o * 2);
      }
      dot(g, x - 42, ay - 63, i.colors![2], 32, 1);
      dot(g, x - 42, ay - 60, i.colors![1], 26, 2);
      text(g, '1T', x - 4, ay - 51, 16, i.colors![2], 'center');
    });
    later(p, 0.3, () => {
      w.shake(16);
      w.mark(x, base, 16, 'rgba(20,16,28,0.6)');
      p.puffs(x, base, 40, DUST, 380, 0.9, 1.6);
      ring(p, x, base, 130, 0.4, INK);
    });
  },
  strike: (p, x, y, i, w) => {
    for (const [at, ox] of [[0, 0], [0.22, -70], [0.4, 80], [0.62, 0]]) {
      p.act(at + 0.26, (g, age) => {
        if (age < at) return;
        light(g, x + ox, y, 230, i.colors![2], 0.85 * (1 - (age - at) / 0.26));
        if (Math.floor(age * 30) % 4 !== 3) bolt(g, x + ox + rand(-60, 60), -20, x + ox, y + FEET, i.colors!, 40, 5);
      });
      later(p, at, () => {
        w.shake(11);
        w.mark(x + ox, y + FEET, 9, 'rgba(20,16,28,0.7)');
        p.spray(x + ox, y + FEET, 40, i.colors!, 720, 0.5);
        ring(p, x + ox, y + FEET, 90, 0.3, i.colors![1]);
      });
    }
  },
  fireworks: (p, x, y, i, w) => {
    for (let n = 0; n < 7; n++) firework(p, x + (n ? rand(-240, 240) : 0), y + 30, y - rand(90, 260), n * 0.24, i.colors!, () => w.shake(4));
  },
  blackhole: (p, x, y, i, w) => {
    p.act(1.7, (g, age, k) => {
      const r = k < 0.8 ? 52 * Math.min(1, k * 3) + Math.sin(age * 22) * 3 : 52 * (1 - (k - 0.8) / 0.2);
      if (r < 3) return;
      light(g, x, y, r * 4.2, i.colors![1], 0.75, r * 3);
      for (let n = 0; n < 60; n++) {
        const a = n * 0.42 + age * 9;
        const d = r + 8 + (n % 20) * 4.4;
        dot(g, x + Math.cos(a) * d, y + Math.sin(a) * d * 0.5, i.colors![n % 3], n % 20 < 8 ? 2 : 1);
      }
      pixelDisc(g, x, y, r + P, r + P, i.colors![0]);
      pixelDisc(g, x, y, r, r, INK);
      for (let n = 0; n < 4 && k < 0.8; n++) {
        const a = Math.random() * TAU;
        p.add({ x: x + Math.cos(a) * 230, y: y + Math.sin(a) * 230, vx: -Math.sin(a) * 260, vy: Math.cos(a) * 260, to: { x, y, pull: 1500 }, drag: 1, life: 0.8, size: pick([1, 2, 3]), colors: [pick(i.colors!), i.colors![1]] });
      }
    });
    later(p, 1.65, () => {
      w.shake(16);
      p.spray(x, y, 110, i.colors!, 1100, 0.9);
      burstOfLight(p, x, y, 340, 0.6, i.colors![0]);
      for (const [r, t] of [[120, 0.3], [260, 0.55]]) ring(p, x, y, r, t, i.colors![0], 3);
    });
  },
  orbital: (p, x, y, i, w) => {
    p.act(1.5, (g, age, k) => {
      if (k < 0.35) {
        pixelRing(g, x, y + 10, 90 * (1 - k * 2), i.colors![2], 1, 3);
        g.fillStyle = i.colors![2];
        g.fillRect(snap(x), 0, P, snap(y + 10));
        return;
      }
      const wide = 48 * Math.sin(Math.min(1, (k - 0.35) / 0.65) * Math.PI) ** 0.4 + Math.sin(age * 60) * 4;
      if (!(wide > 2)) return;
      light(g, x, y + 24, wide * 5, i.colors![1], 0.7, wide * 3);
      column(g, x, y + 24, wide, i.colors![2], 0.9);
      column(g, x, y + 24, wide * 0.72, i.colors![1], 1);
      column(g, x, y + 24, wide * 0.4, i.colors![0], 1);
      pixelDisc(g, x, y + 24, wide * 1.4, wide * 0.6, i.colors![1]);
      pixelDisc(g, x, y + 24, wide, wide * 0.42, i.colors![0]);
      p.spray(x, y + 26, 4, i.colors!, 800, 0.5);
      w.shake(7);
    });
    later(p, 0.55, () => w.mark(x, y + 28, 26, 'rgba(20,16,28,0.75)'));
  },
  nuke: (p, x, y, i, w) => {
    w.shake(20);
    if (!COMFORT.calm) p.act(0.16, (g) => {
      g.fillStyle = 'rgba(255,255,255,0.75)';
      g.fillRect(0, 0, 2000, 2000); // (the whole arena, 2v2 too)
    });
    const smoke = [...i.colors!.slice(0, 4), '#4a4a52', '#66676c'];
    p.act(1.5, (g, age, k) => {
      light(g, x, y - Math.min(1, age / 0.7) * 110, 300, i.colors![2], 0.85 * (1 - k));
      if (k < 0.35) flare(g, x, y, 240 * (1 - k * 2), i.colors![1], 1 - k * 2.8);
    }, true);
    p.act(1.5, (_g, age, _k, dt) => {
      const top = Math.min(1, age / 0.7) * 170;
      for (let n = p.many(dt * 210); n > 0; n--) {
        const stem = Math.random() < 0.45;
        const a = Math.random() * TAU;
        const r = stem ? rand(0, 16) : 74 * Math.min(1, age * 1.6) * Math.sqrt(Math.random());
        p.add({ x: x + Math.cos(a) * r, y: y + 26, z: stem ? Math.random() * top : top + Math.sin(a) * r * 0.45, vz: 26, vx: Math.cos(a) * (stem ? 4 : 34), life: rand(0.5, 1.1), size: rand(3, 8), grow: 2, colors: smoke });
      }
    });
    for (const [r, t] of [[160, 0.35], [330, 0.6], [520, 0.9]]) ring(p, x, y + 26, r, t, i.colors![2], 3);
    p.spray(x, y, 90, i.colors!, 1200, 0.8);
    w.mark(x, y + 26, 34, 'rgba(20,16,28,0.7)');
  },
  crystals: (p, x, y, i, w) => {
    for (let n = 0; n < 11; n++) {
      const a = (n / 11) * TAU + rand(-0.1, 0.1);
      const [cx, cy, h, at] = [x + Math.cos(a) * rand(24, 72), y + FEET + Math.sin(a) * rand(14, 38), rand(50, 120), rand(0, 0.18)];
      p.act(2.2, (g, age) => {
        const up = Math.min(1, (age - at) / 0.12);
        if (up <= 0) return;
        const tall = Math.round((h * up) / P);
        for (let r = 0; r < tall; r++) {
          const half = Math.min(5, 1 + Math.floor(r / 2.5));
          const ry = cy - (tall - r) * P;
          dot(g, cx - half * P, ry, i.colors![1], half);
          dot(g, cx, ry, i.colors![3], Math.max(1, half - 1), 1);
          dot(g, cx - P * Math.max(1, half - 2), ry, i.colors![0], 1);
        }
      });
      later(p, 2.15, () => p.spray(cx, cy - h / 2, 14, i.colors!, 480, 0.6));
    }
    later(p, 0.1, () => w.shake(12));
  },
};
function firework(p: Particles, x: number, from: number, to: number, at: number, colors: readonly string[], boom = () => {}): void {
  const up = 0.35;
  p.act(at + up, (g, age) => {
    if (age < at) return;
    const k = (age - at) / up;
    dot(g, x, from + (to - from) * k, '#ffffff', 1, 4);
    p.add({ x, y: from + (to - from) * k + 12, life: 0.3, size: 1, colors: ['#ffd34d', '#ff8a00'] });
  });
  later(p, at + up, () => {
    boom();
    p.act(0.5, (g, _a, k) => light(g, x, to, 150, d, 0.6 * (1 - k)));
    const [c, d] = [pick(colors), pick(colors)];
    for (let n = 0; n < 56; n++) {
      const a = (n / 28) * TAU;
      const s = n < 28 ? 330 : 190;
      p.add({ x, y: to, vx: Math.cos(a) * s, vy: Math.sin(a) * s, vz: 0, drag: 2.4, life: rand(0.8, 1.3), size: n < 28 ? 2 : 1, colors: ['#ffffff', n < 28 ? c : d, n < 28 ? c : d] });
    }
  });
}
export const koFx = (p: Particles, x: number, y: number, i: Item | undefined, w: World2): void => KOS[i?.fx ?? '']?.(p, x, y, i!, w);

// ------------------------------------------------------------------- wins ----

/** How the winner's body moves: lifted by `up`, turned to `face` (0 front, 1 side, 2 back, 3 other side). */
export interface Pose {
  up: number;
  face: number;
  hidden?: boolean;
}
type Win = (g: Ctx, p: Particles, x: number, y: number, t: number, dt: number, front: boolean, i: Item) => Pose | void;
const WINS: Record<string, Win> = {
  // Stage lights from both sides, sweeping, and flares for a crowd.
  stage: (g, p, x, y, t, dt, front, i) => {
    if (!front) {
      const on = Math.min(1, t * 2);
      light(g, x, y + FEET, 150 * on, i.colors![0], 0.75, 56 * on);
      for (const [n, ox] of [-230, -120, 120, 230].entries()) {
        const aim = x + Math.sin(t * 1.4 + n * 1.3) * 90;
        const beam = g.createLinearGradient(x + ox, y - 330, aim, y + FEET);
        beam.addColorStop(0, `${i.colors![n % i.colors!.length]}dd`);
        beam.addColorStop(1, `${i.colors![n % i.colors!.length]}11`);
        g.globalAlpha = 0.5 * on;
        g.fillStyle = beam;
        g.beginPath();
        g.moveTo(x + ox - 5, y - 330);
        g.lineTo(x + ox + 5, y - 330);
        g.lineTo(aim + 46, y + FEET);
        g.lineTo(aim - 46, y + FEET);
        g.fill();
        g.globalAlpha = 1;
      }
    } else if (often(5, dt)) {
      const [fx, fy, c] = [x + rand(-190, 190), y + rand(-150, 60), pick(i.colors!)];
      p.act(0.3, (gg, _a, k) => flare(gg, fx, fy, 34 * Math.sin(k * Math.PI), c, 1));
    }
    return { up: Math.abs(Math.sin(t * 3)) * 12, face: Math.floor(t * 1.5) % 4 === 1 ? 1 : 0 };
  },
  jump: (_g, p, x, y, t, dt, front, i) => {
    const k = (t * 2) % 1;
    if (front && k < dt * 2) p.puffs(x, y + FEET, 7, i.colors!, 120, 0.4);
    return { up: Math.sin(k * Math.PI) * 34, face: 0 };
  },
  spin: (_g, p, x, y, t, dt, front, i) => {
    if (front && often(20, dt)) p.add({ x: x + Math.cos(t * 18) * 34, y: y + Math.sin(t * 18) * 14, vz: 30, life: 0.6, size: 2, colors: [pick(i.colors!)] });
    return { up: Math.abs(Math.sin(t * 3)) * 8, face: Math.floor(t * 11) % 4 };
  },
  spotlight: (g, p, x, y, _t, dt, front, i) => {
    if (!front) {
      for (let r = 0; r < 60; r++) {
        g.globalAlpha = 0.2;
        g.fillStyle = i.colors![0];
        const half = 12 + r;
        g.fillRect(snap(x - half), snap(y + FEET - 300 + r * 5), snap(half * 2), 5);
      }
      g.globalAlpha = 1;
      pixelDisc(g, x, y + FEET, 72, 26, i.colors![0]);
    } else if (often(7, dt)) p.add({ x: x + rand(-120, 120), y: y + FEET + rand(-10, 30), z: 160, vz: -40, gravity: 260, life: 1.8, shape: i.shape, colors: [i.colors![1]] });
    return { up: 0, face: 0 };
  },
  rain: (_g, p, x, y, t, dt, front, i) => {
    if (front && often(26, dt)) p.add({ x: x + rand(-130, 130), y: y + FEET + rand(-30, 40), z: 230, vz: -70, sway: 16, drag: 0, life: rand(2, 3), shape: i.shape, colors: [pick(i.colors!)] });
    return { up: Math.abs(Math.sin(t * 5)) * 6, face: 0 };
  },
  campfire: (_g, p, x, y, _t, dt, front, i) => {
    if (!front) light(_g, x + 52, y + FEET - 8, 130, i.colors![2], 0.5 + 0.08 * Math.sin(_t * 11) + 0.05 * Math.sin(_t * 27), 84);
    if (front) {
      if (often(60, dt)) p.add({ x: x + 52 + rand(-10, 10), y: y + FEET, vz: rand(50, 130), sway: 3, life: rand(0.3, 0.7), size: rand(2, 4), colors: i.colors! });
      if (often(3, dt)) p.add({ x: x + 52, y: y + FEET, z: 40, vz: 60, sway: 9, life: 1.8, size: 1, colors: i.colors! });
      for (const ox of [-15, -6, 3, 12]) dot(_g, x + 50 + ox, y + FEET + (Math.abs(ox) > 10 ? 0 : 3), ox % 2 ? '#7a4b22' : '#4a2c12', 4, 2);
    }
    return { up: 0, face: 1 };
  },
  float: (g, p, x, y, t, dt, front, i) => {
    const up = Math.min(1, t) * 44 + Math.sin(t * 2.2) * 6;
    if (!front) light(g, x, y - up, 150, i.colors![0], 0.7);
    if (!front) for (let n = 0; n < 12; n++) {
      const a = (n / 12) * TAU + t * 0.5;
      for (let r = 50; r < 130 - (n % 2) * 34; r += P * 2) dot(g, x + Math.cos(a) * r, y - up + Math.sin(a) * r, i.colors![n % 2], r < 90 ? 2 : 1);
    }
    else if (often(9, dt)) p.add({ x: x + rand(-40, 40), y: y + FEET, vz: rand(40, 90), life: 1, shape: 'spark', colors: [i.colors![0]] });
    return { up, face: 0 };
  },
  disco: (g, p, x, y, t, dt, front, i) => {
    if (!front) {
      for (let a = -3; a < 3; a++) for (let b = -2; b < 2; b++) {
        g.globalAlpha = 0.75;
        g.fillStyle = i.colors![Math.abs(a * 3 + b * 5 + Math.floor(t * 4)) % i.colors!.length];
        g.fillRect(snap(x) + a * 36, snap(y + FEET) + b * 24, 33, 21);
      }
      g.globalAlpha = 1;
      const by = y - 120;
      beams(g, x, by, 230, 8, t * 0.9, i.colors!, 0.45);
      dot(g, x - 1, by - 60, INK, 1, 14);
      pixelDisc(g, x, by, 24, 24, INK);
      pixelDisc(g, x, by, 21, 21, '#a8b0c4');
      for (let n = 0; n < 26; n++) {
        const a = n * 2.4 + Math.floor(t * 8);
        const d = (n / 26) ** 0.5 * 17;
        dot(g, x + Math.cos(a) * d, by + Math.sin(a) * d, n % 3 ? '#ffffff' : i.colors![n % 6], 1);
      }
    } else if (often(4, dt)) p.add({ x: x + rand(-60, 60), y, vz: 60, sway: 8, life: 1.3, shape: i.shape, colors: [pick(i.colors!)] });
    return { up: Math.floor(t * 8) % 2 ? 6 : 0, face: [0, 1, 0, 3][Math.floor(t * 4) % 4] };
  },
  power: (_g, p, x, y, t, dt, front, i) => {
    if (!front) light(_g, x, y, 150 + 14 * Math.sin(t * 21), i.colors![1], 0.65);
    if (!front) for (let n = 0; n < 4; n++) if (often(55, dt)) p.add({ x: x + rand(-34, 34), y: y + FEET, vz: rand(180, 420), drag: 1, life: rand(0.3, 0.6), size: rand(2, 5), colors: i.colors!, under: true });
    if (front && often(5, dt)) p.act(0.12, (g) => bolt(g, x + rand(-50, 50), y - rand(20, 70), x + rand(-40, 40), y + FEET, i.colors!, 16, 2));
    if (front && often(14, dt)) p.add({ x: x + rand(-90, 90), y: y + FEET + rand(-20, 20), vz: rand(80, 200), life: 0.8, size: pick([2, 3]), colors: ['#6e7070', '#8f9191'] });
    if (front && t % 0.7 < dt) ring(p, x, y + FEET, 120, 0.4, i.colors![1]);
    return { up: 4 + Math.random() * 3, face: 0 };
  },
  fireworks: (_g, p, x, y, t, dt, front, i) => {
    if (front && often(2.6, dt)) firework(p, x + rand(-260, 260), y + 40, y - rand(100, 300), 0, i.colors!);
    return { up: Math.abs(Math.sin(t * 4)) * 14, face: 0 };
  },
  abducted: (g, _p, x, y, t, _dt, front, i) => {
    const up = Math.min(150, Math.max(0, (t - 0.5) * 90));
    if (front) saucer(g, x, y - 190 + Math.sin(t * 3) * 4, t, i.colors!);
    else for (let r = 0; r < 50; r++) if ((r + Math.floor(t * 20)) % 4) {
      g.globalAlpha = 0.45;
      const half = 14 + r * 0.8;
      g.fillStyle = i.colors![r % 2];
      g.fillRect(snap(x - half), snap(y - 176 + r * 4.4), snap(half * 2), P);
      g.globalAlpha = 1;
    }
    return { up, face: Math.floor(t * 5) % 4, hidden: up >= 150 };
  },
  podium: (g, p, x, y, t, dt, front, i) => {
    const up = Math.min(1, t * 3) * 33;
    if (!front) for (const [ox, h, n] of [[-54, up * 0.6, '2'], [54, up * 0.4, '3'], [0, up, '1']] as const) {
      g.fillStyle = INK;
      g.fillRect(snap(x + ox) - 30, snap(y + FEET - h) - P, 60, h + 18);
      g.fillStyle = i.colors![ox ? 2 : 1];
      g.fillRect(snap(x + ox) - 27, snap(y + FEET - h), 54, h + 12);
      if (up > 30) text(g, n, x + ox, y + FEET + 14 - 18, 16, INK, 'center');
    }
    else if (often(8, dt)) p.add({ x: x + rand(-70, 70), y: y + FEET, z: 150, vz: -30, gravity: 120, sway: 8, life: 1.7, shape: i.shape, colors: [pick(i.colors!)] });
    return { up: up + Math.abs(Math.sin(t * 5)) * 7, face: 0 };
  },
};
export const winFx = (i: Item | undefined): Win | undefined => WINS[i?.fx ?? ''];

// ------------------------------------------------------------------- cards ----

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

// ------------------------------------------------------------ card frames ----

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
const thick = (w: number, u: number): number => (w / u < 30 ? 2 : w / u < 50 ? 3 : 4);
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

// -------------------------------------------------------------------- pets ----

/** A pet at this spot. Walkers hop along, flyers bob up and down. */
export function drawPet(g: Ctx, name: string, x: number, y: number, t: number, right: boolean, moving: boolean): void {
  const pic = petPic(name, Math.floor(t * 6));
  if (!pic) return;
  const flies = petFlies(name);
  const lift = flies ? Math.sin(t * 3) * 5 : moving ? Math.abs(Math.sin(t * 14)) * 6 : 0;
  const [w, h] = [pic.width * P, pic.height * P];
  g.save();
  g.translate(x, y);
  pixelDisc(g, 0, flies ? 42 : h / 2, w * 0.4, 5, 'rgba(11,11,14,0.25)');
  if (!right) g.scale(-1, 1);
  g.drawImage(pic, snap(-w / 2), snap(-h / 2 - lift), w, h);
  g.restore();
}
