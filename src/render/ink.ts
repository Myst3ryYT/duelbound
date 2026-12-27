/**
 * Drawing Inkwell's paint: blots, stripes and filled shapes that run together into one puddle, the line he's
 * drawing, and the spikes. (Rules: sim/classes/inkwell/.)
 * Each patch is worked out once, as a set of art pixels, and kept until it's gone.
 */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { World, Zone } from '../sim/types.ts';
import { distToZone } from '../sim/zones.ts';
import { PAINT } from '../sim/classes/inkwell/paint.ts';
import { LINE } from '../sim/classes/inkwell/outline.ts';
import { SPIKES } from '../sim/classes/inkwell/spikes.ts';
import { pixelRing, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const P = ART_PIXEL;
const INK = '#0b0b0e';
const ENEMY = '#ff2a1a';
export const INKS = ['#8c1a68', '#e0359b', '#ff8fd0']; // dark, normal, shine
const DRY = 1.6; // seconds before it's gone that it starts to dry up
const GRID = 45; // world units between spikes

interface Patch {
  size: number; // a stripe grows while its wave rolls: then it has to be worked out again
  edge: Path2D;
  body: Path2D;
  shine: Path2D;
  spikes: { x: number; y: number; h: number }[];
}
const patches = new Map<number, Patch>();

/** A random-looking number from 0 to 1 that's always the same for the same three numbers. */
const rnd = (a: number, b: number, c: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** The corners of a patch: a wobbly circle, a stripe with ragged ends, or the shape itself. */
function corners(z: Zone): number[] {
  if (z.poly) return z.poly;
  const out: number[] = [];
  const n = 22;
  if (z.x2 === undefined) {
    for (let i = 0; i < n; i++) {
      const r = z.radius * (0.84 + 0.26 * rnd(z.id, i, 1));
      out.push(z.x + Math.cos((i / n) * Math.PI * 2) * r, z.y + Math.sin((i / n) * Math.PI * 2) * r);
    }
    return out;
  }
  const len = Math.hypot(z.x2 - z.x, z.y2! - z.y) || 1;
  const [dx, dy] = [(z.x2 - z.x) / len, (z.y2! - z.y) / len];
  const steps = Math.max(1, Math.round(len / 22));
  const side = (s: number, i: number) => {
    const w = z.radius * (0.86 + 0.24 * rnd(z.id, i, s)) * s;
    out.push(z.x + dx * (i / steps) * len - dy * w, z.y + dy * (i / steps) * len + dx * w);
  };
  for (let i = 0; i <= steps; i++) side(1, i);
  out.push(z.x2 + dx * z.radius * 0.7, z.y2! + dy * z.radius * 0.7);
  for (let i = steps; i >= 0; i--) side(-1, i);
  out.push(z.x - dx * z.radius * 0.7, z.y - dy * z.radius * 0.7);
  return out;
}

/** Fill a shape with art pixels, and draw around its edge. */
function patchOf(z: Zone): Patch {
  const size = z.x2 === undefined ? z.radius : Math.hypot(z.x2 - z.x, z.y2! - z.y) + z.radius;
  const known = patches.get(z.id);
  if (known && known.size === size) return known;
  const pts = corners(z);
  const patch: Patch = { size, edge: new Path2D(), body: new Path2D(), shine: new Path2D(), spikes: [] };
  const ys = pts.filter((_, i) => i % 2);
  const xs = pts.filter((_, i) => i % 2 === 0);
  for (let y = snap(Math.min(...ys)); y <= Math.max(...ys); y += P) {
    const cut: number[] = [];
    for (let i = 0, j = pts.length - 2; i < pts.length; j = i, i += 2) {
      const mid = y + P / 2;
      if (pts[i + 1] > mid !== pts[j + 1] > mid) cut.push(((pts[j] - pts[i]) * (mid - pts[i + 1])) / (pts[j + 1] - pts[i + 1]) + pts[i]);
    }
    cut.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cut.length; i += 2) {
      const [l, r] = [snap(cut[i]), snap(cut[i + 1])];
      if (r <= l) continue;
      patch.body.rect(l, y, r - l, P);
      patch.edge.rect(l - P, y, r - l + P * 2, P);
      patch.edge.rect(l, y - P, r - l, P * 3);
      for (let x = l + P * 3; x < r - P * 5; x += P) if (rnd(x, y, 7) > 0.994) patch.shine.rect(x, y, P * (2 + Math.floor(rnd(x, y, 8) * 3)), P);
    }
  }
  // A drop or two that got away.
  if (!z.poly)
    for (let i = 0; i < 3; i++) {
      const a = rnd(z.id, i, 5) * 6.28;
      const at = z.x2 === undefined ? 0 : rnd(z.id, i, 6);
      const x = snap(z.x + ((z.x2 ?? z.x) - z.x) * at + Math.cos(a) * z.radius * 1.35);
      const y = snap(z.y + ((z.y2 ?? z.y) - z.y) * at + Math.sin(a) * z.radius * 1.35);
      patch.edge.rect(x - P, y - P, P * 4, P * 4);
      patch.body.rect(x, y, P * 2, P * 2);
    }
  // Where its spikes will come up.
  for (let y = Math.min(...ys); y <= Math.max(...ys); y += GRID * 0.7)
    for (let x = Math.min(...xs); x <= Math.max(...xs); x += GRID) {
      const [px, py] = [x + (rnd(x, y, 2) - 0.5) * GRID * 0.8, y + (rnd(x, y, 3) - 0.5) * GRID * 0.6];
      if (distToZone(z, px, py) <= z.radius) patch.spikes.push({ x: snap(px), y: snap(py), h: 27 + rnd(x, y, 4) * 30 });
    }
  patches.set(z.id, patch);
  return patch;
}

/** The paint on the floor, one owner at a time: all the edges first, then all the insides, so it runs together. */
export function drawInk(ctx: Ctx, world: World, tuning: Tuning, isEnemy: (owner: number) => boolean, clock: number): void {
  const wet = world.zones.filter((z) => z.kind === PAINT || z.kind === SPIKES);
  if (patches.size) for (const id of patches.keys()) if (!wet.some((z) => z.id === id)) patches.delete(id);
  for (const f of world.fighters) {
    const mine = wet.filter((z) => z.ownerId === f.id);
    const edge = isEnemy(f.id) ? ENEMY : INK;
    const boil = f.vars.bubbleT > 0;
    const drying = (z: Zone) => (z.kind === PAINT && z.life < DRY ? 0.25 + 0.5 * (z.life / DRY) : 1);
    const layer = (color: string, path: (p: Patch) => Path2D) => {
      ctx.fillStyle = color;
      for (const z of mine) {
        ctx.globalAlpha = drying(z);
        ctx.fill(path(patchOf(z)));
      }
      ctx.globalAlpha = 1;
    };
    if (mine.length) {
      layer(edge, (p) => p.edge);
      layer(boil && Math.floor(clock * 16) % 2 ? INKS[2] : INKS[1], (p) => p.body);
      layer(INKS[2], (p) => p.shine);
    }
    // About to come up: bubbles, everywhere a spike will be.
    if (boil)
      for (const z of mine)
        for (const s of patchOf(z).spikes) {
          const r = P * (1 + Math.floor((1 - f.vars.bubbleT / tuning.inkwell.spikes.warning) * 2 + rnd(s.x, s.y, Math.floor(clock * 12))));
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
          ctx.fillStyle = INKS[0];
          ctx.fillRect(s.x - r + P, s.y - r + P, r * 2 - P, r * 2 - P);
        }

    // The line he's drawing, and where it began (get back there to close it).
    const line = world.zones.filter((z) => z.kind === LINE && z.ownerId === f.id);
    if (f.vars.drawT > 0) line.push({ x: f.vars.penX, y: f.vars.penY, x2: f.x, y2: f.y } as Zone);
    for (const [color, w] of [[edge, P * 4], [INKS[1], P * 2]] as const) {
      ctx.fillStyle = color;
      for (const z of line) {
        const len = Math.hypot(z.x2! - z.x, z.y2! - z.y) || 1;
        for (let d = 0; d <= len; d += P * 2) ctx.fillRect(snap(z.x + ((z.x2! - z.x) / len) * d) - w / 2, snap(z.y + ((z.y2! - z.y) / len) * d) - w / 2, w, w);
      }
    }
    if (f.vars.drawT > 0 && line.length > 6) pixelRing(ctx, line[0].x, line[0].y, 24 + (Math.floor(clock * 6) % 2) * P, edge, 2, 2);
  }
}

/** The spikes: up fast, down slower. Drawn behind the fighters, and then (`front`) once more for the few right in front of someone's feet. */
export function drawSpikes(ctx: Ctx, world: World, isEnemy: (owner: number) => boolean, front: boolean): void {
  for (const z of world.zones) {
    if (z.kind !== SPIKES) continue;
    const t = 1 - z.life / Math.max(0.001, z.maxLife); // 0 -> 1
    const k = t < 0.2 ? t / 0.2 : 1 - ((t - 0.2) / 0.8) ** 2;
    const edge = isEnemy(z.ownerId) ? ENEMY : INK;
    for (const s of patchOf(z).spikes) {
      if (front && !world.fighters.some((f) => Math.abs(s.x - f.x) < 36 && s.y > f.y + 30 && s.y < f.y + 66)) continue;
      const h = snap(s.h * k * 1.3);
      for (let y = 0; y <= h; y += P) {
        const w = snap(((h - y) / Math.max(1, h)) * 10);
        ctx.fillStyle = edge;
        ctx.fillRect(s.x - w - P, s.y - y - P, w * 2 + P * 2, P * 2);
      }
      for (let y = 0; y < h; y += P) {
        const w = snap(((h - y) / Math.max(1, h)) * 10);
        if (w <= 0) continue;
        ctx.fillStyle = INKS[0];
        ctx.fillRect(s.x - w, s.y - y, w * 2, P);
        ctx.fillStyle = y > h * 0.6 ? '#ffffff' : INKS[1];
        ctx.fillRect(s.x, s.y - y, w, P);
      }
    }
  }
}
