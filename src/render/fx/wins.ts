/** Wins: the winner's party, and how their body moves. */
import type { Item } from '../../config/cosmetics.ts';
import { beams, flare, light } from '../glow.ts';
import { type Ctx, type Particles, pick, rand } from '../particles.ts';
import { pixelDisc, snap, text } from '../pixels.ts';
import { often } from './auras.ts';
import { ring, saucer } from './entrances.ts';
import { firework } from './knockouts.ts';
import { FEET, INK, P, TAU, bolt, dot } from './shared.ts';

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
