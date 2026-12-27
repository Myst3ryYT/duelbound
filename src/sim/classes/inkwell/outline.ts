/**
 * INKWELL - C - Outline (instant, zone)
 * For a few seconds he runs faster and draws a thin line behind him. Cross that line, or get back to where it
 * began, and the whole shape fills with paint. Whoever is inside is splashed and stuck to the spot for a moment
 * (they can still fight, dash and kick). That's when to press V.
 * Run out of time, or press C again, and the line stays there as a thin stripe of paint. A stun or a lasso rubs it out.
 * The line is a row of short zones. Fighter variables: drawT = seconds left of drawing, penX / penY = where the last bit ended.
 * Numbers: tuning.inkwell.outline
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { inPolygon, spawnZone } from '../../zones.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitSound } from '../../events.ts';
import { dist, segmentIntersect } from '../../math.ts';
import { PAINT } from './paint.ts';

export const LINE = 'inkwell_line';
const BIT = 32; // length of one bit of the line

const lineOf = (world: World, f: Fighter): Zone[] => world.zones.filter((z) => z.kind === LINE && z.ownerId === f.id);

export const outline: AbilityDef = {
  id: 'inkwell_outline',
  name: 'Outline',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_inkwell_outline',
  cooldown: (t) => t.inkwell.outline.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const o = tuning.inkwell.outline;
    const v = f.vars;
    if (!(v.drawT > 0)) {
      if (!pressed || !isReady(f, slot)) return;
      v.drawT = o.time;
      v.penX = f.x;
      v.penY = f.y;
      startCooldown(world, f, slot, o.cooldown);
      emitSound(world, 'ink_line', f.x, f.y);
      return;
    }
    if (f.stunT > 0 || f.pullById) {
      v.drawT = 0;
      world.zones = world.zones.filter((z) => z.kind !== LINE || z.ownerId !== f.id);
      return;
    }
    v.drawT -= dt;
    draw(world, tuning, f);
    if (v.drawT > 0 && !pressed) return;
    // Not closed: what he drew is still paint.
    v.drawT = 0;
    for (const z of lineOf(world, f)) Object.assign(z, { kind: PAINT, radius: o.leftover, life: tuning.inkwell.paint.life, maxLife: tuning.inkwell.paint.life });
  },
};

/** Add the next bit of line, and see if that closed the shape. */
function draw(world: World, tuning: Tuning, f: Fighter): void {
  const o = tuning.inkwell.outline;
  const v = f.vars;
  if (dist(v.penX, v.penY, f.x, f.y) < BIT) return;
  const line = lineOf(world, f);
  for (let i = 0; i < line.length - 1; i++) {
    const z = line[i];
    const t = segmentIntersect(v.penX, v.penY, f.x, f.y, z.x, z.y, z.x2!, z.y2!);
    if (t < 0) continue;
    const cross = [v.penX + (f.x - v.penX) * t, v.penY + (f.y - v.penY) * t];
    if (close(world, tuning, f, [...cross, ...line.slice(i).flatMap((l) => [l.x2!, l.y2!])])) return;
  }
  // Back near the start counts too.
  if (line.length * BIT > o.closeAt * 4 && dist(f.x, f.y, line[0].x, line[0].y) < o.closeAt) {
    if (close(world, tuning, f, [...line.flatMap((l) => [l.x, l.y]), v.penX, v.penY, f.x, f.y])) return;
  }
  spawnZone(world, { ownerId: f.id, kind: LINE, x: v.penX, y: v.penY, x2: f.x, y2: f.y, radius: o.line, life: o.time + 1 });
  v.penX = f.x;
  v.penY = f.y;
}

/** Fill it in. False if there's nothing to speak of inside. */
function close(world: World, tuning: Tuning, f: Fighter, poly: number[]): boolean {
  const o = tuning.inkwell.outline;
  const n = poly.length / 2;
  let area = 0;
  let x = 0;
  let y = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    area += (poly[j * 2] * poly[i * 2 + 1] - poly[i * 2] * poly[j * 2 + 1]) / 2;
    x += poly[i * 2] / n;
    y += poly[i * 2 + 1] / n;
  }
  if (Math.abs(area) < o.minArea) return false;
  f.vars.drawT = 0;
  world.zones = world.zones.filter((z) => z.kind !== LINE || z.ownerId !== f.id);
  spawnZone(world, { ownerId: f.id, kind: PAINT, x, y, radius: 0, poly, life: tuning.inkwell.paint.life });
  emitSound(world, 'ink_fill', x, y);
  for (const t of world.fighters) {
    if (t.id === f.id || t.invulnT > 0 || t.hp <= 0 || !inPolygon(poly, t.x, t.y)) continue;
    applyDamage(world, t, o.damage, f.id);
    applyHitstun(t, tuning.hitstun.inkFill, tuning.world.tickRate);
    t.rootedT = Math.max(t.rootedT, o.hold);
    t.vars.pinnedT = o.hold; // (looks)
  }
  return true;
}

/** The wet line does nothing to anyone. */
export const lineZone: ZoneKindDef = { kind: LINE, onFighter() {} };
