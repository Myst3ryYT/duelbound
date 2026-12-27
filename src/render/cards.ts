/** Drawing the Dealer's extras: aces stuck in someone, and a flush going off. (Rules: sim/classes/dealer/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Fighter } from '../sim/types.ts';
import { FLUSH } from '../sim/classes/dealer/aces.ts';
import type { Particles } from './particles.ts';
import { pixelDisc, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';

/**
 * The aces stuck in someone circle around them in five places, so you can see how many are missing. With all five there
 * they race around and close in. `front` = only the ones in front of the fighter (or only the ones behind).
 */
export function stuckAces(f: Fighter, at: Pos, clock: number, fuse: number, front: boolean): { x: number; y: number; turn: number }[] {
  const { aces = 0, flushT = 0 } = f.vars;
  const k = flushT > 0 ? 1 - flushT / Math.max(0.001, fuse) : 0; // 0 -> 1 before it blows up
  const out = [];
  for (let i = 0; i < aces; i++) {
    const a = clock * 1.6 + (i / FLUSH) * Math.PI * 2 + k * k * 12;
    if (Math.sin(a) > 0 !== front) continue;
    out.push({ x: at.x + Math.cos(a) * 46 * (1 - k * 0.6), y: at.y + 2 + Math.sin(a) * 22 * (1 - k * 0.6) - k * 20, turn: Math.cos(a) * 0.3 });
  }
  return out;
}

/** FLUSH: black, white, black, and one enormous ace of spades. */
export function flushFx(fx: Particles, x: number, y: number): void {
  fx.act(0.55, (ctx, _age, k) => {
    const out = 1 - (1 - Math.min(1, k * 2.2)) ** 3; // bursts open...
    const eaten = Math.max(0, (k - 0.35) / 0.65); // ...and is eaten away from the inside
    for (let i = 0; i < 12; i++) spike(ctx, x, y, (i / 12) * Math.PI * 2 + 0.2, 60 + 80 * eaten, 175 * out, i % 2 ? '#ffffff' : INK);
    if (k > 0.75) return;
    pixelDisc(ctx, x, y, 105 * out, 105 * out, INK);
    pixelDisc(ctx, x, y, 90 * out, 90 * out, '#ffffff');
    spade(ctx, x, y, 60 * out, INK);
  });
  fx.toss(x, y, 16, 'card', ['#ffffff'], 520, 0.9);
  fx.spray(x, y, 40, ['#ffffff', INK, '#ffffff', INK], 1100, 0.6);
}

/** A thin triangle pointing away from the middle, in art pixels. */
function spike(ctx: Ctx, x: number, y: number, a: number, from: number, to: number, color: string): void {
  ctx.fillStyle = color;
  for (let d = from; d < to; d += P) {
    const w = Math.max(P, snap(((to - d) / to) * 27));
    ctx.fillRect(snap(x + Math.cos(a) * d - w / 2), snap(y + Math.sin(a) * d - w / 2), w, w);
  }
}

function spade(ctx: Ctx, x: number, y: number, r: number, color: string): void {
  for (let dy = -r; dy < r * 0.25; dy += P) row(ctx, x, y + dy, ((dy + r) / (r * 1.25)) * r, color);
  pixelDisc(ctx, x - r * 0.48, y + r * 0.25, r * 0.5, r * 0.45, color);
  pixelDisc(ctx, x + r * 0.48, y + r * 0.25, r * 0.5, r * 0.45, color);
  for (let dy = r * 0.25; dy < r; dy += P) row(ctx, x, y + dy, (dy / r) ** 3 * r * 0.4 + P, color);
}

function row(ctx: Ctx, x: number, y: number, half: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(snap(x) - snap(half), snap(y), snap(half) * 2 + P, P);
}
