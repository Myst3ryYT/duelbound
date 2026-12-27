/**
 * INKWELL - V - Bristle (instant, zone)
 * All his paint starts to bubble, and a moment later every bit of it shoots up as spikes. Whoever stands on it
 * is hurt once, however much of it there is. The paint is used up.
 * Fighter variables: bubbleT = seconds until they come up; on whoever they hit: spikedT = can't be hit by them again yet.
 * Numbers: tuning.inkwell.spikes
 */
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun } from '../../status.ts';
import { emitFeat, emitSound } from '../../events.ts';
import { paintOf } from './paint.ts';

export const SPIKES = 'inkwell_spikes';

export const spikes: AbilityDef = {
  id: 'inkwell_spikes',
  name: 'Bristle',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_inkwell_spikes',
  cooldown: (t) => t.inkwell.spikes.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const s = tuning.inkwell.spikes;
    if (f.vars.bubbleT > 0) {
      f.vars.bubbleT -= dt;
      if (f.vars.bubbleT > 0) return;
      for (const z of paintOf(world, f)) Object.assign(z, { kind: SPIKES, life: s.up, maxLife: s.up });
      emitSound(world, 'ink_spikes', f.x, f.y);
      return;
    }
    if (!pressed || !isReady(f, slot)) return;
    if (!paintOf(world, f).length) return emitSound(world, 'fizzle', f.x, f.y);
    f.vars.bubbleT = s.warning;
    startCooldown(world, f, slot, s.cooldown);
    emitSound(world, 'ink_bubble', f.x, f.y);
  },
};

export const spikesZone: ZoneKindDef = {
  kind: SPIKES,
  onFighter(world, tuning, z, f) {
    if (f.id === z.ownerId || f.invulnT > 0 || f.vars.spikedT > 0) return;
    f.vars.spikedT = 1;
    applyDamage(world, f, tuning.inkwell.spikes.damage, z.ownerId);
    if (f.rootedT > 0) emitFeat(world, 'masterpiece', z.ownerId);
    applyHitstun(f, tuning.hitstun.spikes, tuning.world.tickRate);
    emitSound(world, 'ink_stab', f.x, f.y);
  },
};
