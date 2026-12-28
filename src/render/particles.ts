/**
 * Particles: little squares (or little pictures) that fly, fall, float and disappear, and "acts": short
 * scripted animations. The game and the shop's mirror each have one of these.
 * Everything is in world units and drawn on the art pixel grid.
 */
import { ART_PIXEL } from '../config/assets.ts';
import { COMFORT } from '../platform/comfort.ts';
import { light } from './glow.ts';
import { snap } from './pixels.ts';
import { shape } from './shapes.ts';

export type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;
const TAU = Math.PI * 2;
export const rand = (a: number, b: number) => a + Math.random() * (b - a);
export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

export interface Particle {
  x: number;
  y: number;
  z: number; // height above the floor
  vx: number;
  vy: number;
  vz: number;
  gravity: number; // 0 = floats
  drag: number; // how quickly it slows down
  age: number;
  life: number;
  size: number; // art pixels
  grow: number; // art pixels per second (smoke puffs up)
  sway: number; // swings from side to side this far (leaves, bubbles)
  colors: readonly string[]; // changes through these over its life
  shape?: string; // a little picture (shapes.ts) instead of a square
  under?: boolean; // drawn beneath the fighters
  light?: number; // soft light around it, this far (world units)
  to?: { x: number; y: number; pull: number }; // sucked towards a spot
  image?: { sprite: CanvasImageSource; w: number; h: number; spin: number }; // a flying hat
}

/** A scripted animation. `age` in seconds, `k` = 0 to 1 over its life. */
export interface Act {
  life: number;
  under: boolean;
  age: number;
  draw: (ctx: Ctx, age: number, k: number, dt: number) => void;
}

const MOST = 1100;

export class Particles {
  amount = 1; // tuning.visuals.particles
  private list: Particle[] = [];
  private acts: Act[] = [];

  clear(): void {
    this.list = [];
    this.acts = [];
  }

  add(p: Partial<Particle> & Pick<Particle, 'x' | 'y' | 'life' | 'colors'>): void {
    this.list.push({ z: 0, vx: 0, vy: 0, vz: 0, gravity: 0, drag: 2, age: 0, size: 1, grow: 0, sway: 0, ...p });
    if (this.list.length > MOST) this.list.splice(0, this.list.length - MOST);
  }

  act(life: number, draw: Act['draw'], under = false): void {
    this.acts.push({ life, draw, under, age: 0 });
  }

  /** How many, after the player's settings. */
  many(n: number): number {
    const v = n * this.amount * (COMFORT.calm ? 0.5 : 1);
    return Math.floor(v) + (Math.random() < v % 1 ? 1 : 0);
  }

  /** Quick sparks, all round or in a cone around `angle`. */
  spray(x: number, y: number, n: number, colors: readonly string[], speed: number, life: number, angle?: number, spread = TAU): void {
    for (let i = this.many(n); i > 0; i--) {
      const a = angle === undefined ? Math.random() * TAU : angle + rand(-spread, spread) * 0.5;
      const s = speed * rand(0.25, 1);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, drag: 5, life: life * rand(0.5, 1.2), size: Math.random() < 0.3 ? 2 : 1, colors });
    }
  }

  /** Slow puffs of dust or smoke. */
  puffs(x: number, y: number, n: number, colors: readonly string[], speed: number, life: number, size = 1): void {
    for (let i = this.many(n); i > 0; i--) {
      const a = Math.random() * TAU;
      const s = speed * rand(0.2, 1);
      this.add({ x: x + Math.cos(a) * 8, y: y + Math.sin(a) * 6, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rand(4, 26), drag: 4, life: life * rand(0.6, 1.2), size: rand(1.5, 4) * size, grow: 2, colors });
    }
  }

  /** Little pictures thrown up in the air. */
  toss(x: number, y: number, n: number, picture: string, colors: readonly string[], speed: number, life: number, gravity = 620): void {
    for (let i = this.many(n); i > 0; i--) {
      const a = Math.random() * TAU;
      const s = speed * rand(0.2, 1);
      this.add({ x, y, z: 10, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.7, vz: rand(160, 420), gravity, drag: 1.4, life: life * rand(0.7, 1.2), shape: picture, colors: [pick(colors)] });
    }
  }

  draw(ctx: Ctx, dt: number, under: boolean): void {
    for (const a of this.acts) {
      if (a.under !== under) continue;
      a.age += dt;
      ctx.save();
      a.draw(ctx, a.age, Math.min(1, a.age / a.life), dt);
      ctx.restore();
    }
    for (const p of this.list) {
      if (!!p.under !== under) continue;
      p.age += dt;
      const drag = Math.exp(-p.drag * dt);
      if (p.to) {
        const d = Math.hypot(p.to.x - p.x, p.to.y - p.y) || 1;
        p.vx += ((p.to.x - p.x) / d) * p.to.pull * dt;
        p.vy += ((p.to.y - p.y) / d) * p.to.pull * dt;
        if (d < 14) p.age = p.life;
      }
      p.vx *= drag;
      p.vy *= drag;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vz -= p.gravity * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz = p.gravity ? -p.vz * 0.35 : 0;
        p.vx *= 0.5;
        p.vy *= 0.5;
      }
      const k = Math.min(1, p.age / p.life);
      const x = p.x + (p.sway ? Math.sin(p.age * 5 + p.life * 40) * p.sway : 0);
      const y = p.y - p.z;
      if (p.image) {
        ctx.save();
        ctx.globalAlpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        ctx.translate(x, y);
        ctx.rotate(p.z > 1 ? p.age * p.image.spin : 0);
        ctx.drawImage(p.image.sprite, (-p.image.w * P) / 2, (-p.image.h * P) / 2, p.image.w * P, p.image.h * P);
        ctx.restore();
        continue;
      }
      const color = p.colors[Math.min(p.colors.length - 1, Math.floor(k * p.colors.length))];
      if (p.light) light(ctx, x, y, p.light * (1 - k * 0.6), color, 0.42 * (1 - k));
      if (p.shape && k < 0.88) {
        const s = shape(p.shape, color, Math.floor(p.age * 10));
        ctx.drawImage(s, snap(x) - Math.floor(s.width / 2) * P, snap(y) - Math.floor(s.height / 2) * P, s.width * P, s.height * P);
        continue;
      }
      // Pixels don't fade out: they shrink away, stepping through their colours.
      const s = Math.max(1, Math.round((p.size + p.grow * p.age) * (k > 0.6 ? (1 - k) / 0.4 : 1))) * P;
      ctx.fillStyle = color;
      ctx.fillRect(snap(x - s / 2), snap(y - s / 2), s, s);
    }
    this.list = this.list.filter((p) => p.age < p.life);
    this.acts = this.acts.filter((a) => a.age < a.life);
  }
}
