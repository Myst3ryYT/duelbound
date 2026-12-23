/**
 * Draws the Conductor's tracks and trains (the rules are in sim/classes/conductor/).
 * Tracks lie on the floor; trains thunder over everything.
 */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Zone } from '../sim/types.ts';
import { trackLength, trainOn, trainSpan } from '../sim/classes/conductor/train.ts';
import { getSprite, outlineOf } from './sprites.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;

/** A line across the arena: a track, or the preview of one. */
type Line = { x: number; y: number; x2?: number; y2?: number };

/** Turn the canvas so the track runs to the right from (0, 0). */
function alongTrack(ctx: Ctx, z: Line, draw: (length: number) => void): void {
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(Math.atan2((z.y2 ?? z.y) - z.y, (z.x2 ?? z.x) - z.x));
  draw(Math.hypot((z.x2 ?? z.x) - z.x, (z.y2 ?? z.y) - z.y));
  ctx.restore();
}

/** Little arrows along the rails: which way the train goes. */
function arrows(ctx: Ctx, from: number, to: number, gap: number, size: number): void {
  for (let x = from; x < to; x += gap)
    for (let i = 0; i < size; i++) {
      ctx.fillRect(x + i * P, (i - size) * P + P / 2, P, P);
      ctx.fillRect(x + i * P, (size - i) * P - P / 2, P, P);
    }
}

/** Thin rails with a few sleepers: easy to follow, without covering up the fight. */
export function drawRails(ctx: Ctx, line: Line, color: string, alpha: number, upTo = Infinity): void {
  alongTrack(ctx, line, (len) => {
    const end = Math.min(len, upTo);
    ctx.globalAlpha = alpha * 0.45;
    ctx.fillStyle = '#0b0b0e';
    for (let x = P * 2; x < end; x += P * 9) ctx.fillRect(x, -P * 5, P, P * 10);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, -P * 4, end, P);
    ctx.fillRect(0, P * 3, end, P);
    arrows(ctx, P * 12, end, P * 54, 2);
    ctx.globalAlpha = 1;
  });
}

export function drawTrack(ctx: Ctx, z: Zone, tuning: Tuning, enemy: boolean, clock: number): void {
  const age = z.maxLife - z.life;
  if (z.life < 2 && !trainOn(z) && Math.floor(z.life * 8) % 2) return; // blinks before it disappears
  const color = enemy ? '#ff2a1a' : '#2446cc';
  drawRails(ctx, z, color, 0.8, (age / tuning.build.time) * trackLength(z)); // it unrolls when laid
  if (!z.vars || !trainOn(z) || z.vars.warnT <= 0) return;
  // Danger! A train is coming: hazard lines mark exactly how wide it will hit.
  alongTrack(ctx, z, (len) => {
    const w = snapTo(tuning.conductor.train.halfWidth);
    ctx.globalAlpha = Math.floor(clock * 10) % 2 ? 0.95 : 0.55;
    ctx.fillStyle = color;
    for (let x = ((clock * 700) % (P * 10)) - P * 10; x < len; x += P * 10) {
      ctx.fillRect(x, -w - P, P * 6, P * 2);
      ctx.fillRect(x, w - P, P * 6, P * 2);
    }
    ctx.fillStyle = '#0b0b0e';
    arrows(ctx, ((clock * 900) % (P * 40)) - P * 40, len, P * 40, 5);
    ctx.globalAlpha = 1;
  });
}

const snapTo = (v: number) => Math.round(v / P) * P;

/** Where a running train's nose is (null if there's no train on this track right now). */
export function trainNose(z: Zone, tuning: Tuning): { x: number; y: number; angle: number } | null {
  const s = trainSpan(z, tuning);
  if (!s || z.vars!.head > trackLength(z)) return null;
  return { x: s.bx, y: s.by, angle: Math.atan2((z.y2 ?? z.y) - z.y, (z.x2 ?? z.x) - z.x) };
}

export function drawTrain(ctx: Ctx, z: Zone, tuning: Tuning, enemy: boolean): void {
  if (!trainSpan(z, tuning)) return;
  const engine = getSprite('train_engine');
  const car = getSprite('train_car');
  const sway = Math.round(Math.sin(z.vars!.head / 30)) * 2;
  alongTrack(ctx, z, () => {
    let x = z.vars!.head;
    const piece = (s: typeof engine) => {
      const h = s.size * s.aspect;
      x -= s.size;
      ctx.fillStyle = 'rgba(16,8,18,0.4)';
      ctx.fillRect(x + 8, -h / 2 + 16, s.size - 8, h); // shadow
      ctx.drawImage(outlineOf(s.image, enemy ? '#ff2a1a' : '#0b0b0e'), x - P, -h / 2 - P + sway, s.size + P * 2, h + P * 2);
      ctx.drawImage(s.image, x, -h / 2 + sway, s.size, h);
    };
    const nose = x;
    piece(engine);
    while (nose - x + car.size <= tuning.conductor.train.length + car.size / 2) piece(car);
  });
}
