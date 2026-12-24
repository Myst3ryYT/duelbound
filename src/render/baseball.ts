/** Drawing the Slugger's extras: the glove, the ball in their hand, and the two curves they can pitch. */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { ART_PIXEL } from '../config/assets.ts';
import { curvePath } from '../sim/classes/slugger/curveball.ts';
import { getSprite, outlineOf, washed } from './sprites.ts';
import { snap, title } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const FLY_BACK = 0.12; // seconds the ball is seen flying back to the hand (looks only: you can pitch right away)

/** A picture with an outline, turned by `angle`. */
function stamp(ctx: Ctx, id: 'slugger_ball' | 'slugger_glove', x: number, y: number, angle: number, outline: string, white = false): void {
  const s = getSprite(id);
  const h = s.size * s.aspect;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(outlineOf(s.image, outline), -s.size / 2 - P, -h / 2 - P, s.size + P * 2, h + P * 2);
  ctx.drawImage(white ? washed(s.image, '#ffffff') : s.image, -s.size / 2, -h / 2, s.size, h);
  ctx.restore();
}

/** The glove held out in front, the area it catches things in, and how much it's going to throw back. */
export function drawGlove(ctx: Ctx, f: Fighter, x: number, y: number, angle: number, tuning: Tuning, clock: number, color: string, recoil: number): void {
  const g = tuning.slugger.glove;
  const v = f.vars;
  const throwing = v.gloveThrowT > 0;
  const reach = f.radius + g.range;
  const half = (g.arcDegrees * Math.PI) / 360;
  ctx.fillStyle = color;
  if (!throwing) {
    // The rim, and dashes being sucked in towards the glove
    const steps = Math.ceil((2 * half * reach) / (P * 2));
    for (let i = 0; i <= steps; i++) {
      const a = angle - half + (2 * half * i) / steps;
      ctx.fillRect(snap(x + Math.cos(a) * reach), snap(y + Math.sin(a) * reach), P, P);
    }
    for (let i = 0; i < 7; i++) {
      const a = angle - half + (2 * half * (i + 0.5)) / 7;
      const k = (clock * 2.2 + i * 0.37) % 1;
      const r = reach - k * (g.range - 18);
      for (let n = 0; n < 3; n++) ctx.fillRect(snap(x + Math.cos(a) * (r - n * P)), snap(y + Math.sin(a) * (r - n * P)), P, P);
    }
  }
  const out = 40 - recoil * 14 - (throwing ? 26 : 0); // pulled back before the throw
  stamp(ctx, 'slugger_glove', x + Math.cos(angle) * out, y + 6 + Math.sin(angle) * out, angle, color, throwing && Math.floor(clock * 20) % 2 === 0);
  if (v.gloveSum > 0) title(ctx, String(Math.round(v.gloveSum * g.giveBack)), x, y - 88, 24, throwing ? '#ffffff' : '#ff5fb0', 'center', '#0b0b0e');
}

/** The ball in their hand (or still on its way there). */
export function drawHeldBall(ctx: Ctx, f: Fighter, x: number, y: number, angle: number, color: string): void {
  const v = f.vars;
  const side = angle + 1.2; // the free hand
  const hx = x + Math.cos(side) * 30;
  const hy = y + 8 + Math.sin(side) * 26;
  const k = Math.min(1, v.handT / FLY_BACK);
  for (let i = k < 1 ? 4 : 0; i >= 0; i--) {
    const t = Math.max(0, k - i * 0.12);
    ctx.globalAlpha = i ? 0.5 / i : 1;
    stamp(ctx, 'slugger_ball', v.handX + (hx - v.handX) * t, v.handY + (hy - v.handY) * t, t * 9, color);
  }
  ctx.globalAlpha = 1;
}

/** Both curves, as faint dotted lines that meet at the crosshair: L = left click (blue), R = right click (pink). */
export function drawCurves(ctx: Ctx, from: Pos, aim: Pos, tuning: Tuning, clock: number): void {
  const c = tuning.slugger.curve;
  ctx.save();
  for (const side of [-1, 1] as const) {
    const p = curvePath(tuning, from, aim.x, aim.y, side);
    const color = side < 0 ? '#1d6fd0' : '#e0307e';
    let { x, y } = from;
    let a = p.angle;
    const steps = 120;
    const dt = p.time / steps;
    const every = Math.max(2, Math.round((P * 5) / (c.speed * dt)));
    const run = Math.floor(clock * 24) % every;
    ctx.fillStyle = color;
    for (let i = 0; i < steps; i++) {
      a += p.turn * dt;
      x += Math.cos(a) * c.speed * dt;
      y += Math.sin(a) * c.speed * dt;
      ctx.globalAlpha = 0.8 * Math.min(1, i / 25); // (fades in, away from the body)
      if (i % every === run) ctx.fillRect(x - P / 2, y - P / 2, P, P);
      if (i === steps / 2) {
        ctx.globalAlpha = 0.85;
        title(ctx, side < 0 ? 'L' : 'R', x, y - 26, 16, color, 'center');
        ctx.fillStyle = color;
      }
    }
  }
  ctx.restore();
}
