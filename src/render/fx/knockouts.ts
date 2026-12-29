/** Knock-outs: the loser's end. */
import type { Item } from '../../config/cosmetics.ts';
import { COMFORT } from '../../platform/comfort.ts';
import { beams, flare, light } from '../glow.ts';
import { type Particles, pick, rand } from '../particles.ts';
import { pixelDisc, pixelRing, snap, text } from '../pixels.ts';
import { burstOfLight, later, ring } from './entrances.ts';
import { DUST, FEET, INK, P, TAU, bolt, column, dot, stamp } from './shared.ts';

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
export function firework(p: Particles, x: number, from: number, to: number, at: number, colors: readonly string[], boom = () => {}): void {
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
