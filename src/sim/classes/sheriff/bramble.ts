/**
 * SHERIFF - C - Bramble (short wind-up, object)
 * Rolls a tumbleweed together in his hands for a moment, then it pops out, thrown in the direction you're aiming.
 * Two are stored up, like mirrors (one comes back every chargeTime seconds).
 * Shooting it knocks it around; it bounces off walls and structures.
 * Touching it hurts and stuns the enemy (the Sheriff's own tumbleweed leaves him alone):
 * they stop dead and are stunned, and the tumbleweed is used up.
 * Numbers: tuning.sheriff.bramble
 */
import type { AbilityDef, ObjectKindDef } from '../../abilities.ts';
import { conjure, startCooldown } from '../../abilities.ts';
import { spawnObject } from '../../objects.ts';
import { applyDamage } from '../../damage.ts';
import { emitFeat, emitFx, emitSound } from '../../events.ts';
import { stun } from '../../status.ts';
import { DMath } from '../../dmath.ts';
import { canHit } from '../../teams.ts';

export const bramble: AbilityDef = {
  id: 'sheriff_bramble',
  name: 'Bramble',
  type: 'object',
  activation: 'instant',
  icon: 'icon_sheriff_bramble',
  cooldown: (t) => t.sheriff.bramble.chargeTime,
  charges: (t) => t.sheriff.bramble.charges,

  update(ctx) {
    const { world, tuning, fighter: f, slot } = ctx;
    const b = tuning.sheriff.bramble;
    if (f.vars.mountT > 0) return void (f.vars.conjT = 0); // (not from the horse)
    if (!conjure(ctx, b.windup)) return;
    const dirX = DMath.cos(f.aimAngle);
    const dirY = DMath.sin(f.aimAngle);
    spawnObject(world, {
      ownerId: f.id,
      kind: 'sheriff_bramble',
      x: f.x + dirX * b.spawnDistance,
      y: f.y + dirY * b.spawnDistance,
      vx: dirX * b.tossSpeed,
      vy: dirY * b.tossSpeed,
      radius: b.size,
      life: b.life,
    });
    startCooldown(world, f, slot, b.chargeTime);
    emitSound(world, 'bramble_spawn', f.x, f.y);
    emitFx(world, 'burst', f.x + dirX * b.spawnDistance, f.y + dirY * b.spawnDistance, '#c8a060', b.size * 1.5, 0.2);
  },
};

/** How a tumbleweed behaves as a physics object. */
export const brambleObject: ObjectKindDef = {
  kind: 'sheriff_bramble',
  big: true,
  restitution: (t) => t.sheriff.bramble.restitution,
  friction: (t) => t.sheriff.bramble.friction,
  weight: (t) => t.sheriff.bramble.weight,
  onTouch(world, tuning, o, f) {
    if (!canHit(world, o.ownerId, f)) return false; // your own team's tumbleweed rolls right past you
    const b = tuning.sheriff.bramble;
    applyDamage(world, f, b.damage, o.ownerId);
    if (f.pullById === o.ownerId) emitFeat(world, 'hogtied', o.ownerId);
    stun(world, f, b.stun); // stopped dead
    f.vx = 0;
    f.vy = 0;
    emitSound(world, 'bramble_hit', o.x, o.y);
    emitFx(world, 'burst', o.x, o.y, '#c8a060', o.radius * 2, 0.35);
    return true; // the tumbleweed is used up
  },
};
