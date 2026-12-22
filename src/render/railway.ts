/**
 * Draws the Conductor's tracks and trains (the rules are in sim/classes/conductor/).
 * Tracks lie on the floor; trains thunder over everything.
 */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Zone } from '../sim/types.ts';
import { trackLength, trainOn, trainSpan } from '../sim/classes/conductor/train.ts';
import { getSprite, outlineOf, washed } from './sprites.ts';
import { glow } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;

/** Turn the canvas so the track runs to the right from (0, 0). */
function alongTrack(ctx: Ctx, z: Zone, draw: (length: number) => void): void {
  ctx.save();
  ctx.translate(z.x, z.y);
  ctx.rotate(Math.atan2((z.y2 ?? z.y) - z.y, (z.x2 ?? z.x) - z.x));
  draw(trackLength(z));
  ctx.restore();
}

export function drawTrack(ctx: Ctx, z: Zone, enemy: boolean, clock: number): void {
  const s = getSprite('track');
  const w = s.size;
  const h = s.size * s.aspect;
  const age = z.maxLife - z.life;
  if (z.life < 2 && !trainOn(z) && Math.floor(z.life * 8) % 2) return; // blinks before it disappears
  alongTrack(ctx, z, (len) => {
    const laid = Math.min(len, age * 4200); // it unrolls when laid
    const img = enemy ? washed(s.image, 'rgba(230,40,50,0.28)') : s.image;
    for (let x = 0; x < laid; x += w) ctx.drawImage(img, x, -h / 2, w, h);
    const v = z.vars;
    if (v && trainOn(z) && v.warnT > 0) {
      // Danger! Flashing rails, with arrows running the way the train will go.
      const on = Math.floor(clock * 12) % 2 === 0;
      ctx.globalAlpha = on ? 0.45 : 0.22;
      ctx.fillStyle = enemy ? '#ff3a3a' : '#ffb347';
      ctx.fillRect(0, -h / 2 - P, len, h + P * 2);
      ctx.globalAlpha = 1;
      ctx.fillStyle = enemy ? '#ffb0a0' : '#fff0b0';
      for (let x = ((clock * 900) % 128) - 128; x < len; x += 128)
        for (let i = 0; i < 5; i++) {
          ctx.fillRect(x + i * P, -20 + i * P, P * 2, P);
          ctx.fillRect(x + i * P, 16 - i * P, P * 2, P);
        }
    } else {
      // Small arrows between the rails show which way a train would come.
      ctx.fillStyle = enemy ? '#c8484a' : '#d8a860';
      for (let x = 60; x < laid; x += 192)
        for (let i = 0; i < 3; i++) {
          ctx.fillRect(x + i * P, -8 + i * P, P, P);
          ctx.fillRect(x + i * P, 8 - i * P, P, P);
        }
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
      ctx.drawImage(outlineOf(s.image, enemy ? '#ff3a3a' : '#140c14'), x - P, -h / 2 - P + sway, s.size + P * 2, h + P * 2);
      ctx.drawImage(s.image, x, -h / 2 + sway, s.size, h);
    };
    const nose = x;
    piece(engine);
    while (nose - x + car.size <= tuning.conductor.train.length + car.size / 2) piece(car);
    glow(ctx, nose + 30, 0, 130, '#ffd070', 0.5); // headlamp
  });
}
