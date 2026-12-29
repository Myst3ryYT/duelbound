/**
 * Map events: every now and then the arena itself changes. The spot is marked on the floor first, then
 *   pit:     a hole opens. You can't walk into it, but whoever is knocked, dragged or dashes in falls: that hurts, and a
 *            moment later they climb out at the edge. Shots and trains go straight over it, a long dash can too.
 *   pillars: come up out of the floor. Ordinary cover: they stop walking and shots, and can be shot to pieces.
 * After a while it goes back to normal. Everything is the same for both sides (turn the map around and it looks the same).
 * What happens next is worked out from the fight itself instead of luck, so both computers in an online match agree.
 * Pits, and the marks where something is about to come up, are zones; pillars are structures. Nobody owns them (owner 0).
 * Numbers: tuning.stage. Off in training, and with the match rule "Map events".
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, StageState, World, Zone } from './types.ts';
import type { PlaceableKindDef, ZoneKindDef } from './abilities.ts';
import { applyDamage } from './damage.ts';
import { DMath } from './dmath.ts';
import { emitFx, emitSound } from './events.ts';
import { clamp, dist } from './math.ts';
import { distanceTo, spawnPlaceable } from './placeables.ts';
import { getObjectKind } from './classes/registry.ts';
import { spawnProp } from './props.ts';
import { isDown } from './teams.ts';

export const PIT = 'stage_pit';
export const PILLAR = 'stage_pillar';
const RISING = 'stage_rising'; // the mark where a pillar (or a crate or barrel: props.ts) is about to come up

export const newStage = (tuning: Tuning): StageState => ({ wait: tuning.stage.first, props: tuning.props.first, last: -1 });

/** One thing in an event, seen from the middle of the arena. */
interface Part {
  kind: typeof PIT | typeof RISING;
  x: number;
  y: number;
  r: number;
}

/** `n` parts in a circle around the middle. */
const around = (kind: Part['kind'], n: number, far: number, turn: number, r: number): Part[] =>
  Array.from({ length: n }, (_, i) => ({ kind, x: DMath.cos(turn + (i / n) * Math.PI * 2) * far, y: DMath.sin(turn + (i / n) * Math.PI * 2) * far, r }));

/** Everything that can happen. `size` = how much bigger than a duel's arena this one is, `turn` = some angle. */
const EVENTS: ((t: Tuning['stage'], size: number, turn: number) => Part[])[] = [
  (t, size) => [{ kind: PIT, x: 0, y: 0, r: t.pitSize * size }], // a pit in the middle
  (t, size) => [{ kind: RISING, x: 0, y: 0, r: t.bigPillar * size }], // one huge pillar in the middle
  (t, size, turn) => around(RISING, size > 1 ? 6 : 4, 270 * size, turn, t.pillar), // a ring of pillars
  (t, size, turn) => around(PIT, size > 1 ? 4 : 2, 290 * size, turn, t.smallPit), // pits left and right (or wherever)
  (t, size, turn) => [{ kind: PIT, x: 0, y: 0, r: t.smallPit * size }, ...around(RISING, size > 1 ? 6 : 4, 300 * size, turn, t.pillar)], // both
  (t, size, turn) => [...around(RISING, 2, 130 * size, turn, t.pillar), ...around(RISING, 2, 330 * size, turn, t.pillar)], // a row of pillars
];

/** Count down to the next event, and start it. */
export function updateStage(world: World, tuning: Tuning, dt: number): void {
  const t = tuning.stage;
  const s = world.stage;
  if (!world.match || !tuning.rules.stage) return;
  s.wait -= dt;
  if (s.wait > 0) return;
  s.wait = t.warning + t.lasts + t.every;

  // "Random", from where everyone happens to be standing.
  const luck = world.fighters.reduce((n, f) => (n * 31 + Math.floor(f.x) * 7 + Math.floor(f.y)) % 100003, world.tick);
  let which = luck % EVENTS.length;
  if (which === s.last) which = (which + 1) % EVENTS.length;
  s.last = which;
  const mid = tuning.world.arenaSize / 2;
  for (const p of EVENTS[which](t, mid / 540, ((luck % 8) * Math.PI) / 8)) {
    const life = p.kind === PIT ? t.warning + t.lasts : t.warning + 1; // (a mark goes when its pillar comes up)
    world.zones.push({ id: world.nextId++, ownerId: 0, kind: p.kind, x: mid + p.x, y: mid + p.y, radius: p.r, life, maxLife: life, vars: { wait: t.warning } });
  }
  emitSound(world, 'stage_warning', mid, mid);
}

/** Is this a pit you can fall into right now? (Before that it's only a mark on the floor.) */
export const isOpen = (z: Zone): boolean => z.kind === PIT && !(z.vars!.wait > 0);

export const pitZone: ZoneKindDef = {
  kind: PIT,
  onFighter() {}, // (falling in comes after everyone has moved: see fallIntoPits)
  update(world, _tuning, z, dt) {
    const v = z.vars!;
    if (v.wait > 0) {
      v.wait -= dt;
      if (v.wait > 0) return;
      emitSound(world, 'pit_open', z.x, z.y);
      emitFx(world, 'ring', z.x, z.y, '#0b0b0e', z.radius + 40, 0.35);
      for (const p of world.placeables) if (distanceTo(p, z.x, z.y) < z.radius + p.radius) p.hp = 0; // the floor is gone
    }
    // Things that come to rest over it drop in.
    world.objects = world.objects.filter((o) => {
      if (o.air > 0 || getObjectKind(o.kind)?.flies || dist(o.x, o.y, z.x, z.y) > z.radius - 10 || DMath.hypot(o.vx, o.vy) > 330) return true;
      emitFx(world, 'burst', o.x, o.y, '#85858f', 20, 0.3);
      emitSound(world, 'pit_fall', o.x, o.y);
      return false;
    });
  },
};

export const risingZone: ZoneKindDef = {
  kind: RISING,
  onFighter() {},
  update(world, tuning, z, dt) {
    z.vars!.wait -= dt;
    if (z.vars!.wait > 0) return;
    z.life = 0;
    const t = tuning.stage;
    if (z.vars!.prop) return spawnProp(world, tuning, z.vars!.prop, z.x, z.y);
    for (const p of world.placeables) if (distanceTo(p, z.x, z.y) < z.radius + p.radius) p.hp = 0; // it comes up right through whatever stood here
    const hp = z.radius > t.pillar ? t.bigPillarHp : t.pillarHp;
    spawnPlaceable(world, { ownerId: 0, kind: PILLAR, x: z.x, y: z.y, angle: 0, radius: z.radius, hp, maxHp: hp, breakT: t.lasts });
    emitSound(world, 'pillar_up', z.x, z.y);
    emitFx(world, 'ring', z.x, z.y, '#c9cddb', z.radius + 40, 0.3);
  },
};

export const pillarKind: PlaceableKindDef = { kind: PILLAR, update() {} };

/** On the move by themselves: over a pit, but only if they get to the other side. */
const LEAPING = ['airT', 'leapT', 'vanishT', 'digT', 'mountT', 'dashT', 'rollT', 'stepT', 'coilT', 'lungeGo', 'lungeBack', 'lungeFake'] as const;

/** After everyone has moved: stop them at the edge of a pit, or let them fall in. */
export function fallIntoPits(world: World, tuning: Tuning, f: Fighter, dt: number): void {
  const t = tuning.stage;
  const v = f.vars;
  if (isDown(f)) return;
  if (v.fallT > 0) {
    // Down there: nothing can touch them, and they can't do anything.
    v.fallT -= dt;
    f.kbVx = f.kbVy = 0;
    f.x = v.fallX;
    f.y = v.fallY;
    f.stunT = f.invulnT = Math.max(0.03, v.fallT);
    if (v.fallT > 0) return;
    v.fallT = f.stunT = 0;
    f.invulnT = t.fallSafe;
    // Out again, on the side they fell in from.
    f.x = clamp(v.outX, f.radius, tuning.world.arenaSize - f.radius);
    f.y = clamp(v.outY, f.radius, tuning.world.arenaSize - f.radius);
    emitSound(world, 'pit_out', f.x, f.y);
    return;
  }
  for (const z of world.zones) {
    if (!isOpen(z)) continue;
    const d = dist(f.x, f.y, z.x, z.y);
    if (d >= z.radius || LEAPING.some((k) => v[k] > 0) || world.fighters.some((o) => o.vars.hookId === f.id)) continue;
    const nx = d > 0.01 ? (f.x - z.x) / d : 1;
    const ny = d > 0.01 ? (f.y - z.y) / d : 0;
    if (d > z.radius - t.edge && !f.pullById && DMath.hypot(f.kbVx, f.kbVy) < 150) {
      f.x = z.x + nx * z.radius; // just walking: the edge stops you
      f.y = z.y + ny * z.radius;
      continue;
    }
    if (d > z.radius - t.edge) continue; // (on the way in: a moment more)
    v.fallT = t.fallTime;
    v.fallX = f.x;
    v.fallY = f.y;
    v.outX = z.x + nx * (z.radius + f.radius + 6);
    v.outY = z.y + ny * (z.radius + f.radius + 6);
    v.flungBy = v.pullHold = v.tiedT = v.pinnedT = f.pullById = f.kbVx = f.kbVy = f.rootedT = 0;
    f.stunT = f.invulnT = t.fallTime;
    emitSound(world, 'pit_fall', f.x, f.y);
    applyDamage(world, f, t.fallDamage, f.id);
  }
}

/** Would something `r` big at (x, y) be over a pit, or where one is about to open? Nothing can be built there. */
export const overPit = (world: World, x: number, y: number, r: number): boolean => world.zones.some((z) => z.kind === PIT && dist(x, y, z.x, z.y) < z.radius + r);
