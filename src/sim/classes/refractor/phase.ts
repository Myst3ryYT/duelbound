/**
 * REFRACTOR - V - Phase (instant, misc)
 * His own mirrors turn see-through for a while: every shot (his, and theirs) flies straight through them, and so
 * does the Mind Ray. People still can't walk through. Press it again to make them solid early, for a bounce
 * nobody saw coming: what's already past a mirror comes back off the next one.
 * Another Refractor's mirrors are not affected. Does nothing (and uses no cooldown) without a mirror.
 * Fighter variables: phaseT = seconds left of it (isPhased in placeables.ts is what shots ask).
 * Numbers: tuning.refractor.phase
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitFeat, emitSound } from '../../events.ts';

/** What the shotgun's pellets are marked with (see phasedHit). */
export const PELLET = 'refractor_pellet';

export const phase: AbilityDef = {
  id: 'refractor_phase',
  name: 'Phase',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_refractor_phase',
  cooldown: (t) => t.refractor.phase.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const n = tuning.refractor.phase;
    const v = f.vars;
    if (v.phaseT > 0) {
      v.phaseT = Math.max(0, v.phaseT - dt);
      if (pressed) v.phaseT = 0;
      if (v.phaseT <= 0) emitSound(world, 'mirrors_solid', f.x, f.y);
      return;
    }
    if (!pressed || !isReady(f, slot)) return;
    if (!world.placeables.some((p) => p.kind === 'refractor_mirror' && p.ownerId === f.id)) return;
    v.phaseT = n.time;
    startCooldown(world, f, slot, n.cooldown);
    emitSound(world, 'mirrors_fade', f.x, f.y);
  },
};

/** Only for the achievement: a pellet that had doubled off a mirror hits someone while his mirrors are see-through. */
export const phasedHit: ProjectileHook = (world, _tuning, p) => {
  if (p.doublings > 0 && (world.fighters.find((f) => f.id === p.ownerId)?.vars.phaseT ?? 0) > 0) emitFeat(world, 'glazing', p.ownerId);
};
