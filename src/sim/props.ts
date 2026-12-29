/**
 * Crates and barrels: loose things that belong to nobody, for everyone to use. They come up out of the floor like the
 * pillars do, two at a time and mirrored, so it's fair. Hide behind one, shoot it to pieces, kick it at someone (kick.ts),
 * hit it with the Builder's hammer (hardest of all), or parry it when it comes at you (parry.ts).
 * Whoever sent it flying owns it until it slows down again; then it's nobody's (owner 0).
 *   crate:  heavy, hits hard, breaks on whoever it hits, takes more shots.
 *   barrel: rolls much further, bounces off walls, and rolls on after a hit.
 * Numbers: tuning.props. Match rule "Crates and barrels"; off in training.
 */
import type { Tuning } from '../config/tuning.ts';
import type { ObjectKindDef } from './abilities.ts';
import type { World } from './types.ts';
import { applyDamage } from './damage.ts';
import { HEAVY } from './heavy.ts';
import { DMath } from './dmath.ts';
import { emitFx, emitSound } from './events.ts';
import { dist } from './math.ts';
import { spawnObject } from './objects.ts';
import { distanceTo } from './placeables.ts';
import { applyHitstun, applyKnockback } from './status.ts';
import { canHit } from './teams.ts';

export const CRATE = 'arena_crate';
export const BARREL = 'arena_barrel';
export const isProp = (kind: string): boolean => kind === CRATE || kind === BARREL;

const propKind = (kind: string): ObjectKindDef => {
  const mine = (t: Tuning) => (kind === CRATE ? t.props.crate : t.props.barrel);
  return {
    kind,
    solid: true,
    big: true,
    prop: true,
    restitution: (t) => mine(t).bounce,
    pushShare: (t) => mine(t).pushShare,
    shotImpulse: (t) => mine(t).shotImpulse,
    friction: (t, o) => (o.armed ? mine(t).flungFriction : mine(t).friction),
    onTouch(world, tuning, o, f) {
      const m = mine(tuning);
      if (!o.armed || !canHit(world, o.ownerId, f)) return false;
      if (!applyDamage(world, f, m.damage * o.power, o.ownerId, HEAVY)) return false; // (parried: it's on its way back)
      applyHitstun(f, tuning.hitstun.prop, tuning.world.tickRate);
      applyKnockback(f, DMath.atan2(o.vy, o.vx), m.knockback);
      emitSound(world, 'furniture_hit', o.x, o.y);
      emitFx(world, 'burst', o.x, o.y, '#c8a060', o.radius * 2.5, 0.4);
      if (kind === CRATE) return true; // smashed to pieces
      o.armed = 0; // rolls on, harmless
      o.ownerId = 0;
      o.vx *= -0.35;
      o.vy *= -0.35;
      return false;
    },
  };
};
export const PROP_KINDS: ObjectKindDef[] = [propKind(CRATE), propKind(BARREL)];

/** Every tick: what slowed down belongs to nobody again, and now and then two new ones are on their way. */
export function updateProps(world: World, tuning: Tuning, dt: number): void {
  const t = tuning.props;
  for (const o of world.objects) {
    if (!isProp(o.kind) || (!o.armed && !o.ownerId) || DMath.hypot(o.vx, o.vy) >= t.minSpeed) continue;
    o.armed = o.ownerId = 0;
    o.power = 1;
  }
  const s = world.stage;
  if (!world.match || !tuning.rules.props) return;
  s.props -= dt;
  if (s.props > 0) return;
  s.props = t.every;
  const mid = tuning.world.arenaSize / 2;
  const size = mid / 540;
  const most = size > 1 ? t.mostTeams : t.most;
  if (world.objects.filter((o) => isProp(o.kind)).length + 2 > most) return;
  // "Random", from where everyone happens to be standing (like stage.ts).
  const luck = world.fighters.reduce((n, f) => (n * 31 + Math.floor(f.x) * 7 + Math.floor(f.y)) % 100003, world.tick);
  const kind = Math.floor(luck / 16) % 2; // both the same, so neither side gets the better one
  for (let i = 0; i < 16; i++) {
    const a = (((luck + i * 5) % 16) * Math.PI) / 8;
    const far = (t.nearest + ((luck + i * 37) % 100) * 0.01 * (t.furthest - t.nearest)) * size;
    const [dx, dy] = [DMath.cos(a) * far, DMath.sin(a) * far];
    const spots = [[mid + dx, mid + dy], [mid - dx, mid - dy]];
    if (!spots.every(([x, y]) => free(world, x, y, 60))) continue;
    for (const [x, y] of spots) {
      world.zones.push({ id: world.nextId++, ownerId: 0, kind: 'stage_rising', x, y, radius: t.size, life: tuning.stage.warning + 1, maxLife: tuning.stage.warning + 1, vars: { wait: tuning.stage.warning, prop: kind + 1 } });
    }
    return;
  }
}

/** Nothing there, and nothing about to be. */
const free = (world: World, x: number, y: number, room: number): boolean =>
  world.placeables.every((p) => distanceTo(p, x, y) > p.radius + room) &&
  world.objects.every((o) => dist(o.x, o.y, x, y) > o.radius + room) &&
  world.zones.every((z) => z.ownerId !== 0 || dist(z.x, z.y, x, y) > z.radius + room);

/** One comes up at (x, y). `which` = 1 for a crate, 2 for a barrel. */
export function spawnProp(world: World, tuning: Tuning, which: number, x: number, y: number): void {
  const kind = which === 1 ? CRATE : BARREL;
  const { hp } = which === 1 ? tuning.props.crate : tuning.props.barrel;
  spawnObject(world, { ownerId: 0, kind, x, y, vx: 0, vy: 0, radius: tuning.props.size, life: 999, hp, maxHp: hp });
  emitSound(world, 'furniture_build', x, y);
  emitFx(world, 'burst', x, y, '#c8a060', 50, 0.3);
}
