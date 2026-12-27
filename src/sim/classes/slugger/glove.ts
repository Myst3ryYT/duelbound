/**
 * SLUGGER - C - Glove (instant, defensive)
 * For a few seconds a glove held up in front catches everything thrown at you: shots, tumbleweeds, flung
 * furniture, a baseball, a bat. When the time is up (or you press C again) it all goes back at the enemy as one
 * throw doing `giveBack` of the total damage caught. It flashes before it's thrown.
 * It can't catch beams, trains or structures, it only covers the front, and melee goes right through it.
 * You walk slowly and can't bat while it's up. Nothing caught = nothing thrown.
 * Fighter variables: gloveT = seconds left, gloveSum = damage caught, gloveThrowT = seconds until the throw.
 * Numbers: tuning.slugger.glove
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { PhysObject } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp, inArc, lerp } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { BALL, ballDamage } from './ball.ts';
import { BAT } from './bat.ts';
import { sameTeam } from '../../teams.ts';

/** How much this would have hurt (0 = it isn't something thrown at us). */
function worth(t: Tuning, o: PhysObject): number {
  if (o.kind === 'sheriff_bramble') return t.sheriff.bramble.damage;
  if (!o.armed) return 0;
  if (o.kind === BALL) return ballDamage(t, o);
  if (o.kind === BAT) return t.slugger.bat.throwDamage * o.power;
  return o.kind.startsWith('builder_furniture') ? t.builder.furniture.flingDamage * o.power : 0;
}

export const glove: AbilityDef = {
  id: 'slugger_glove',
  name: 'Glove',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_slugger_glove',
  cooldown: (t) => t.slugger.glove.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, stunned, dt }) {
    const g = tuning.slugger.glove;
    const v = f.vars;

    // Winding up the throw.
    if (v.gloveThrowT > 0) {
      if (stunned) return;
      v.gloveThrowT -= dt;
      if (v.gloveThrowT > 0) return;
      const damage = v.gloveSum * g.giveBack;
      const size = lerp(g.minSize, g.maxSize, clamp(damage / g.fullSizeAt, 0, 1));
      spawnProjectile(world, tuning, {
        ownerId: f.id,
        kind: 'slugger_return',
        x: f.x + DMath.cos(f.aimAngle) * (f.radius + size),
        y: f.y + DMath.sin(f.aimAngle) * (f.radius + size),
        angle: f.aimAngle,
        speed: g.throwSpeed,
        radius: size,
        damage,
        hitstun: tuning.hitstun.ball,
        from: { x: f.x, y: f.y },
      });
      v.gloveSum = 0;
      emitSound(world, 'glove_throw', f.x, f.y);
      return;
    }

    if (v.gloveT > 0) {
      v.gloveT = pressed ? 0 : Math.max(0, v.gloveT - dt);
      if (!stunned) {
        const caught = (x: number, y: number, size: number, damage: number): boolean => {
          if (damage <= 0 || !inArc(f, f.aimAngle, g.range, g.arcDegrees, x, y, size)) return false;
          v.gloveSum += damage;
          emitFx(world, 'burst', x, y, '#ffffff', 16, 0.2);
          emitSound(world, 'glove_catch', f.x, f.y);
          return true;
        };
        world.projectiles = world.projectiles.filter((p) => sameTeam(world, p.ownerId, f.id) || !caught(p.x, p.y, p.radius, p.damage));
        world.objects = world.objects.filter((o) => sameTeam(world, o.ownerId, f.id) || o.air > 0 || !caught(o.x, o.y, o.radius, worth(tuning, o)));
      }
      if (v.gloveT > 0) return;
      startCooldown(world, f, slot, g.cooldown);
      if (v.gloveSum > 0) {
        v.gloveThrowT = g.throwWarning;
        emitFx(world, 'ring', f.x, f.y, '#ffffff', 70, g.throwWarning);
        emitSound(world, 'hammer_charge', f.x, f.y);
      }
      return;
    }

    if (!pressed || !isReady(f, slot) || v.hand) return;
    v.gloveT = g.time;
    v.gloveSum = 0;
    emitSound(world, 'glove_open', f.x, f.y);
  },
};
