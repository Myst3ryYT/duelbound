/**
 * REFRACTOR - V - Vanish (instant, misc)
 * His own mirrors slowly fade until nobody else can see them, stay that way for a while, and fade back in.
 * They still work exactly the same, and mirrors he places meanwhile fade too. Another Refractor's mirrors
 * are not affected. He keeps seeing a faint outline of his own.
 * Does nothing (and uses no cooldown) without a mirror.
 * Fighter variables: veilT = seconds left of it, fades included.
 * Numbers: tuning.refractor.vanish
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import type { Fighter, Placeable } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitFeat, emitSound } from '../../events.ts';
import { clamp } from '../../math.ts';

/** What the shotgun's pellets are marked with (see vanishedHit). */
export const PELLET = 'refractor_pellet';

export const vanish: AbilityDef = {
  id: 'refractor_vanish',
  name: 'Vanish',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_refractor_vanish',
  cooldown: (t) => t.refractor.vanish.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const n = tuning.refractor.vanish;
    f.vars.veilT = Math.max(0, (f.vars.veilT ?? 0) - dt);
    if (!pressed || !isReady(f, slot)) return;
    if (!world.placeables.some((p) => p.kind === 'refractor_mirror' && p.ownerId === f.id)) return;
    f.vars.veilT = n.fadeOut + n.time + n.fadeIn;
    startCooldown(world, f, slot, n.cooldown);
    emitSound(world, 'mirrors_fade', f.x, f.y);
  },
};

/** How visible a mirror is: 1 = as always, 0 = gone. */
export function mirrorSight(tuning: Tuning, owner: Fighter | undefined, p: Placeable): number {
  const n = tuning.refractor.vanish;
  const left = owner?.vars.veilT ?? 0;
  if (p.kind !== 'refractor_mirror' || !(left > 0)) return 1;
  if (left < n.fadeIn) return 1 - left / n.fadeIn;
  const since = Math.min(n.fadeOut + n.time + n.fadeIn - left, p.age - tuning.build.time); // (a new one starts fading once it's built)
  return clamp(1 - since / Math.max(0.01, n.fadeOut), 0, 1);
}

/** Only for the achievement: hit by a pellet that came off a mirror nobody could see. */
export const vanishedHit: ProjectileHook = (world, tuning, p) => {
  const left = world.fighters.find((f) => f.id === p.ownerId)?.vars.veilT ?? 0;
  const n = tuning.refractor.vanish;
  if (p.doublings > 0 && left > n.fadeIn && left < n.fadeIn + n.time) emitFeat(world, 'glazing', p.ownerId);
};
