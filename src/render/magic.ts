/** Drawing the Mage's extras: her ley lines, the trip to a crystal, and which crystal she'd jump to. (Rules: sim/classes/mage/.) */
import { ART_PIXEL } from '../config/assets.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, World } from '../sim/types.ts';
import { linesOf } from '../sim/classes/mage/leylines.ts';
import { crystalNear } from '../sim/classes/mage/crystal.ts';
import { pixelRing, snap } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
type Pos = { x: number; y: number };
const P = ART_PIXEL;
const TEAL = '#16c7c0';

/** One line of square dots from a to b. `gap` = 1 is solid; `jitter` makes it crackle. */
function beam(ctx: Ctx, a: Pos, b: Pos, size: number, gap: number, color: string, shift = 0, jitter = 0): void {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / len;
  const ny = (b.x - a.x) / len;
  ctx.fillStyle = color;
  for (let d = shift % (gap * P); d < len; d += gap * P) {
    const off = jitter ? (Math.random() - 0.5) * 2 * jitter : 0;
    ctx.fillRect(snap(a.x + ((b.x - a.x) * d) / len + nx * off) - size / 2, snap(a.y + ((b.y - a.y) * d) / len + ny * off) - size / 2, size, size);
  }
}

/** The lines between her and her crystals: dotted while they're a warning, solid while they burn. */
export function drawLeyLines(ctx: Ctx, world: World, tuning: Tuning, f: Fighter, at: Pos, enemy: string, clock: number): void {
  const l = tuning.mage.ley;
  const left = f.vars.leyT ?? 0;
  if (left <= 0) return;
  const color = enemy || TEAL;
  for (const s of linesOf(world, tuning, f)) {
    const a = s.x === f.x && s.y === f.y ? at : s;
    const b = { x: s.x2, y: s.y2 };
    if (left > l.time) {
      beam(ctx, a, b, P, 3, color, clock * 160); // charging: dots running along it
      continue;
    }
    if (left < 0.15 && Math.floor(clock * 30) % 2) continue; // flickers out
    beam(ctx, a, b, l.width + P * 2, 1, '#0b0b0e');
    beam(ctx, a, b, l.width, 1, color);
    beam(ctx, a, b, P, 1, '#ffffff', 0, 5);
  }
}

/** On her way to a crystal: a solid streak behind her. */
export function drawBlink(ctx: Ctx, f: Fighter, at: Pos, enemy: string): void {
  if (!(f.vars.blinkT > 0)) return;
  const from = { x: f.vars.blinkX0, y: f.vars.blinkY0 };
  beam(ctx, from, at, P * 5, 2, enemy || TEAL, 0, 10);
  beam(ctx, from, at, P * 2, 1, '#ffffff', 0, 6);
}

/** Your crosshair is on one of your crystals: that's where SPACE takes you. */
export function drawBlinkTarget(ctx: Ctx, world: World, tuning: Tuning, f: Fighter, aim: Pos, clock: number): void {
  const c = crystalNear(world, tuning, f, aim.x, aim.y, tuning.mage.blink.pickRadius);
  if (c) pixelRing(ctx, c.x, c.y, c.radius + 16 + (Math.floor(clock * 6) % 2) * P, f.cooldowns.mobility > 0 ? '#85858f' : TEAL, 1, 3);
}
