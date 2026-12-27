/** Drawing the Boxer's extras: his punches, the haymaker winding up, and the ring. (Rules: sim/classes/boxer/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, Projectile, Zone } from '../sim/types.ts';
import { PUNCHES } from '../sim/classes/boxer/jab.ts';
import { ropes } from '../sim/classes/boxer/ring.ts';
import { getSprite } from './sprites.ts';
import { pixelRing, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';
const [SKIN, SKIN_DARK] = ['#a8683c', '#7c4428'];

/** A glove at the end of his arm, `reach` away from him in direction `a`. */
function glove(ctx: Ctx, at: Pos, a: number, reach: number, scale = 1): void {
  const x = at.x + Math.cos(a) * reach;
  const y = at.y + 6 + Math.sin(a) * reach;
  for (const [c, w] of [[INK, 5], [SKIN_DARK, 3], [SKIN, 2]] as const) {
    ctx.fillStyle = c;
    for (let d = 16; d < reach - 8; d += P) ctx.fillRect(snap(at.x + Math.cos(a) * d) - (w * P) / 2, snap(at.y + 6 + Math.sin(a) * d) - (w * P) / 2, w * P, w * P);
  }
  const s = getSprite('boxer_glove');
  const w = s.size * scale;
  const h = w * s.aspect;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  if (Math.cos(a) < 0) ctx.scale(1, -1);
  ctx.drawImage(s.image, -w / 2, -h / 2, w, h);
  ctx.restore();
}

/** His fists, over the fighter. */
export function drawBoxer(ctx: Ctx, f: Fighter, at: Pos, aim: number, tuning: Tuning, clock: number, color: string): void {
  const v = f.vars;
  const b = tuning.boxer;
  if (v.hayT > 0) {
    // Drawn back behind him; the longer, the more it shakes. Full power: a ring around him.
    const k = Math.min(1, v.hayT / b.haymaker.fullTime);
    const shake = k >= 1 ? Math.sin(clock * 70) * 3 : 0;
    const back = aim + Math.PI - 0.7 * Math.sign(Math.cos(aim) || 1);
    glove(ctx, { x: at.x + shake, y: at.y }, back, 26 + k * 20);
    if (k >= 1) pixelRing(ctx, at.x, at.y, f.radius + 22 + (Math.floor(clock * 16) % 2) * P, color, 1, 3);
    return;
  }
  if (v.hayAnimT > 0) {
    // Round it comes: from the side to straight ahead, with a thick streak behind it.
    const k = 1 - v.hayAnimT / Math.max(0.01, b.haymaker.swingTime);
    const dir = Math.cos(v.hayA) < 0 ? -1 : 1;
    const now = v.hayA - dir * 1.5 * (1 - Math.min(1, k * 2.2));
    const reach = f.radius + b.haymaker.range - 18;
    for (let i = 0; i < 60; i++) {
      const c = now - dir * i * 0.024;
      ctx.fillStyle = i < 12 ? '#ffffff' : color;
      const thick = Math.round((1 - i / 60) * 9 * (1 - k * 0.6));
      for (let r = 0; r < thick; r++) ctx.fillRect(snap(at.x + Math.cos(c) * (reach - r * P)), snap(at.y + 6 + Math.sin(c) * (reach - r * P)), P, P);
    }
    glove(ctx, at, now, reach);
    return;
  }
  if (v.jabT > 0) {
    const k = 1 - v.jabT / Math.max(0.01, b.punch.swingTime);
    const out = Math.sin(Math.min(1, 0.25 + k * 0.9) * Math.PI); // out and back
    const { hand, way } = PUNCHES[v.jabKind ?? 0];
    const full = f.radius + b.punch.range;
    if (way === 'straight') {
      const a = v.jabA + hand * 0.16;
      const reach = 26 + out * (full - 40);
      if (out > 0.5) {
        ctx.fillStyle = color;
        for (const w of [-9, 0, 9]) for (let d = reach * 0.45; d < reach - 26; d += P * 2) ctx.fillRect(snap(at.x + Math.cos(a) * d - Math.sin(a) * w), snap(at.y + 6 + Math.sin(a) * d + Math.cos(a) * w), P, P);
      }
      glove(ctx, at, a, reach);
      return;
    }
    // A hook comes round from its own side. An uppercut comes from below and goes up past them.
    const swing = Math.min(1, k * 1.7);
    const turn = hand * 1.25 * (1 - swing) - hand * 0.25 * swing;
    const reach = full - 22;
    const lift = way === 'upper' ? 34 - swing * 62 : 0;
    const from = { x: at.x, y: at.y + lift };
    for (let i = 0; i < 44; i++) {
      const c = v.jabA + turn + hand * i * 0.028 * swing;
      const up = way === 'upper' ? i * 1.3 * swing : 0;
      ctx.fillStyle = i < 10 ? '#ffffff' : color;
      const thick = Math.round((1 - i / 44) * 7 * (1 - k * 0.6));
      for (let r = 0; r < thick; r++) ctx.fillRect(snap(from.x + Math.cos(c) * (reach - r * P)), snap(from.y + up + 6 + Math.sin(c) * (reach - r * P)), P, P);
    }
    glove(ctx, from, v.jabA + turn, reach, 1.25);
  }
}

/** The spring between him and the glove he shot: a zigzag that gets longer. */
export function drawSpring(ctx: Ctx, p: Projectile, at: Pos, from: Pos | undefined, color: string): void {
  if (!from) return;
  const dx = at.x - from.x;
  const dy = at.y - from.y;
  const len = Math.hypot(dx, dy);
  if (len < 40 || len > 700) return; // (someone sent it back)
  const [ux, uy] = [dx / len, dy / len];
  const turns = 9;
  for (const [c, w] of [[INK, 3], [color, 1]] as const) {
    ctx.fillStyle = c;
    for (let d = 24; d < len - p.radius; d += P) {
      const t = ((d / len) * turns) % 1;
      const side = (t < 0.5 ? t * 4 - 1 : 3 - t * 4) * 11;
      ctx.fillRect(snap(from.x + ux * d - uy * side) - (w * P) / 2, snap(from.y + uy * d + ux * side) - (w * P) / 2, w * P, w * P);
    }
  }
}

/** Someone caught in a ring: a padlock over their head. They can't use anything. */
export function drawLocked(ctx: Ctx, f: Fighter, at: Pos, clock: number): void {
  if (!f.vars.silenced) return;
  const x = snap(at.x);
  const y = snap(at.y - 74 + Math.sin(clock * 5) * 3);
  const box = (c: string, l: number, t: number, w: number, h: number) => {
    ctx.fillStyle = c;
    ctx.fillRect(x + l * P, y + t * P, w * P, h * P);
  };
  box(INK, -4, -5, 8, 5);
  box('#d0cec6', -3, -4, 6, 4);
  box(INK, -1, -2, 2, 2);
  box(INK, -5, -1, 10, 8);
  box('#ffd34d', -4, 0, 8, 6);
  box(INK, -1, 2, 2, 2);
}

/** How far the ropes are stretched outwards at this spot: they wobble where someone just hit them. */
function twang(z: Zone, x: number, y: number): number {
  const { hitX = 0, hitY = 0, hitAge = -9, age = 0 } = z.vars ?? {};
  const t = age - hitAge;
  if (t < 0 || t > 0.8) return 0;
  const d = Math.hypot(x - hitX, y - hitY);
  return 26 * Math.exp(-t * 5 - (d / 90) ** 2) * Math.cos(t * 38);
}

const LIFTS = [34, 23, 12]; // how high the three ropes hang
const ROPES = ['#ffffff', '#16c7c0', '#ffffff'];

/** One side: three ropes from (x1, y1) to (x2, y2). (ox, oy) points out of the ring. */
function side(ctx: Ctx, z: Zone, x1: number, y1: number, x2: number, y2: number, ox: number, oy: number): void {
  const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / P);
  LIFTS.forEach((lift, i) => {
    // Seen from above, the side ropes lie next to each other instead of above each other.
    const [sx, sy] = ox ? [ox * (i - 1) * 7, -22] : [0, -lift];
    for (const [c, w] of [[INK, 3], [ROPES[i], 1]] as const) {
      ctx.fillStyle = c;
      for (let k = 0; k <= n; k++) {
        const x = x1 + ((x2 - x1) * k) / n;
        const y = y1 + ((y2 - y1) * k) / n;
        const out = twang(z, x, y);
        ctx.fillRect(snap(x + sx + ox * out) - (w * P) / 2, snap(y + sy + oy * out) - (w * P) / 2, w * P, w * P);
      }
    }
  });
}

/** A corner: a post with a pad on it, in the Boxer's team colour. */
function post(ctx: Ctx, x: number, y: number, color: string): void {
  const [cx, cy] = [snap(x), snap(y)];
  ctx.fillStyle = INK;
  ctx.fillRect(cx - P * 4, cy - P * 15, P * 8, P * 17);
  ctx.fillStyle = color;
  ctx.fillRect(cx - P * 3, cy - P * 14, P * 6, P * 13);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(cx - P * 3, cy - P * 14, P * 6, P);
  ctx.fillRect(cx + P, cy - P * 12, P, P * 9);
}

/** The canvas and the ropes at the back and the sides. Drawn under the fighters. */
export function drawRing(ctx: Ctx, z: Zone, tuning: Tuning, color: string): void {
  if (z.vars?.broke) return drawBroken(ctx, z, tuning, color);
  const { l, t, r, b, done } = ropes(z, tuning);
  if (r - l < P * 4) return;
  ctx.fillStyle = 'rgba(244,241,232,0.42)';
  ctx.fillRect(snap(l), snap(t), snap(r - l), snap(b - t));
  ctx.strokeStyle = color;
  ctx.lineWidth = P;
  ctx.globalAlpha = 0.5;
  ctx.strokeRect(snap(l + 30) + P / 2, snap(t + 30) + P / 2, Math.max(0, snap(r - l - 60)), Math.max(0, snap(b - t - 60)));
  ctx.globalAlpha = fading(z) ? 0.35 : done ? 1 : 0.7;
  side(ctx, z, l, t, r, t, 0, -1);
  side(ctx, z, l, t, l, b, -1, 0);
  side(ctx, z, r, t, r, b, 1, 0);
  post(ctx, l, t, color);
  post(ctx, r, t, color);
  ctx.globalAlpha = 1;
}

/** The ropes in front, over the fighters. */
export function drawRingFront(ctx: Ctx, z: Zone, tuning: Tuning, color: string): void {
  if (z.vars?.broke) return;
  const { l, r, b, done } = ropes(z, tuning);
  if (r - l < P * 4) return;
  ctx.globalAlpha = fading(z) ? 0.35 : done ? 1 : 0.7;
  side(ctx, z, l, b, r, b, 0, 1);
  post(ctx, l, b, color);
  post(ctx, r, b, color);
  ctx.globalAlpha = 1;
}

/** Nobody was in it: the posts tip over and the ropes fall down. */
function drawBroken(ctx: Ctx, z: Zone, tuning: Tuning, color: string): void {
  const { l, t, r, b } = ropes(z, tuning);
  const k = 1 - z.life / 0.5;
  ctx.globalAlpha = 1 - k;
  for (const [x, y, s] of [[l, t, -1], [r, t, 1], [l, b, -1], [r, b, 1]]) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(s * k * 1.5);
    post(ctx, 0, 0, color);
    ctx.restore();
  }
  for (const [x1, y1, x2, y2] of [[l, t, r, t], [l, b, r, b], [l, t, l, b], [r, t, r, b]])
    for (let i = 0; i <= 1; i += 0.012) {
      const n = Math.sin(i * 40 + x1 + y1);
      ctx.fillStyle = n > 0 ? '#ffffff' : color;
      ctx.fillRect(snap(x1 + (x2 - x1) * i + n * 30 * k), snap(y1 + (y2 - y1) * i - 20 * (1 - k) + Math.sin(i * 23) * 24 * k), P * 2, P);
    }
  ctx.globalAlpha = 1;
}

/** Nearly over: it blinks. */
const fading = (z: Zone): boolean => z.life < 1 && Math.floor(z.life * 10) % 2 === 1;
