/**
 * SHINOBI - V - Blade (instant, defensive)
 * He draws a sword for a moment and everything thrown at him, from any side, is knocked back towards his
 * crosshair, a little scattered. What he sends back is his, and hurts as much as it would have hurt him.
 * Ropes and chains (the Sheriff's lasso, the Conductor's chain) are cut in two.
 * It doesn't stop beams, trains or anyone who walks up to him, and he can't attack while it's out.
 * Fighter variables: bladeT = seconds left, bladeHitT = seconds since he hit something (looks only).
 * Numbers: tuning.shinobi.blade
 */
import type { AbilityDef, ProjectileHook } from '../../abilities.ts';
import type { World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { distToSegment } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { busy } from './busy.ts';
import { sameTeam } from '../../teams.ts';

/** What a shot he sent back is marked with. (Its own special effect is gone: a stolen ace doesn't stick.) */
export const RETURNED = 'shinobi_returned';

export const blade: AbilityDef = {
  id: 'shinobi_blade',
  name: 'Blade',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shinobi_blade',
  cooldown: (t) => t.shinobi.blade.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned, dt }) {
    const b = tuning.shinobi.blade;
    const v = f.vars;
    v.bladeHitT = (v.bladeHitT ?? 9) + dt;
    if (!(v.bladeT > 0)) {
      if (!pressed || !isReady(f, slot) || busy(f)) return;
      v.bladeT = b.time;
      startCooldown(world, f, slot, b.cooldown);
      emitSound(world, 'blade_draw', f.x, f.y);
    }
    v.bladeT = stunned ? 0 : Math.max(0, v.bladeT - dt); // a stun knocks it out of his hand
    if (!(v.bladeT > 0)) return;

    /** Does something moving like this touch the sword before the next tick? (So nothing is too fast for it.) */
    const reaches = (o: { x: number; y: number; vx: number; vy: number; radius: number }) =>
      distToSegment(f.x, f.y, o.x, o.y, o.x + o.vx * dt * 1.5, o.y + o.vy * dt * 1.5) < f.radius + b.reach + o.radius;
    const knock = (o: { id: number; x: number; y: number; vx: number; vy: number; ownerId: number }, speed: number) => {
      const a = f.aimAngle + scatter(world, o.id) * ((b.scatter * Math.PI) / 180);
      o.ownerId = f.id;
      o.x = f.x + DMath.cos(a) * (f.radius + 10);
      o.y = f.y + DMath.sin(a) * (f.radius + 10);
      o.vx = DMath.cos(a) * speed;
      o.vy = DMath.sin(a) * speed;
      v.bladeHitT = 0;
      emitFx(world, 'burst', o.x, o.y, '#ffffff', 18, 0.2);
      emitSound(world, 'blade_deflect', f.x, f.y);
    };

    world.projectiles = world.projectiles.filter((p) => {
      if (sameTeam(world, p.ownerId, f.id) || !reaches(p)) return true;
      if (p.behavior === 'lasso' || p.behavior === 'tie') {
        v.bladeHitT = 0;
        emitSound(world, 'blade_deflect', f.x, f.y);
        return false; // cut in two
      }
      knock(p, Math.max(p.startSpeed, b.minSpeed));
      p.behavior = RETURNED;
      p.splits = false;
      p.traveled = 0;
      p.startSpeed = Math.max(p.startSpeed, b.minSpeed);
      p.life = Math.max(p.life, 1.2);
      return true;
    });
    // Tumbleweeds, flung furniture, a baseball, a bat.
    for (const o of world.objects) {
      if (sameTeam(world, o.ownerId, f.id) || o.air > 0 || (!o.armed && o.kind !== 'sheriff_bramble') || DMath.hypot(o.vx, o.vy) < 100 || !reaches(o)) continue;
      knock(o, Math.max(DMath.hypot(o.vx, o.vy), b.minSpeed));
      o.armed = 1;
      o.curveT = 0;
      o.life = Math.min(o.life, tuning.kick.takenLife); // (long enough to fly, not long enough to pile up)
    }
  },
};

/** A random-looking number from -0.5 to 0.5, worked out so it's the same on every computer. */
const scatter = (world: World, id: number): number => ((world.tick * 37 + id * 53) % 101) / 100 - 0.5;

export const returnedHit: ProjectileHook = (world, _tuning, p) => emitFeat(world, 'returned', p.ownerId);
