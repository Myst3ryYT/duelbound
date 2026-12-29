/** Drawing the Shifter's extras: fists, shockwave, the leap, bites, and coils. (Rules: sim/classes/shifter/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, Zone } from '../sim/types.ts';
import { getSprite, type Sprite } from './sprites.ts';
import { pixelRing, snap } from './pixels.ts';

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

/** On the floor: where a leap is going to land, and what a clap would reach. */
export function drawShifterFloor(ctx: Ctx, f: Fighter, at: Pos, aim: Pos | null, tuning: Tuning, color: string, clock: number): void {
  const v = f.vars;
  const g = tuning.shifter.gorilla;
  if (v.leapT > 0) {
    const k = 1 - v.leapT / Math.max(0.01, g.leap.time);
    pixelRing(ctx, v.leapX, v.leapY, g.leap.radius, color, 2, Math.floor(clock * 12) % 2 ? 0 : 2);
    pixelRing(ctx, v.leapX, v.leapY, g.leap.radius * k, color, 1);
  }
  if (v.clapT > 0) {
    const angle = aim ? Math.atan2(aim.y - at.y, aim.x - at.x) : f.aimAngle;
    const half = (g.clap.arcDegrees * Math.PI) / 360;
    const k = Math.min(1, v.clapT / g.clap.windup);
    ctx.fillStyle = color;
    ctx.globalAlpha = k >= 1 ? 0.5 + 0.25 * (Math.floor(clock * 12) % 2) : 0.4;
    // Two edges, and rings that fill the space between them as his arms go up.
    for (let r = f.radius + 12; r < g.clap.range; r += P * 3)
      for (const side of [-1, 1]) ctx.fillRect(snap(at.x + Math.cos(angle + half * side) * r), snap(at.y + Math.sin(angle + half * side) * r), P, P);
    for (let r = 90; r <= g.clap.range * k; r += 90)
      for (let a = -half; a <= half; a += (P * 3) / r) ctx.fillRect(snap(at.x + Math.cos(angle + a) * r), snap(at.y + Math.sin(angle + a) * r), P, P);
    ctx.globalAlpha = 1;
  }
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

/** The Cobra under the floor: a crack runs along above him, and a ring shows where he comes up. */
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
  const r = tuning.shifter.cobra.coil.digRadius;
  pixelRing(ctx, v.digX, v.digY, r, color, 2, Math.floor(clock * 14) % 2 ? 0 : 2);
  pixelRing(ctx, v.digX, v.digY, r * k, color, 1);
}

/** Fists and fangs, over the fighter. */
export function drawShifter(ctx: Ctx, f: Fighter, at: Pos, aim: number, tuning: Tuning, clock: number, color: string): void {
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
    if (k > 0) {
      ctx.fillStyle = color;
      for (let r = reach * 0.55; r <= reach; r += P)
        for (let b = 0; b < half * 1.5 * (1 - k) + 0.1; b += P / r) {
          const c = now - dir * b;
          if (Math.abs(c - a) <= half && b / (half * 1.5) < (r / reach - 0.5) * 2) ctx.fillRect(snap(at.x + Math.cos(c) * r), snap(at.y + Math.sin(c) * r), P, P);
        }
    }
    turned(ctx, getSprite('shifter_fist'), at.x + Math.cos(now) * (v.punchT > 0 ? 40 : reach - 26), at.y + 6 + Math.sin(now) * (v.punchT > 0 ? 40 : reach - 26), now);
  }
  if (v.clapT > 0) {
    // Both fists going up, further apart the longer he holds. Ready: they shake.
    const k = Math.min(1, v.clapT / g.clap.windup);
    const shake = k >= 1 ? Math.sin(clock * 60) * 3 : 0;
    for (const s of [-1, 1]) turned(ctx, getSprite('shifter_fist'), at.x + s * (30 + k * 12) + shake, at.y - k * 34, -Math.PI / 2 + s * 0.5 * k);
    if (k >= 1) pixelRing(ctx, at.x, at.y, f.radius + 34 + (Math.floor(clock * 16) % 2) * P, color, 1, 3);
  }
  const jump = tuning.shifter.cobra.coil.distance / tuning.shifter.cobra.coil.speed;
  if (v.coilT > jump) {
    // About to spring: the head goes back, jaws open, and the body curls up under it.
    const k = 1 - (v.coilT - jump) / tuning.shifter.cobra.coil.windup;
    for (let i = 0; i < 3; i++) pixelRing(ctx, at.x, at.y + 30 - i * 8, 30 - i * 6 - k * 6, i % 2 ? '#6fd05a' : '#2f9a4c', 2);
    turned(ctx, getSprite('shifter_fangs'), at.x + Math.cos(aim) * (34 - k * 22), at.y - 10 + Math.sin(aim) * (34 - k * 22), aim);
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
    for (let row = 0; row < 3; row++)
      for (let i = -8; i <= 8; i++) {
        const y = snap(at.y - 8 + row * 15 + Math.sqrt(64 - i * i) * 0.9 - i * 0.5);
        ctx.fillStyle = INK;
        ctx.fillRect(snap(at.x + i * P) - P, y - P, P * 3, P * 5);
      }
  if (f.vars.coiledT > 0)
    for (let row = 0; row < 3; row++)
      for (let i = -8; i <= 8; i++) {
        const y = snap(at.y - 8 + row * 15 + Math.sqrt(64 - i * i) * 0.9 - i * 0.5);
        ctx.fillStyle = '#6fd05a';
        ctx.fillRect(snap(at.x + i * P), y, P, P);
        ctx.fillStyle = (i + row) % 4 ? '#2f9a4c' : '#b8f078';
        ctx.fillRect(snap(at.x + i * P), y + P, P, P * 2);
      }
  if (f.vars.venomT > 0) {
    ctx.fillStyle = '#9be84a';
    for (let i = 0; i < 4; i++) {
      const t = (clock * 1.4 + i * 0.27) % 1;
      ctx.fillRect(snap(at.x + (i - 1.5) * 15), snap(at.y - 24 + t * 54), P, P * (t < 0.6 ? 2 : 1));
    }
  }
}
