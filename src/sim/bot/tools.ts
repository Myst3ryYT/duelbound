/** Helpers for the bot: steps for moves that take a few presses, lines of fire, bank shots, dangers on the floor. */
import type { Tuning } from '../../config/tuning.ts';
import { trackLength, trainOn } from '../classes/conductor/train.ts';
import { FLOOR_CARD } from '../classes/dealer/aces.ts';
import { PANDA } from '../classes/shifter/names.ts';
import { clamp, closestOnSegment, dist, segmentCircle, segmentIntersect } from '../math.ts';
import { isPhased, pathHits } from '../placeables.ts';
import { PIT } from '../stage.ts';
import { sameTeam } from '../teams.ts';
import type { Fighter, Placeable, PlayerInput, World, Zone } from '../types.ts';
import { distToZone } from '../zones.ts';

export type Skill = Tuning['bot']['normal'];

/** One planned tick of a multi-step move (like placing a structure). */
export type ScriptStep = (input: PlayerInput, me: Fighter, enemy: Fighter, hand: Point) => void | boolean; // false = not done yet, do it again next tick

export interface Point {
  x: number;
  y: number;
}

/** Something dangerous heading at the bot. */
export interface Threat {
  id: number;
  time: number; // seconds until closest approach
  sideX: number; // which way to step to get out of its path
  sideY: number;
}

/** Everything a class's play function needs for this tick. */
export interface Ctx {
  world: World;
  tuning: Tuning;
  skill: Skill;
  input: PlayerInput;
  me: Fighter;
  enemy: Fighter;
  d: number; // distance between us
  dt: number;
  seen: Point; // where the bot thinks the enemy is (it sees everything a moment late)
  los: boolean; // a clear straight line to the enemy (no structures or objects in the way)
  threat: Threat | null; // a close shot it decided to use a defensive ability against
  tryAbility: () => boolean; // a random "use a cooldown ability now?" roll
}

/** Abilities that take more than one press, so the network can't just press them. */
export const NOT_INSTANT = new Set(['buildersecondary', 'refractorability1', 'builderability1', 'refractorsecondary', 'frogsecondary', 'conductorability1', 'builderability2', 'sluggerability2', 'sluggersecondary', 'fencersecondary', 'dealerability2', 'shiftersecondary', 'shifterability1', 'shifterability2']);

/** Seconds until an enemy train gets to us (Infinity = it won't hit us). */
export function trainArrival(z: Zone, tuning: Tuning, me: Fighter): number {
  if (z.kind !== 'conductor_track' || !trainOn(z)) return Infinity;
  const t = tuning.conductor.train;
  if (distToZone(z, me.x, me.y) > t.halfWidth + me.radius + 14) return Infinity;
  const len = trackLength(z) || 1;
  const along = ((me.x - z.x) * ((z.x2 ?? z.x) - z.x) + (me.y - z.y) * ((z.y2 ?? z.y) - z.y)) / len;
  if (z.vars!.head - t.length > along + me.radius) return Infinity; // gone past
  return Math.max(0, z.vars!.warnT) + Math.max(0, along - z.vars!.head) / t.speed;
}

export const BEAM_ID = -1_000_000; // threat id used for an enemy Mind Ray
export const LANE_ID = -2_000_000; // ...and for a Fencer's lunge

/** Do-nothing ticks in a script. */
export function wait(n: number): ScriptStep[] {
  return Array.from({ length: n }, () => () => {});
}

/** Move the crosshair to a spot, and wait until it's (about) there. */
export function point(p: Point, close = 25): ScriptStep {
  const { x, y } = p;
  return (i, _m, _e, hand) => {
    i.aimX = x;
    i.aimY = y;
    return dist(hand.x, hand.y, x, y) < close;
  };
}

/** Aim at a spot, hold the ability's button there for a moment, let go: something is placed. */
export function placeAt(slot: 'ability1' | 'ability2', at: Point): ScriptStep[] {
  const press: ScriptStep = (i) => {
    i.aimX = at.x;
    i.aimY = at.y;
    i.buttons[slot] = true;
  };
  return [point(at, 40), press, press, press, press, press, press, (i) => { i.aimX = at.x; i.aimY = at.y; }];
}

/** Hold an ability's button for a bit (so the other player sees the preview), then let go. */
export function hold(slot: 'ability1' | 'ability2', seconds: number): ScriptStep[] {
  let t = 0;
  return [
    (i) => {
      i.buttons[slot] = true;
      t += 1 / 60;
      return t >= seconds;
    },
    () => {},
  ];
}

/** The steps for dragging out a wall or mirror (enter placing mode, drag A -> B by hand, let go). */
export function dragPlace(slot: 'ability1', ax: number, ay: number, bx: number, by: number): ScriptStep[] {
  return [
    (i) => {
      i.aimX = ax;
      i.aimY = ay;
      i.buttons[slot] = true;
    },
    point({ x: ax, y: ay }, 35),
    (i, _m, _e, hand) => {
      i.aimX = bx;
      i.aimY = by;
      i.buttons.primary = true;
      return dist(hand.x, hand.y, bx, by) < 30;
    },
    (i) => {
      i.aimX = bx;
      i.aimY = by;
    },
    (i, m) => {
      if (m.placing) i.buttons[slot] = true; // leave placing mode (also if the spot was blocked)
    },
    () => {},
  ];
}

/** A segment across the line from `a` towards `b`, `ahead` units out from `a`, `half` long each way (optionally tilted). */
export function wallAcross(a: { x: number; y: number }, b: { x: number; y: number }, ahead: number, half: number, tilt = 0) {
  const d = dist(a.x, a.y, b.x, b.y) || 1;
  const mx = a.x + ((b.x - a.x) / d) * ahead;
  const my = a.y + ((b.y - a.y) / d) * ahead;
  const ang = Math.atan2(b.y - a.y, b.x - a.x) + Math.PI / 2 + tilt;
  return { ax: mx + Math.cos(ang) * half, ay: my + Math.sin(ang) * half, bx: mx - Math.cos(ang) * half, by: my - Math.sin(ang) * half };
}

/**
 * A mirror off to one side of the line between us, angled so a shot from `me` that hits
 * its middle bounces straight at `enemy` (its surface faces halfway between the two).
 */
export function bankMirror(me: Point, enemy: Point, side: number, half: number, error: number) {
  const d = dist(me.x, me.y, enemy.x, enemy.y) || 1;
  const px = (-(enemy.y - me.y) / d) * side;
  const py = ((enemy.x - me.x) / d) * side;
  const off = clamp(d * 0.45, 120, 220);
  const mx = (me.x + enemy.x) / 2 + px * off;
  const my = (me.y + enemy.y) / 2 + py * off;
  const u1 = norm(me.x - mx, me.y - my);
  const u2 = norm(enemy.x - mx, enemy.y - my);
  const n = norm(u1.x + u2.x, u1.y + u2.y); // the mirror's surface faces this way
  if (!Number.isFinite(n.x)) return null;
  const turn = Math.atan2(n.x, -n.y) + error; // along the mirror (never quite the right angle)
  const dx = Math.cos(turn);
  const dy = Math.sin(turn);
  return { ax: mx + dx * half, ay: my + dy * half, bx: mx - dx * half, by: my - dy * half };
}

/**
 * A shot off one of our mirrors that bounces into the enemy: aim at the enemy's
 * reflection in the mirror. Returns the aim point, or null if no mirror works.
 */
export function findBankShot(world: World, me: Point, enemy: Point, mirrors: Placeable[]): { x: number; y: number } | null {
  for (const m of mirrors) {
    if (m.shape !== 'segment') continue;
    // Both of us have to be on the mirror's shiny side... well, the same side.
    if (!sameSide(m, me.x, me.y, enemy.x, enemy.y)) continue;
    const img = reflectPoint(m, enemy.x, enemy.y);
    const t = segmentIntersect(me.x, me.y, img.x, img.y, m.x1, m.y1, m.x2, m.y2);
    if (t < 0) continue;
    const hx = me.x + (img.x - me.x) * t;
    const hy = me.y + (img.y - me.y) * t;
    // Keep away from the very ends of the mirror.
    if (Math.min(dist(hx, hy, m.x1, m.y1), dist(hx, hy, m.x2, m.y2)) < 12) continue;
    // Pull the two legs back from the mirror a little so the mirror itself doesn't count as "in the way".
    const back = norm(me.x - hx, me.y - hy);
    const out = norm(enemy.x - hx, enemy.y - hy);
    if (lineBlocked(world, me.x, me.y, hx + back.x * 16, hy + back.y * 16)) continue;
    if (lineBlocked(world, hx + out.x * 16, hy + out.y * 16, enemy.x, enemy.y)) continue;
    return { x: hx, y: hy };
  }
  return null;
}

/** Is the straight line A -> B blocked by a structure or a physics object? */
export function lineBlocked(world: World, ax: number, ay: number, bx: number, by: number, pad = 6, ignore?: Placeable): boolean {
  for (const p of world.placeables) if (p !== ignore && !isPhased(world, p) && pathHits(p, ax, ay, bx, by, pad) >= 0) return true;
  for (const o of world.objects) if (!o.kind.startsWith('slugger_') && segmentCircle(ax, ay, bx, by, o.x, o.y, o.radius + pad) >= 0) return true; // (a baseball isn't cover)
  return false;
}

/** Is everything on the straight line between us the enemy's (breakable for us), and is there something? */
export function onlyEnemyInTheWay(world: World, me: Fighter, enemy: Fighter): boolean {
  let any = false;
  for (const p of world.placeables) {
    if (pathHits(p, me.x, me.y, enemy.x, enemy.y, 6) < 0) continue;
    if (sameTeam(world, p.ownerId, me.id)) return false;
    any = true;
  }
  for (const o of world.objects) {
    if (segmentCircle(me.x, me.y, enemy.x, enemy.y, o.x, o.y, o.radius + 6) < 0) continue;
    if (sameTeam(world, o.ownerId, me.id)) return false;
    any = true;
  }
  return any;
}

/** A push away from nearby enemy tumbleweeds, slime, hole cards and rails with a train coming. */
export function hazardPush(world: World, me: Fighter, trackFear: number): { x: number; y: number } {
  let x = 0;
  let y = 0;
  const away = (hx: number, hy: number, reach: number, strength: number) => {
    const d = dist(me.x, me.y, hx, hy);
    if (d >= reach || d < 0.01) return;
    const k = (1 - d / reach) * strength;
    x += ((me.x - hx) / d) * k;
    y += ((me.y - hy) / d) * k;
  };
  for (const o of world.objects) if (o.kind === 'sheriff_bramble' && !sameTeam(world, o.ownerId, me.id)) away(o.x, o.y, o.radius + me.radius + 90, 2);
  for (const z of world.zones) {
    if (z.kind === PIT || z.ownerId === 0) {
      away(z.x, z.y, z.radius + me.radius + 60, 3); // a pit, or something about to come up
      continue;
    }
    if (sameTeam(world, z.ownerId, me.id) || z.kind === FLOOR_CARD) continue; // (aces that missed are harmless)
    if (z.kind !== 'conductor_track') away(z.x, z.y, z.radius + me.radius + 20, 1.5);
    else if (trainOn(z)) {
      const on = closestOnSegment(me.x, me.y, z.x, z.y, z.x2 ?? z.x, z.y2 ?? z.y);
      away(on.x, on.y, trackFear + me.radius, 3);
    }
  }
  return { x, y };
}

/** Seconds until a shot at `speed` from me would meet the target, if they keep moving the same way. */
export function interceptTime(me: Point, target: Point & { vx: number; vy: number }, speed: number): number {
  if (!Number.isFinite(speed)) return 0; // instant (a beam)
  const rx = target.x - me.x;
  const ry = target.y - me.y;
  const a = target.vx * target.vx + target.vy * target.vy - speed * speed;
  const b = 2 * (rx * target.vx + ry * target.vy);
  const c = rx * rx + ry * ry;
  const fallback = Math.sqrt(c) / speed;
  if (Math.abs(a) < 1e-6) return b < 0 ? -c / b : fallback;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return fallback;
  const s = Math.sqrt(disc);
  const t1 = (-b - s) / (2 * a);
  const t2 = (-b + s) / (2 * a);
  const t = Math.min(t1 > 0 ? t1 : Infinity, t2 > 0 ? t2 : Infinity);
  return Number.isFinite(t) ? Math.min(t, 2) : fallback;
}

export function norm(x: number, y: number): { x: number; y: number } {
  const l = Math.hypot(x, y);
  return { x: x / l, y: y / l };
}

export function angleDiff(a: number, b: number): number {
  return Math.atan2(Math.sin(a - b), Math.cos(a - b));
}

export function inArena(t: Tuning, x: number, y: number, margin: number): boolean {
  const s = t.world.arenaSize;
  return x >= margin && y >= margin && x <= s - margin && y <= s - margin;
}

/** Which side of a segment structure's line a point is on (+ or -). */
function sideOf(p: Placeable, x: number, y: number): number {
  return (p.x2 - p.x1) * (y - p.y1) - (p.y2 - p.y1) * (x - p.x1);
}

function sameSide(p: Placeable, ax: number, ay: number, bx: number, by: number): boolean {
  return sideOf(p, ax, ay) * sideOf(p, bx, by) > 0;
}

export function oppositeSides(p: Placeable, ax: number, ay: number, bx: number, by: number): boolean {
  return p.shape === 'segment' && sideOf(p, ax, ay) * sideOf(p, bx, by) < 0;
}

/** A point mirrored across a segment structure's line. */
function reflectPoint(p: Placeable, x: number, y: number): { x: number; y: number } {
  const dx = p.x2 - p.x1;
  const dy = p.y2 - p.y1;
  const len2 = dx * dx + dy * dy || 1;
  const t = ((x - p.x1) * dx + (y - p.y1) * dy) / len2;
  const fx = p.x1 + dx * t;
  const fy = p.y1 + dy * t;
  return { x: 2 * fx - x, y: 2 * fy - y };
}

export function preferredRange({ classId, vars }: Fighter, t: Tuning): number {
  if (classId === 'shifter') return [t.bot.rangePanda, t.bot.rangeGorilla, t.bot.rangeCobra][vars.animal ?? 0];
  if (classId === 'fencer') return t.bot.rangeFencer;
  if (classId === 'dealer') return t.bot.rangeDealer;
  if (classId === 'shinobi') return t.bot.rangeShinobi;
  if (classId === 'sheriff') return t.bot.rangeSheriff;
  if (classId === 'builder') return t.bot.rangeBuilder;
  if (classId === 'frog') return t.bot.rangeFrog;
  if (classId === 'conductor') return t.bot.rangeConductor;
  if (classId === 'slugger') return t.bot.rangeSlugger;
  return t.bot.rangeRefractor;
}

/** How fast this fighter's main weapon flies right now (for leading shots). Infinity = instant. */
export function weaponSpeed(f: Fighter, t: Tuning): number {
  if (f.classId === 'fencer') return t.fencer.cut.edgeSpeed * 0.8; // (it slows down)
  if (f.classId === 'dealer') return t.dealer.ace.speed;
  if (f.classId === 'shinobi') return t.shinobi.shuriken.speed;
  if (f.classId === 'shifter') return (f.vars.animal ?? PANDA) === PANDA ? t.shifter.panda.dart.speed : Infinity;
  if (f.classId === 'sheriff') return t.sheriff.gun.speed;
  if (f.classId === 'builder') return t.builder.nailgun.speed;
  if (f.classId === 'frog') return (t.frog.belch.minSpeed + t.frog.belch.maxSpeed) / 2;
  if (f.classId === 'conductor') return t.conductor.coal.speed;
  if (f.classId === 'slugger') return f.vars.gloveThrowT > 0 ? t.slugger.glove.throwSpeed : t.slugger.ball.hitSpeed;
  if (f.vars.rayOn) return Infinity;
  return t.refractor.shotgun.speed;
}
