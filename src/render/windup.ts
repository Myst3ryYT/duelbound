/**
 * How you see something coming, on the fighter itself: they crouch and draw back, the weapon glints when it's ready,
 * and the Sheriff rolls his tumbleweed together. Plus the key that pops up over your own head.
 * (The rules: sim/heavy.ts and sim/threats.ts. The weapons going up are drawn in Renderer.ts and shifter.ts.)
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { ART_PIXEL as P } from '../config/assets.ts';
import { winding } from '../sim/heavy.ts';
import { getSprite } from './sprites.ts';
import { snap, text } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const INK = '#0b0b0e';
const PINK = '#ff5fae';

/** The body: `down` = pixels crouched, `x`/`y` = where it moves to, `tilt` = leaning (radians). */
export interface Stance { down: number; x: number; y: number; tilt: number }

/** Winding up: lower and further back the closer it gets, trembling when it's ready. Swinging: thrown forwards. */
export function stance(t: Tuning, f: Fighter, aim: number, clock: number): Stance | null {
  const v = f.vars;
  const side = Math.cos(aim) < 0 ? -1 : 1;
  if (v.swingT > 0 || v.batSwingT > 0) return { down: 1, x: snap(Math.cos(aim) * 9), y: snap(Math.sin(aim) * 9), tilt: side * 0.12 };
  if (v.conjT > 0) return { down: 2, x: 0, y: 0, tilt: side * 0.08 };
  const k = winding(t, f);
  if (!k) return null;
  const shake = k >= 1 && Math.floor(clock * 30) % 2 ? P : 0;
  return { down: k > 0.6 ? 3 : k > 0.25 ? 2 : 1, x: snap(-Math.cos(aim) * k * 12) + shake, y: snap(-Math.sin(aim) * k * 9), tilt: -side * k * 0.2 };
}

/** A four-pointed star that flashes where the weapon is: this one is ready, here it comes. */
export function drawGlint(ctx: Ctx, x: number, y: number, clock: number): void {
  const long = [2, 4, 6, 4, 2][Math.floor(clock * 14) % 5];
  for (const [c, grow] of [[INK, P], ['#ffffff', 0]] as const) {
    ctx.fillStyle = c;
    ctx.fillRect(snap(x) - long * P - grow, snap(y) - grow, (long * 2 + 1) * P + grow * 2, P + grow * 2);
    ctx.fillRect(snap(x) - grow, snap(y) - long * P - grow, P + grow * 2, (long * 2 + 1) * P + grow * 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(snap(x) - P, snap(y) - P, P * 3, P * 3);
}

/** Where the business end of what `f` is winding up is, for the glint. */
export function glintAt(f: Fighter, at: Pos, aim: number): Pos {
  const v = f.vars;
  if (v.hamT > 0 || v.strikeT > 0 || v.batT > 0) return { x: at.x + Math.cos(aim - 2) * 72, y: at.y + 4 + Math.sin(aim - 2) * 72 };
  if (v.lungeT > 0) return { x: at.x + Math.cos(aim) * 44, y: at.y + 10 + Math.sin(aim) * 44 };
  return { x: at.x, y: at.y - (v.clapT > 0 ? 58 : 40) };
}

/** The Sheriff's tumbleweed coming together in front of him: twigs fly in, and it grows out of the middle. */
export function drawConjure(ctx: Ctx, f: Fighter, at: Pos, aim: number, tuning: Tuning, clock: number): void {
  const b = tuning.sheriff.bramble;
  const k = 1 - f.vars.conjT / Math.max(0.01, b.windup);
  const x = snap(at.x + Math.cos(aim) * 34);
  const y = snap(at.y + 6 + Math.sin(aim) * 30);
  const s = getSprite('sheriff_bramble');
  // As much of the picture as is done, cut out along the pixels.
  const r = b.size * (0.25 + k * 0.65);
  ctx.save();
  ctx.beginPath();
  for (let row = -r; row <= r; row += P) {
    const half = snap(Math.sqrt(Math.max(0, r * r - row * row)));
    ctx.rect(x - half, snap(y + row), half * 2, P);
  }
  ctx.clip();
  ctx.translate(x, y);
  ctx.rotate(clock * 14);
  ctx.drawImage(s.image, -b.size, -b.size, b.size * 2, b.size * 2);
  ctx.restore();
  for (let i = 0; i < 9; i++) {
    const t = (k * 1.6 + i * 0.37) % 1;
    const a = i * 2.4 + t * 3;
    const far = (1 - t) * 62 + 10;
    ctx.fillStyle = i % 3 ? '#8a5a2c' : '#d8ac68';
    ctx.fillRect(snap(x + Math.cos(a) * far), snap(y + Math.sin(a) * far), P * 3, P);
  }
}

/** The Mind Ray warming up: a light in front of the head that gets bigger. */
export function drawWarmup(ctx: Ctx, at: Pos, aim: number, k: number, clock: number, color: string): void {
  const [x, y] = [at.x + Math.cos(aim) * 24, at.y - 12 + Math.sin(aim) * 24];
  for (const [c, r] of [[color, 3 + k * 12], ['#ffffff', 1 + k * 7]] as const) {
    ctx.fillStyle = c;
    const R = r + (Math.floor(clock * 24) % 2) * P;
    for (let row = -R; row <= R; row += P) {
      const half = snap(Math.sqrt(Math.max(0, R * R - row * row)));
      ctx.fillRect(snap(x) - half, snap(y + row), half * 2 + P, P);
    }
  }
}

/** The key that deals with what's coming, over your head. Pink, bigger and pressed down = now. */
export function drawKey(ctx: Ctx, at: Pos, key: string, now: boolean): void {
  const label = key.toUpperCase();
  const w = snap(label.length * 12 + 18);
  const h = 27;
  const x = snap(at.x) - snap(w / 2);
  const y = snap(at.y - 96) + (now ? P : 0);
  ctx.fillStyle = INK;
  ctx.fillRect(x - P, y - P, w + P * 2, h + P * (now ? 2 : 4));
  ctx.fillStyle = now ? '#a02c66' : '#8f8d88';
  if (!now) ctx.fillRect(x, y + h, w, P * 2);
  ctx.fillStyle = now ? PINK : '#e9e7df';
  ctx.fillRect(x, y, w, h);
  text(ctx, label, x + w / 2, y + 6, 16, INK, 'center');
}
