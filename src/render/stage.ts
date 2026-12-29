/** Drawing the arena's own things: pits, pillars and the marks before them (rules: sim/stage.ts), the block (sim/block.ts), and the arrows to whoever is off screen. */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, Placeable, Zone } from '../sim/types.ts';
import { isOpen, PIT } from '../sim/stage.ts';
import { pixelBar, pixelDisc, pixelRing, snap, text } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';
const WARN = '#ffd000';

/** A pit, a pit that's about to open, or the mark where a pillar will come up. */
export function drawStageZone(ctx: Ctx, z: Zone, tuning: Tuning, clock: number): void {
  if (!isOpen(z)) {
    // The mark: hazard stripes around the spot, and it fills up from the middle until it happens.
    const k = 1 - (z.vars?.wait ?? 0) / tuning.stage.warning;
    ctx.globalAlpha = 0.16;
    pixelDisc(ctx, z.x, z.y, z.radius * k, z.radius * k, INK);
    ctx.globalAlpha = Math.floor(clock * 8) % 2 ? 1 : 0.6;
    pixelRing(ctx, z.x, z.y, z.radius, INK, 3);
    pixelRing(ctx, z.x, z.y, z.radius, WARN, 3, 4);
    ctx.globalAlpha = 1;
    if (z.kind === PIT) for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) (ctx.fillStyle = INK), ctx.fillRect(snap(z.x + i * P * 2), snap(z.y + i * s * P * 2), P * 2, P * 2); // (a cross: don't stand here)
    return;
  }
  const since = z.maxLife - tuning.stage.warning - z.life;
  const r = z.radius * Math.min(1, since / 0.18, z.life / 0.18); // opens and shuts quickly
  if (r < P * 2) return;
  pixelDisc(ctx, z.x, z.y, r + P * 2, r + P * 2, '#6e7070');
  pixelDisc(ctx, z.x, z.y, r, r, INK);
  // The far wall of the shaft, getting darker further down.
  ['#4a4b4f', '#36373b', '#242529', '#17171b'].forEach((c, i) => {
    const d = (i + 1) * P * 3;
    ctx.fillStyle = c;
    for (let dx = -snap(r); dx < r; dx += P) {
      const top = snap(z.y - Math.sqrt(Math.max(0, r * r - dx * dx)));
      if (top + d < z.y) ctx.fillRect(snap(z.x) + dx, top + d - P * 3, P, P * 3);
    }
  });
  if (z.life > 2 || Math.floor(clock * 8) % 2) pixelRing(ctx, z.x, z.y, r + P, WARN, 1, 4); // (blinks before it shuts)
}

/** A concrete pillar standing in the arena: its foot is where it blocks. */
export function drawPillar(ctx: Ctx, p: Placeable, clock: number): void {
  const r = p.radius;
  const up = Math.min(1, p.age / 0.25, p.breakT >= 0 ? p.breakT / 0.25 : 1); // comes up, and sinks back at the end
  const tall = snap((r * 0.7 + 12) * up);
  pixelDisc(ctx, p.x + 9, p.y + 9, r + P, r + P, 'rgba(11,11,14,0.3)');
  for (let h = 0; h <= tall; h += P * 2) pixelDisc(ctx, p.x, p.y - h, r + P, r + P, INK);
  for (let h = 0; h < tall; h += P) pixelDisc(ctx, p.x, p.y - h, r, r, '#6e7078');
  // A lighter stripe down the left of the shaft, and the flat top.
  pixelDisc(ctx, p.x, p.y - tall, r, r, '#d0cec6');
  pixelDisc(ctx, p.x, p.y - tall, r - P * 2, r - P * 2, '#bcbab2');
  pixelRing(ctx, p.x, p.y - tall, r * 0.55, '#9b9d9c', 1, 3);
  // Cracks as it takes damage.
  const hurt = 1 - p.hp / Math.max(1, p.maxHp);
  ctx.fillStyle = INK;
  for (let i = 0; i < Math.floor(hurt * 9); i++) {
    let a = i * 2.4 + p.id;
    let [x, y] = [p.x + Math.cos(a) * r * 0.9, p.y - tall + Math.sin(a) * r * 0.9];
    for (let k = 0; k < r / 6; k++) {
      ctx.fillRect(snap(x), snap(y), P, P);
      x -= Math.cos(a) * P;
      y -= Math.sin(a) * P;
      a += Math.sin(i * 7 + k) * 0.6;
    }
  }
  if (p.breakT >= 0 && p.breakT < 2 && Math.floor(clock * 8) % 2) pixelRing(ctx, p.x, p.y - tall, r - P, WARN, 1, 4); // about to go
  if (hurt > 0) pixelBar(ctx, p.x, p.y - tall - r - 15, 48, p.hp / p.maxHp, '#e9e7df');
}

/** The guard: an arc in front of whoever is blocking. It gets shorter from both ends and full of gaps as it wears down. Thin while it comes back, red when it broke. */
export function drawGuard(ctx: Ctx, f: Fighter, at: Pos, angle: number, tuning: Tuning, clock: number, enemy: boolean): void {
  const b = tuning.block;
  const { blocking, guardUsed = 0, guardBroken } = f.vars;
  if (!(blocking > 0) && !(guardUsed > 0)) return;
  const left = Math.max(0, 1 - guardUsed / b.guard);
  const half = (b.arcDegrees * Math.PI) / 360;
  const r = f.radius + 16;
  const n = Math.ceil((half * 2 * r) / P);
  const color = guardBroken ? '#ff8a00' : enemy ? '#ff2a1a' : '#43b4ff';
  const size = blocking > 0 ? P * 3 : P;
  const dot = (i: number, w: number, c: string) => {
    const a = angle - half + (i / n) * half * 2;
    ctx.fillStyle = c;
    ctx.fillRect(snap(at.x + Math.cos(a) * r) - w / 2, snap(at.y + 4 + Math.sin(a) * r) - w / 2, w, w);
  };
  const there = (i: number) => Math.abs(i / n - 0.5) * 2 <= 0.25 + left * 0.75 && !(left < 0.7 && (i * 7) % 11 < (0.7 - left) * 9);
  if (!blocking) {
    // Coming back: a thin line that grows from the middle.
    for (let i = 0; i <= n; i++) if (Math.abs(i / n - 0.5) * 2 <= left && (!guardBroken || Math.floor(clock * 8) % 2)) dot(i, size, color);
    return;
  }
  for (let i = 0; i <= n; i++) if (there(i)) dot(i, size + P * 2, INK);
  for (let i = 0; i <= n; i++) if (there(i)) dot(i, size, color);
  for (let i = 0; i <= n; i++) if (there(i)) dot(i, P, '#ffffff');
}

/** 2v2: the arena is bigger than the screen. An arrow at the edge for everyone you can't see. `view` = the part of the arena you do see. */
export function drawArrow(ctx: Ctx, at: Pos, view: { x: number; y: number; size: number }, name: string, color: string): void {
  const [sx, sy] = [at.x - view.x, at.y - view.y];
  if (sx > -20 && sy > -20 && sx < view.size + 20 && sy < view.size + 20) return;
  const edge = 42;
  const x = snap(view.x + Math.max(edge, Math.min(view.size - edge, sx)));
  const y = snap(view.y + Math.max(edge, Math.min(view.size - edge, sy)));
  const a = Math.atan2(at.y - y, at.x - x);
  const [dx, dy] = [Math.cos(a), Math.sin(a)];
  for (const [c, grow] of [[INK, P], [color, 0]] as const) {
    ctx.fillStyle = c;
    for (let i = 0; i <= 8; i++) {
      const w = 8 - i;
      for (let j = -w; j <= w; j++) ctx.fillRect(snap(x + dx * i * P - dy * j * P * 0.8) - grow, snap(y + dy * i * P + dx * j * P * 0.8) - grow, P + grow * 2, P + grow * 2);
    }
  }
  text(ctx, name, x - dx * 26, y - dy * 26 - 8, 16, color, 'center', INK);
}
