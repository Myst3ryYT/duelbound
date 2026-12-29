/** Drawing the arena's own things: pits, pillars and the marks before them (rules: sim/stage.ts), wind-ups and parries, and the arrows to whoever is off screen. */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Placeable, Zone } from '../sim/types.ts';
import { isOpen, PIT } from '../sim/stage.ts';
import { keep, pixelBar, pixelDisc, pixelRing, snap, text } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const INK = '#0b0b0e';
const WARN = '#ffd000';

/** A pit, a pit that's about to open, or the mark where something will come up. */
export function drawStageZone(ctx: Ctx, z: Zone, tuning: Tuning, clock: number): void {
  if (!isOpen(z)) {
    // The mark: hazard stripes around the spot, and it fills up from the middle until it happens.
    const k = Math.round(12 * (1 - (z.vars?.wait ?? 0) / tuning.stage.warning)) / 12;
    const r = z.radius;
    keep(ctx, `fill ${r} ${k}`, z.x, z.y, r + 12, (g) => {
      g.globalAlpha = 0.16;
      pixelDisc(g, 0, 0, r * k, r * k, INK);
    });
    ctx.globalAlpha = Math.floor(clock * 8) % 2 ? 1 : 0.6;
    keep(ctx, `mark ${z.kind} ${r}`, z.x, z.y, r + 12, (g) => {
      pixelRing(g, 0, 0, r, INK, 3);
      pixelRing(g, 0, 0, r, WARN, 3, 4);
      if (z.kind === PIT) for (const s of [-1, 1]) for (let i = -4; i <= 4; i++) (g.fillStyle = INK), g.fillRect(i * P * 2, i * s * P * 2, P * 2, P * 2); // (a cross: don't stand here)
    });
    ctx.globalAlpha = 1;
    return;
  }
  const since = z.maxLife - tuning.stage.warning - z.life;
  const r = snap(z.radius * Math.min(1, since / 0.18, z.life / 0.18)); // opens and shuts quickly
  if (r < P * 2) return;
  keep(ctx, `pit ${r}`, z.x, z.y, r + 12, (g) => {
    pixelDisc(g, 0, 0, r + P * 2, r + P * 2, '#6e7070');
    pixelDisc(g, 0, 0, r, r, INK);
    // The far wall of the shaft, getting darker further down.
    ['#4a4b4f', '#36373b', '#242529', '#17171b'].forEach((c, i) => {
      const d = (i + 1) * P * 3;
      g.fillStyle = c;
      for (let dx = -r; dx < r; dx += P) {
        const top = snap(-Math.sqrt(Math.max(0, r * r - dx * dx)));
        if (top + d < 0) g.fillRect(dx, top + d - P * 3, P, P * 3);
      }
    });
  });
  if (z.life > 2 || Math.floor(clock * 8) % 2) keep(ctx, `edge ${r}`, z.x, z.y, r + 12, (g) => pixelRing(g, 0, 0, r + P, WARN, 1, 4)); // (blinks before it shuts)
}

/** A concrete pillar standing in the arena: its foot is where it blocks. */
export function drawPillar(ctx: Ctx, p: Placeable, clock: number): void {
  const r = p.radius;
  const up = Math.min(1, p.age / 0.25, p.breakT >= 0 ? p.breakT / 0.25 : 1); // comes up, and sinks back at the end
  const tall = snap((r * 0.7 + 12) * up);
  const hurt = 1 - p.hp / Math.max(1, p.maxHp);
  const cracks = Math.floor(hurt * 9);
  keep(ctx, `pillar ${r} ${tall} ${cracks} ${cracks ? p.id : 0}`, p.x, p.y, r + tall + 18, (g) => {
    pixelDisc(g, 9, 9, r + P, r + P, 'rgba(11,11,14,0.3)');
    for (let h = 0; h <= tall; h += P * 2) pixelDisc(g, 0, -h, r + P, r + P, INK);
    for (let h = 0; h < tall; h += P) pixelDisc(g, 0, -h, r, r, '#6e7078');
    // The flat top.
    pixelDisc(g, 0, -tall, r, r, '#d0cec6');
    pixelDisc(g, 0, -tall, r - P * 2, r - P * 2, '#bcbab2');
    pixelRing(g, 0, -tall, r * 0.55, '#9b9d9c', 1, 3);
    // Cracks as it takes damage.
    g.fillStyle = INK;
    for (let i = 0; i < cracks; i++) {
      let a = i * 2.4 + p.id;
      let [x, y] = [Math.cos(a) * r * 0.9, -tall + Math.sin(a) * r * 0.9];
      for (let k = 0; k < r / 6; k++) {
        g.fillRect(snap(x), snap(y), P, P);
        x -= Math.cos(a) * P;
        y -= Math.sin(a) * P;
        a += Math.sin(i * 7 + k) * 0.6;
      }
    }
  });
  if (p.breakT >= 0 && p.breakT < 2 && Math.floor(clock * 8) % 2) keep(ctx, `edge ${r}`, p.x, p.y - tall, r + 12, (g) => pixelRing(g, 0, 0, r - P, WARN, 1, 4)); // about to go
  if (hurt > 0) pixelBar(ctx, p.x, p.y - tall - r - 15, 48, p.hp / p.maxHp, '#e9e7df');
}

const PINK = '#ff2e88';
/**
 * Someone winding up a heavy move (sim/heavy.ts): four corners close in on them, and flash when it's ready to land.
 * The same for every fighter, so you always know when a parry could be worth it.
 */
export function drawWinding(ctx: Ctx, at: Pos, k: number, clock: number, enemy: boolean): void {
  const ready = k >= 1;
  const r = snap(34 + (1 - Math.min(1, k)) * 30);
  const color = ready && Math.floor(clock * 16) % 2 ? '#ffffff' : enemy ? PINK : '#43b4ff';
  for (const [w, c] of [[P * 3, INK], [P, color]] as const) {
    ctx.fillStyle = c;
    const o = (w - P) / 2;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      const [x, y] = [snap(at.x) + sx * r, snap(at.y) + sy * r];
      const long = P * (ready ? 6 : 4);
      ctx.fillRect((sx < 0 ? x : x - long + P) - o, y - o, long + o * 2, w);
      ctx.fillRect(x - o, (sy < 0 ? y : y - long + P) - o, w, long + o * 2);
    }
  }
}

/** A parry being held: a bright ring for that split second. */
export function drawParry(ctx: Ctx, at: Pos, r: number, enemy: boolean): void {
  keep(ctx, `parry ${r} ${enemy}`, at.x, at.y, r + 12, (g) => {
    pixelRing(g, 0, 0, r, INK, 5);
    pixelRing(g, 0, 0, r, enemy ? '#ff2a1a' : '#43b4ff', 3);
    pixelRing(g, 0, 0, r, '#ffffff', 1);
  });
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
