/** Entrances, at the start of a round: the fighter appears after the number of seconds it returns. */
import type { Item } from '../../config/cosmetics.ts';
import { light } from '../glow.ts';
import { type Ctx, type Particles, pick, rand } from '../particles.ts';
import { pixelDisc, pixelRing, snap, title } from '../pixels.ts';
import { DUST, FEET, INK, P, TAU, bolt, dot, stamp } from './shared.ts';

/** Returns how many seconds until the fighter can be seen. */
type Entrance = (p: Particles, x: number, y: number, i: Item) => number;
const landing = (p: Particles, x: number, y: number, colors: readonly string[], n = 20) => {
  p.puffs(x, y + FEET, n, DUST, 260, 0.6);
  p.spray(x, y + FEET, n, colors, 520, 0.45);
};
export const later = (p: Particles, seconds: number, go: () => void) => {
  let done = false;
  p.act(seconds + 0.2, (_g, age) => void (!done && age >= seconds && ((done = true), go())));
};
export const ring = (p: Particles, x: number, y: number, r: number, life: number, color: string, thick = 2) => p.act(life, (g, _a, k) => pixelRing(g, x, y, r * (1 - (1 - k) ** 3), color, k < 0.5 ? thick : 1), true);

/** A flash of soft light that dies down. */
export const burstOfLight = (p: Particles, x: number, y: number, r: number, life: number, color: string) => p.act(life, (g, _a, k) => light(g, x, y, r * (0.6 + k * 0.4), color, 0.9 * (1 - k) ** 1.5));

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
export function saucer(g: Ctx, x: number, y: number, t: number, colors: readonly string[]): void {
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
