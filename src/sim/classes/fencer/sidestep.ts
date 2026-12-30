/**
 * FENCER - C - Sidestep (instant, misc)
 * A quick hop to the side of where he's aiming (the side he's walking to). Nothing can hit him during it, and
 * he keeps a lunge he's charging. If something was about to hit him, that's a perfect one: his next lunge is fully
 * charged from the start.
 * Pressed during a dash, or while he's still skidding out of one, it's a FLASH STEP: a very fast, long one the way he's
 * walking, untouchable all the way. (Structures still stop him.)
 * Fighter variables: stepT = seconds left of the hop, stepDX / stepDY = direction, stepX / stepY = where it began, stepSide = which side,
 * stepSpeed = how fast he goes, stepFlash = 1 for a flash step, riposteT = seconds left to use the free charge.
 * Numbers: tuning.fencer.step
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { startSlide } from '../../movement.ts';
import { wayTo } from '../../placeables.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { canHit, sameTeam } from '../../teams.ts';

export const sidestep: AbilityDef = {
  id: 'fencer_step',
  name: 'Sidestep',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_fencer_step',
  cooldown: (t) => t.fencer.step.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const s = tuning.fencer.step;
    const v = f.vars;
    if (v.stepT > 0) {
      const time = Math.min(dt, v.stepT);
      const [mx, my] = [v.stepDX * v.stepSpeed * time, v.stepDY * v.stepSpeed * time];
      const way = wayTo(world, f, f.x + mx, f.y + my);
      f.x += mx * way;
      f.y += my * way;
      v.stepT -= dt;
      if (v.stepT <= 0) {
        f.rootedT = 0;
        if (v.stepFlash) startSlide(world, tuning, f, v.stepDX, v.stepDY);
      }
      if (!(v.riposteT > 0) && closeCall(world, tuning, f)) {
        v.riposteT = s.riposteTime;
        if (v.lungeT > 0) v.lungeT = Math.max(v.lungeT, tuning.fencer.lunge.chargeTime); // already charging: it's full now
        emitFx(world, 'ring', f.x, f.y, '#ffffff', 60, 0.3);
        emitSound(world, 'riposte', f.x, f.y);
      }
      return;
    }
    if (!pressed || !isReady(f, slot) || f.stunT > 0 || f.hitstunT > 0 || f.pullById || v.lungeGo > 0 || v.lungeBack > 0) return;
    const ax = DMath.cos(f.aimAngle);
    const ay = DMath.sin(f.aimAngle);
    const across = input.moveX * -ay + input.moveY * ax; // > 0 = walking to his right
    v.stepSide = Math.abs(across) > 0.2 ? Math.sign(across) : -(v.stepSide || -1);
    v.stepDX = -ay * v.stepSide;
    v.stepDY = ax * v.stepSide;
    v.stepT = s.duration;
    v.stepSpeed = s.distance / s.duration;
    v.stepFlash = v.dashT > 0 || v.slideX || v.slideY ? 1 : 0;
    if (v.stepFlash) {
      const len = DMath.hypot(input.moveX, input.moveY);
      v.stepDX = len > 0.01 ? input.moveX / len : v.dashDX;
      v.stepDY = len > 0.01 ? input.moveY / len : v.dashDY;
      v.stepT = s.flashTime;
      v.stepSpeed = s.flashDistance / s.flashTime;
      v.dashT = v.slideX = v.slideY = 0; // (the dash is over)
    }
    v.stepX = f.x;
    v.stepY = f.y;
    f.rootedT = v.stepT;
    f.invulnT = Math.max(f.invulnT, s.invincible, v.stepT);
    startCooldown(world, f, slot, s.cooldown);
    emitSound(world, v.stepFlash ? 'flash_step' : 'sidestep', f.x, f.y);
  },
};

/** Would he have been hit if he'd stayed where he was? (A shot or thrown thing passing that spot, or a swing or lunge at it.) */
function closeCall(world: World, tuning: Tuning, f: Fighter): boolean {
  const s = tuning.fencer.step;
  const near = (x: number, y: number, size: number) => dist(x, y, f.vars.stepX, f.vars.stepY) < f.radius + size + s.closeCall;
  return (
    world.projectiles.some((p) => !sameTeam(world, p.ownerId, f.id) && near(p.x, p.y, p.radius)) ||
    world.objects.some((o) => !sameTeam(world, o.ownerId, f.id) && o.air <= 0 && (o.armed > 0 || o.kind === 'sheriff_bramble') && near(o.x, o.y, o.radius)) ||
    world.fighters.some((e) => canHit(world, f.id, e) && (e.vars.strikeT > 0 || e.vars.batSwingT > 0 || e.vars.lungeGo > 0 || e.vars.cutT > 0) && near(e.x, e.y, e.radius + 60))
  );
}
