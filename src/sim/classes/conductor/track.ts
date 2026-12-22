/**
 * CONDUCTOR - C - Lay Track (instant, misc)
 * Lays rails from wall to wall, running through you and your crosshair. Tracks don't
 * block anything. On your own track you walk faster, your coal catches fire (coal.ts),
 * you can grind (grind.ts), and the train runs along it (train.ts).
 * Numbers: tuning.conductor.track
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { capZones, distToZone, spawnZone } from '../../zones.ts';
import { emitFx, emitSound } from '../../events.ts';
import { updateTrain } from './train.ts';

export const track: AbilityDef = {
  id: 'conductor_track',
  name: 'Lay Track',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_conductor_track',
  cooldown: (t) => t.conductor.track.chargeTime,
  charges: (t) => t.conductor.track.charges,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot)) return;
    const tr = tuning.conductor.track;
    const dx = Math.cos(f.aimAngle);
    const dy = Math.sin(f.aimAngle);
    const ahead = toWall(tuning.world.arenaSize, f.x, f.y, dx, dy);
    const behind = toWall(tuning.world.arenaSize, f.x, f.y, -dx, -dy);
    // It starts behind you and runs the way you're aiming: that's the way the train will go.
    spawnZone(world, {
      ownerId: f.id,
      kind: 'conductor_track',
      x: f.x - dx * behind,
      y: f.y - dy * behind,
      x2: f.x + dx * ahead,
      y2: f.y + dy * ahead,
      radius: tr.width,
      life: tr.life,
      vars: { warnT: 0, head: -1 }, // no train yet
    });
    capZones(world, f.id, 'conductor_track', tr.maxTracks);
    startCooldown(world, f, slot, tr.chargeTime);
    emitSound(world, 'track_lay', f.x, f.y);
  },
};

/** How far from (x, y) the arena wall is, going in direction (dx, dy). */
function toWall(size: number, x: number, y: number, dx: number, dy: number): number {
  const tx = dx > 0 ? (size - x) / dx : dx < 0 ? -x / dx : Infinity;
  const ty = dy > 0 ? (size - y) / dy : dy < 0 ? -y / dy : Infinity;
  return Math.min(tx, ty);
}

/** This fighter's tracks. */
export function ownTracks(world: World, f: Fighter): Zone[] {
  return world.zones.filter((z) => z.kind === 'conductor_track' && z.ownerId === f.id);
}

export const trackZone: ZoneKindDef = {
  kind: 'conductor_track',

  onFighter(_world, tuning, z, f) {
    if (f.id === z.ownerId) f.vars.speedMult = tuning.conductor.track.ownSpeedMult;
  },

  update(world: World, tuning: Tuning, z: Zone, dt: number) {
    // Set the owner's coal on fire when it touches the rails.
    const c = tuning.conductor.coal;
    for (const p of world.projectiles) {
      if (p.kind !== 'conductor_coal' || p.ownerId !== z.ownerId || distToZone(z, p.x, p.y) > z.radius) continue;
      p.kind = 'conductor_ember';
      p.damage *= c.stokedDamage;
      p.damageFar *= c.stokedDamage;
      p.radius = c.stokedSize;
      p.vx *= c.stokedSpeed;
      p.vy *= c.stokedSpeed;
      emitFx(world, 'burst', p.x, p.y, '#ff9a3a', 22, 0.2);
      emitSound(world, 'coal_ignite', p.x, p.y);
    }
    updateTrain(world, tuning, z, dt);
  },
};
