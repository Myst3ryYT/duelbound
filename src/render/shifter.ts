/** Drawing the Shifter's extras: fists, shockwave, the leap, bites, and coils. (Rules: sim/classes/shifter/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, Zone } from '../sim/types.ts';
import { getSprite, type Sprite } from './sprites.ts';
import { keep, pixelDisc, pixelRing, slash, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';

/** A picture facing right, turned to `angle` and never upside down. */
function turned(ctx: Ctx, s: Sprite, x: number, y: number, angle: number): void {
  const h = s.size * s.aspect;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  if (Math.cos(angle) < 0) ctx.scale(1, -1);
  ctx.drawImage(s.image, -s.size / 2, -h / 2, s.size, h);
  ctx.restore();
}

/** How high up he is, in the middle of a leap. */
export function leapHeight(f: Fighter, tuning: Tuning): number {
  const l = tuning.shifter.gorilla.leap;
  return f.vars.leapT > 0 ? Math.sin(Math.PI * (1 - f.vars.leapT / Math.max(0.01, l.time))) * l.height : 0;
}

/** Something heavy is about to come down (or up) here: its shadow, darker and wider the closer it gets. `k` = 0..1. */
export function drawImpactShadow(ctx: Ctx, x: number, y: number, radius: number, k: number): void {
  const r = snap(radius * (0.35 + 0.65 * k));
  keep(ctx, `impact ${r}`, x, y, r + P, (g) => pixelDisc(g, 0, 0, r, r * 0.8, `rgba(11,11,14,${0.14 + 0.24 * k})`));
}

/** The shockwave rolling out: a thick front with thinner ones behind it, broken up like cracks. */
export function drawWave(ctx: Ctx, z: Zone, tuning: Tuning, color: string): void {
  const c = tuning.shifter.gorilla.clap;
  const { r = 0, angle = 0 } = z.vars ?? {};
  const half = (c.arcDegrees * Math.PI) / 360;
  const fade = 1 - r / c.range;
  for (const [back, thick, col] of [[0, 4, color], [10, 2, '#ffffff'], [34, 2, color], [62, 1, color]] as const) {
    const at = r - back;
    if (at < 20) continue;
    ctx.fillStyle = col;
    ctx.globalAlpha = Math.min(1, 0.3 + fade * 1.2);
    for (let a = -half; a <= half; a += P / at) {
      const jag = Math.sin(a * 23 + z.id) * 7 + Math.sin(a * 57) * 4;
      if (back && Math.sin(a * 31 + back) > 0.35) continue; // gaps
      for (let i = 0; i < thick; i++) ctx.fillRect(snap(z.x + Math.cos(angle + a) * (at + jag - i * P)), snap(z.y + Math.sin(angle + a) * (at + jag - i * P)), P, P);
    }
  }
  ctx.globalAlpha = 1;
}

/** The hole the Gorilla's leap left: broken floor around a dark middle. */
export function drawHole(ctx: Ctx, z: Zone, color: string, clock: number): void {
  const blink = z.life < 1.2 && Math.floor(z.life * 8) % 2 === 1;
  const r = z.radius * 0.72;
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + z.id;
    const n = Math.sin(i * 47 + z.id);
    for (let d = r; d < r + 22 + n * 16; d += P) {
      ctx.fillStyle = 'rgba(11,11,14,0.75)';
      ctx.fillRect(snap(z.x + Math.cos(a + Math.sin(d * 0.2) * 0.08) * d), snap(z.y + Math.sin(a + Math.sin(d * 0.2) * 0.08) * d * 0.8), P, P);
    }
    ctx.fillStyle = i % 2 ? '#9fa1a0' : '#6e7070';
    ctx.fillRect(snap(z.x + Math.cos(a) * (r + 4)) - P * 2, snap(z.y + Math.sin(a) * (r + 4) * 0.8) - P, P * (3 + (i % 3)), P * 3);
  }
  for (let y = -r; y <= r; y += P) {
    const w = Math.sqrt(Math.max(0, r * r - y * y));
    ctx.fillStyle = y < -r * 0.55 ? '#2a2a32' : INK;
    ctx.fillRect(snap(z.x - w), snap(z.y + y * 0.8), snap(w * 2), P);
  }
  if (!blink) pixelRing(ctx, z.x, z.y, z.radius + 6 + Math.sin(clock * 5) * 3, color, 1, 3);
}

/** The Cobra under the floor: a crack runs along above him, and the floor goes dark where he comes up. */
export function drawDigging(ctx: Ctx, f: Fighter, at: Pos, tuning: Tuning, clock: number, color: string): void {
  const v = f.vars;
  const len = Math.hypot(at.x - v.digX0, at.y - v.digY0) || 1;
  const [ux, uy] = [(at.x - v.digX0) / len, (at.y - v.digY0) / len];
  for (let d = 0; d < len; d += P) {
    const jag = Math.sin(d * 0.13) * 8 + Math.sin(d * 0.31) * 4;
    ctx.fillStyle = INK;
    ctx.fillRect(snap(v.digX0 + ux * d - uy * jag) - P, snap(v.digY0 + uy * d + ux * jag) - P, P * 3, P * 3);
  }
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + Math.floor(clock * 20);
    ctx.fillStyle = ['#9fa1a0', '#6e7070', '#cfd1cf'][i % 3];
    ctx.fillRect(snap(at.x + Math.cos(a) * (10 + i * 2)), snap(at.y - Math.abs(Math.sin(a * 3)) * 20 + 6), P * 2, P * 2);
  }
  const k = 1 - v.digT / Math.max(0.01, v.digTime);
  drawImpactShadow(ctx, v.digX, v.digY, tuning.shifter.cobra.coil.digRadius, k);
  ctx.fillStyle = color;
  for (let i = 0; i < 5; i++) ctx.fillRect(snap(v.digX + Math.cos(i * 2.5) * 40 * k), snap(v.digY + Math.sin(i * 2.5) * 32 * k), P * 2, P);
}

/** Fists and fangs, over the fighter. */
export function drawShifter(ctx: Ctx, f: Fighter, at: Pos, aim: number, tuning: Tuning, color: string): void {
  const v = f.vars;
  const g = tuning.shifter.gorilla;
  if (v.punchT > 0 || v.swipeT > 0) {
    // One big fist sweeping round, left and right in turns.
    const k = v.punchT > 0 ? 0 : 1 - v.swipeT / Math.max(0.01, g.swing.swingTime);
    const a = v.punchT > 0 ? aim : v.swipeA;
    const half = (g.swing.arcDegrees * Math.PI) / 360;
    const dir = v.side ? 1 : -1;
    const now = a - dir * half + dir * 2 * half * Math.min(1, k * 1.5);
    const reach = f.radius + g.swing.range;
    if (k > 0) slash(ctx, at.x, at.y, reach, a, half, k, color, dir);
    turned(ctx, getSprite('shifter_fist'), at.x + Math.cos(now) * (v.punchT > 0 ? 40 : reach - 26), at.y + 6 + Math.sin(now) * (v.punchT > 0 ? 40 : reach - 26), now);
  }
  if (v.biteT > 0) {
    const k = 1 - v.biteT / Math.max(0.01, tuning.shifter.cobra.bite.biteTime);
    const r = 30 + Math.sin(Math.min(1, k * 1.3) * Math.PI) * tuning.shifter.cobra.bite.range * 0.8;
    // His neck, stretched out to the head.
    for (const [c, w] of [[INK, 5], ['#2f9a4c', 3]] as const) {
      ctx.fillStyle = c;
      for (let d = 14; d < r; d += P) ctx.fillRect(snap(at.x + Math.cos(v.biteA) * d) - (w * P) / 2, snap(at.y - 6 + Math.sin(v.biteA) * d) - (w * P) / 2, w * P, w * P);
    }
    turned(ctx, getSprite('shifter_fangs'), at.x + Math.cos(v.biteA) * (r + 14), at.y - 6 + Math.sin(v.biteA) * (r + 14), v.biteA);
  }
}

/** On whoever the Cobra got: coils around them, and venom dripping. */
export function drawBitten(ctx: Ctx, f: Fighter, at: Pos, clock: number): void {
  if (f.vars.coiledT > 0)
    keep(ctx, 'coils', at.x, at.y + 12, 45, (g) => {
      for (const ink of [true, false])
        for (let row = 0; row < 3; row++)
          for (let i = -8; i <= 8; i++) {
            const [x, y] = [i * P, snap(-20 + row * 15 + Math.sqrt(64 - i * i) * 0.9 - i * 0.5)];
            g.fillStyle = ink ? INK : '#6fd05a';
            g.fillRect(ink ? x - P : x, ink ? y - P : y, ink ? P * 3 : P, ink ? P * 5 : P);
            if (ink) continue;
            g.fillStyle = (i + row) % 4 ? '#2f9a4c' : '#b8f078';
            g.fillRect(x, y + P, P, P * 2);
          }
    });
  if (f.vars.venomT > 0) {
    ctx.fillStyle = '#9be84a';
    for (let i = 0; i < 4; i++) {
      const t = (clock * 1.4 + i * 0.27) % 1;
      ctx.fillRect(snap(at.x + (i - 1.5) * 15), snap(at.y - 24 + t * 54), P, P * (t < 0.6 ? 2 : 1));
    }
  }
}
