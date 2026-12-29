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
    for (let x = P * 3; x < end; x += P * 12) ctx.fillRect(x, -P * 6, P, P * 13);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, -P * 5, end, P);
    ctx.fillRect(0, P * 5, end, P);
    arrows(ctx, P * 16, end, P * 72, 3);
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
    for (let x = ((clock * 700) % (P * 13)) - P * 13; x < len; x += P * 13) {
      ctx.fillRect(x, -w - P, P * 8, P * 2);
      ctx.fillRect(x, w - P, P * 8, P * 2);
    }
    ctx.fillStyle = '#0b0b0e';
    arrows(ctx, ((clock * 900) % (P * 53)) - P * 53, len, P * 53, 7);
    ctx.globalAlpha = 1;
  });
}

const snapTo = (v: number) => Math.round(v / P) * P;

/** The Conductor dashed across: sparks racing down the rails both ways. */
export function drawSparks(ctx: Ctx, z: Zone, clock: number): void {
  const { sparkX = 0, sparkAt = 0 } = z.vars ?? {};
  alongTrack(ctx, z, (len) => {
    for (const way of [-1, 1])
      for (let i = 0; i < 26; i++) {
        const x = sparkAt + way * (sparkX - i * P * 2);
        if (x < 0 || x > len || i * P * 2 > sparkX) continue;
        const zig = Math.round(Math.sin(i * 2.1 + clock * 60) * (3 - i / 10)) * P;
        const w = i < 5 ? P * 3 : i < 14 ? P * 2 : P;
        for (const rail of [-P * 5, P * 5]) {
          ctx.fillStyle = i < 5 ? '#ffffff' : i % 3 ? '#ffd34d' : '#ff8a00';
          ctx.fillRect(snapTo(x), rail + zig - P, w, w);
        }
        if (i < 5) ctx.fillRect(snapTo(x), -P * 4, P, P * 9); // an arc from rail to rail at the front
      }
  });
}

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
