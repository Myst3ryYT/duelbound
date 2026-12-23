/**
 * DJ - RC - Bass Drop (instant, misc)
 * A beat of warning, then a shockwave bursts out of you AND every one of your speakers at the
 * same time. Each one that reaches the enemy hurts them and shoves them away from it, so an enemy
 * caught between two speakers gets hit by both. Loose objects go flying too.
 * Numbers: tuning.dj.bass
 */
import type { AbilityDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { isBuilt } from '../../placeables.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';
import { ownSpeakers } from './speaker.ts';

export const bass: AbilityDef = {
  id: 'dj_bass',
  name: 'Bass Drop',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_dj_bass',
  cooldown: (t) => t.dj.bass.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const b = tuning.dj.bass;
    if (pressed && isReady(f, slot) && !(f.vars.bassT > 0)) {
      f.vars.bassT = b.windup;
      startCooldown(world, f, slot, b.cooldown);
      emitSound(world, 'bass_charge', f.x, f.y);
      return;
    }
    if (!(f.vars.bassT > 0)) return;
    f.vars.bassT -= dt;
    if (f.vars.bassT > 0) return;

    // Drop it!
    const speakers = ownSpeakers(world, f.id).filter((s) => isBuilt(s, tuning));
    const sources = [{ x: f.x, y: f.y, r: f.radius }, ...speakers.map((s) => ({ x: s.x, y: s.y, r: s.radius }))];
    for (const s of speakers) s.timer = 0.3;
    for (const s of sources) {
      emitFx(world, 'ring', s.x, s.y, '#ff4fa0', s.r + b.range, 0.3);
      for (const e of world.fighters) {
        if (e.id === f.id || e.invulnT > 0 || dist(s.x, s.y, e.x, e.y) > s.r + b.range + e.radius) continue;
        applyDamage(world, e, b.damage, f.id);
        applyHitstun(e, tuning.hitstun.bass, tuning.world.tickRate);
        applyKnockback(e, Math.atan2(e.y - s.y, e.x - s.x), b.knockback);
      }
      for (const o of world.objects) {
        if (dist(s.x, s.y, o.x, o.y) > s.r + b.range + o.radius) continue;
        const a = Math.atan2(o.y - s.y, o.x - s.x);
        o.vx = Math.cos(a) * b.objectFling;
        o.vy = Math.sin(a) * b.objectFling;
      }
    }
    emitSound(world, 'bass_drop', f.x, f.y);
  },
};
