/**
 * DJ - C - Speaker (instant, placeable) - stored uses
 * Hold C to see where it will go, let go to put it down (a tap places it right away).
 * A speaker is solid cover, and everything else the DJ does runs through it:
 *   Vinyl      records thrown into it are blasted at the enemy, amped
 *   Bass Drop  it thumps along with you
 *   Playback   it replays your last throws
 *   Crossfade  you swap places with it
 * The enemy can shoot it down.
 * Numbers: tuning.dj.speaker
 */
import type { Tuning } from '../../../config/tuning.ts';
import { holdToPlace, startCooldown, type AbilityDef, type PlaceableKindDef } from '../../abilities.ts';
import type { Fighter, Placeable, World } from '../../types.ts';
import { canPlaceAt, isBuilt, removePlaceable, spawnPlaceable } from '../../placeables.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp, dist } from '../../math.ts';
import { blast } from './vinyl.ts';

/** Where the speaker goes when aiming at (x, y): the crosshair, but no further than its range. */
function spot(f: Fighter, tuning: Tuning, x: number, y: number): { x: number; y: number } {
  const s = tuning.dj.speaker;
  const size = tuning.world.arenaSize;
  const d = dist(f.x, f.y, x, y) || 1;
  const k = Math.min(1, s.range / d);
  return { x: clamp(f.x + (x - f.x) * k, s.radius, size - s.radius), y: clamp(f.y + (y - f.y) * k, s.radius, size - s.radius) };
}

export const speaker: AbilityDef = {
  id: 'dj_speaker',
  name: 'Speaker',
  type: 'placeable',
  activation: 'instant',
  icon: 'icon_dj_speaker',
  cooldown: (t) => t.dj.speaker.chargeTime,
  charges: (t) => t.dj.speaker.charges,

  preview(world, tuning, f, x, y) {
    const p = spot(f, tuning, x, y);
    const r = tuning.dj.speaker.radius;
    return { sprite: 'dj_speaker', ...p, angle: 0, radius: r, valid: canPlaceAt(world, tuning, p.x, p.y, r) };
  },

  update(ctx) {
    if (!holdToPlace(ctx)) return;
    const { world, tuning, fighter: f, slot } = ctx;
    const s = tuning.dj.speaker;
    const p = spot(f, tuning, f.aimX, f.aimY);
    if (!canPlaceAt(world, tuning, p.x, p.y, s.radius)) {
      emitSound(world, 'fizzle', p.x, p.y);
      return;
    }
    const mine = ownSpeakers(world, f.id);
    if (mine.length >= s.maxSpeakers) removePlaceable(world, mine[0]);
    spawnPlaceable(world, { ownerId: f.id, kind: 'dj_speaker', ...p, angle: 0, radius: s.radius, hp: s.hp, maxHp: s.hp, breakT: s.life });
    startCooldown(world, f, slot, s.chargeTime);
    emitSound(world, 'speaker_place', p.x, p.y);
  },
};

/** This DJ's speakers, oldest first. */
export function ownSpeakers(world: World, ownerId: number): Placeable[] {
  return world.placeables.filter((p) => p.kind === 'dj_speaker' && p.ownerId === ownerId);
}

export const speakerKind: PlaceableKindDef = {
  kind: 'dj_speaker',
  update(sp, world, tuning, dt) {
    sp.timer = Math.max(0, sp.timer - dt); // how long the cone still wobbles (looks only)
    if (!isBuilt(sp, tuning)) return;
    // Catch the owner's records and blast them at the enemy.
    const v = tuning.dj.vinyl;
    const enemy = world.fighters.find((f) => f.id !== sp.ownerId);
    if (!enemy) return;
    const caught = world.projectiles.filter((p) => p.kind === 'dj_record' && p.ownerId === sp.ownerId && dist(p.x, p.y, sp.x, sp.y) < sp.radius + p.radius);
    if (!caught.length) return;
    world.projectiles = world.projectiles.filter((p) => !caught.includes(p));
    for (const p of caught) blast(world, tuning, sp.ownerId, sp, enemy.x, enemy.y, p.damage * v.ampDamage);
    sp.timer = 0.2;
    emitSound(world, 'record_amp', sp.x, sp.y);
    emitFx(world, 'burst', sp.x, sp.y, '#ff4fa0', 24, 0.2);
  },
};
