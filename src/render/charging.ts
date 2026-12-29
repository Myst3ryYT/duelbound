/** Things that gather in someone's hands before they go off, and the glint that says something is ready. */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { ART_PIXEL as P } from '../config/assets.ts';
import { getSprite } from './sprites.ts';
import { snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const INK = '#0b0b0e';

/** A four-pointed star, over in a blink. `k` = 0..1 of the way through, `size` = 1 for a big one. */
export function drawGlint(ctx: Ctx, x: number, y: number, k: number, size = 1): void {
  const long = Math.round([3, 7, 5, 3, 1][Math.min(4, Math.floor(k * 5))] * size);
  for (const [c, grow] of [[INK, P], ['#ffffff', 0]] as const) {
    ctx.fillStyle = c;
    ctx.fillRect(snap(x) - long * P - grow, snap(y) - grow, (long * 2 + 1) * P + grow * 2, P + grow * 2);
    ctx.fillRect(snap(x) - grow, snap(y) - long * P - grow, P + grow * 2, (long * 2 + 1) * P + grow * 2);
  }
  if (long > 2) ctx.fillRect(snap(x) - P, snap(y) - P, P * 3, P * 3);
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
