/**
 * DJ - LC - Vinyl (instant, projectile)
 * Hold to throw records. They bounce off the arena walls once. A record that flies into one of
 * your own speakers gets AMPED: the speaker blasts it straight at the enemy, faster and harder
 * (see speaker.ts). The rhythm of your last few throws is remembered for Playback (playback.ts).
 * Numbers: tuning.dj.vinyl
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitSound } from '../../events.ts';

export const vinyl: AbilityDef = {
  id: 'dj_vinyl',
  name: 'Vinyl',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_dj_vinyl',
  cooldown: (t) => t.dj.vinyl.fireInterval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot)) return;
    const v = tuning.dj.vinyl;
    spawnProjectile(world, tuning, {
      ownerId: f.id,
      kind: 'dj_record',
      x: f.x + Math.cos(f.aimAngle) * (f.radius + v.size + 4),
      y: f.y + Math.sin(f.aimAngle) * (f.radius + v.size + 4),
      angle: f.aimAngle,
      speed: v.speed,
      radius: v.size,
      damage: v.damage,
      bounces: v.bounces,
      physics: v.physics,
      from: { x: f.x, y: f.y },
    });
    remember(f, tuning, world.time);
    startCooldown(world, f, slot, v.fireInterval);
    emitSound(world, 'record_throw', f.x, f.y);
  },
};

/** Write a throw into the loop: rec0 is the newest throw's time, rec1 the one before... */
function remember(f: Fighter, tuning: Tuning, time: number): void {
  for (let i = tuning.dj.playback.records - 1; i > 0; i--) f.vars['rec' + i] = f.vars['rec' + (i - 1)] ?? 0;
  f.vars.rec0 = time;
}

/** An amped record leaving a speaker towards (x, y). */
export function blast(world: World, tuning: Tuning, ownerId: number, from: { x: number; y: number }, x: number, y: number, damage: number): void {
  const v = tuning.dj.vinyl;
  const angle = Math.atan2(y - from.y, x - from.x);
  const out = tuning.dj.speaker.radius + v.size;
  spawnProjectile(world, tuning, {
    ownerId,
    kind: 'dj_amped',
    x: from.x + Math.cos(angle) * out,
    y: from.y + Math.sin(angle) * out,
    angle,
    speed: v.speed * v.ampSpeed,
    radius: v.size,
    damage,
    physics: v.physics,
    from,
  });
}
