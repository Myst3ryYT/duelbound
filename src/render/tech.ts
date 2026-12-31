/**
 * The overlay: what isn't IN the arena but on top of it, like the display of a machine that's watching the fight.
 * Everything else is pixel art. This is on purpose the opposite: thin, smooth lines.
 *  - around everyone's feet: the ring that shows whether they have their kick, and which way they're aiming
 *  - over everyone's head: their health (and over anything that's damaged, in things.ts)
 *  - around the crosshair: ammo, stored uses, and what's charging up (crosshair.ts)
 */
import type { Fighter } from '../sim/types.ts';
import { INK, type Ctx, type Pos } from './painter.ts';

const TAU = Math.PI * 2;
export const RING = 47; // radius of the kick ring

/** A piece of a circle around (0, 0). */
export function arc(ctx: Ctx, r: number, from: number, to: number, width: number, color: string, alpha = 1): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, from, to);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.stroke();
}

/**
 * The kick ring. They can kick: three thick arcs, turning slowly. They've used it: only a thin line is left, and it fills up
 * again from the front like a clock. `back` = seconds since it came back (it snaps shut), `dash` = 0..1 how far their dash is
 * back (only shown for yourself; 1 = there).
 */
export function drawKickRing(ctx: Ctx, f: Fighter, at: Pos, aim: number, color: string, clock: number, back: number, dash = 1): void {
  const wait = Math.min(1, f.kickCd / Math.max(0.01, f.vars.kickTotal || 1));
  const pop = Math.max(0, 1 - back / 0.35); // just came back
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.lineCap = 'butt';
  if (f.kickCd <= 0) {
    const r = RING + pop * 7;
    const turn = clock * 0.7;
    for (const [w, c, a] of [[10, INK, 0.45], [5.5, color, 1]] as const)
      for (let i = 0; i < 3; i++) arc(ctx, r, turn + (i * TAU) / 3 + 0.12, turn + ((i + 1) * TAU) / 3 - 0.12, w, c, a);
    arc(ctx, r - 8, 0, TAU, 1.2, color, 0.55);
    if (pop > 0) {
      arc(ctx, r, 0, TAU, 5.5, '#ffffff', pop);
      arc(ctx, RING + (1 - pop) * 34, 0, TAU, 2.5, color, pop);
    }
  } else {
    // Empty: a dashed line, and what's back of it already.
    ctx.setLineDash([3, 7]);
    arc(ctx, RING, 0, TAU, 2, INK, 0.45);
    ctx.setLineDash([]);
    const from = Math.PI / 2;
    const to = from + (1 - wait) * TAU;
    arc(ctx, RING, from, to, 5, INK, 0.35);
    arc(ctx, RING, from, to, 2.5, '#ffffff', 0.95);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.cos(to) * RING, Math.sin(to) * RING, 4, 0, TAU);
    ctx.fill();
  }
  if (dash < 1) {
    arc(ctx, RING - 8, Math.PI / 2 - 0.9, Math.PI / 2 + 0.9, 5, INK, 0.5);
    arc(ctx, RING - 8, Math.PI / 2 + 0.9 - 1.8 * dash, Math.PI / 2 + 0.9, 3, '#ffffff', 1);
  }
  // Stunned: how long that still lasts.
  const { stunTotal = 0, stunBig } = f.vars;
  if (f.stunT > 0 && f.stunT <= stunTotal && !(f.vars.fallT > 0)) {
    const left = (f.stunT / stunTotal) * Math.PI;
    arc(ctx, RING + 10, -Math.PI / 2 - left, -Math.PI / 2 + left, 7, INK, 0.5);
    arc(ctx, RING + 10, -Math.PI / 2 - left, -Math.PI / 2 + left, 3.5, stunBig ? '#ffd800' : '#ffffff');
  }
  // Which way they're aiming.
  ctx.rotate(aim);
  ctx.globalAlpha = 1;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(RING + 18, 0);
  ctx.lineTo(RING + 8, -6);
  ctx.lineTo(RING + 8, 6);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const WIDE = 74;
const HIGH = 7;
const LEAN = 5; // how far it leans over

/** A leaning bar from `a` to `b` (0..1). (0, 0) = the middle of its bottom edge. */
function piece(ctx: Ctx, a: number, b: number, color: string, alpha = 1, grow = 0): void {
  const [l, r] = [(a - 0.5) * WIDE - grow, (b - 0.5) * WIDE + grow];
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(l, grow);
  ctx.lineTo(l + LEAN, -HIGH - grow);
  ctx.lineTo(r + LEAN, -HIGH - grow);
  ctx.lineTo(r, grow);
  ctx.closePath();
  ctx.fill();
}

/** Health of a structure or a thing. (x, y) = the middle of its bottom edge. */
export function drawGauge(ctx: Ctx, x: number, y: number, fill: number, color: string): void {
  ctx.save();
  ctx.translate(x - LEAN / 2, y);
  ctx.scale(0.7, 0.75);
  piece(ctx, 0, 1, INK, 0.7, 3);
  piece(ctx, 0, 1, '#ffffff', 0.16);
  if (fill > 0) piece(ctx, 0, Math.min(1, fill), color);
  ctx.restore();
}

/**
 * Something you can count or fill, as part of a circle around the crosshair: `mid` = the angle of its middle, `half` = how
 * far it goes to both sides. `parts` = in how many pieces, `full` = how many of those are full (a fraction is fine).
 */
export function drawDial(ctx: Ctx, r: number, mid: number, half: number, parts: number, full: number, color: string): void {
  const step = (half * 2) / parts;
  const gap = parts > 1 ? Math.min(0.05, step * 0.2) : 0;
  arc(ctx, r, mid - half - 0.04, mid + half + 0.04, 9, INK, 0.55);
  for (let i = 0; i < parts; i++) {
    const from = mid - half + i * step + gap;
    const to = from + step - gap * 2;
    arc(ctx, r, from, to, 4, '#ffffff', 0.22);
    const k = Math.max(0, Math.min(1, full - i));
    if (k > 0) arc(ctx, r, from, from + (to - from) * k, 4.5, color);
  }
  ctx.globalAlpha = 1;
}

/** Health over their head, a notch at every 100. `was` = what they had a moment ago, `extra` = 0..1 of the horse's, if there is one. */
export function drawHealth(ctx: Ctx, f: Fighter, at: Pos, color: string, was: number, extra: number | null): void {
  const hp = Math.max(0, f.hp / f.maxHp);
  ctx.save();
  ctx.translate(at.x - LEAN / 2, at.y);
  piece(ctx, 0, 1, INK, 0.8, 2.5);
  piece(ctx, 0, 1, '#ffffff', 0.16);
  if (was > f.hp) piece(ctx, hp, Math.min(1, was / f.maxHp), '#ffffff');
  if (hp > 0) piece(ctx, 0, hp, color);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.8;
  ctx.beginPath();
  for (let n = 100; n < f.maxHp; n += 100) {
    const x = (n / f.maxHp - 0.5) * WIDE;
    ctx.moveTo(x, 0);
    ctx.lineTo(x + LEAN, -HIGH);
  }
  ctx.stroke();
  if (extra !== null) {
    ctx.translate(0, -12);
    piece(ctx, 0, 1, INK, 0.8, 2);
    piece(ctx, 0, Math.max(0, Math.min(1, extra)), '#ffffff');
  }
  ctx.restore();
}
