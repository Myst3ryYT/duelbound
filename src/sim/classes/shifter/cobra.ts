/**
 * SHIFTER, as a COBRA: quick, quiet, and it only has to touch you once.
 *  - LC Bite (hold): short and narrow, but it leaves venom that keeps hurting for a while. Another bite starts the venom over.
 *  - RC Coil: springs at the crosshair and wraps around whoever it hits: they can't move or do anything. The coil stays
 *    when he swaps, and the Gorilla is next: that's the moment to clap. Miss, and he lies there for a moment.
 *  - C Shed Skin: slips out of everything that's on him (ropes, cards, venom, a dagger) and slithers off fast. The
 *    empty skin stays behind and stops shots.
 * Fighter variables: biteT = bite animation; coilT = seconds of the spring left (first coil.windup, then the jump), coilX / coilY = its direction;
 * shedT = seconds of running fast. On the target: venomT = seconds of venom left, venomBy = whose, coiledT = seconds held (looks).
 * Numbers: tuning.shifter.cobra
 */
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, PlaceableKindDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, World } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { spawnPlaceable } from '../../placeables.ts';
import { emitFx, emitSound } from '../../events.ts';
import { dist, inArc } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { isDown } from '../../teams.ts';
import { hurt } from './animals.ts';
import { smash, targets } from '../shared/melee.ts';
import { busy, COBRA, SKIN } from './names.ts';

function poison(tuning: Tuning, t: Fighter, by: Fighter): void {
  if (!(t.vars.venomT > 0)) t.vars.venomNext = tuning.shifter.cobra.venom.every;
  t.vars.venomT = tuning.shifter.cobra.venom.time;
  t.vars.venomBy = by.id;
}

export const bite: AbilityDef = {
  id: 'shifter_bite',
  name: 'Bite',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_bite',
  cooldown: (t) => t.shifter.cobra.bite.interval,

  update({ world, tuning, fighter: f, slot, held }) {
    if (!held || !isReady(f, slot) || busy(f) || f.pullById) return;
    const b = tuning.shifter.cobra.bite;
    const reaches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, b.range, b.arcDegrees, x, y, size);
    const hit = targets(world, f, reaches);
    for (const t of hit) {
      hurt(world, t, b.damage, f, COBRA);
      poison(tuning, t, f);
    }
    smash(world, f, f.x, f.y, reaches, b.structureDamage, b.fling);
    f.vars.biteT = b.biteTime;
    f.vars.biteA = f.aimAngle;
    startCooldown(world, f, slot, b.interval);
    emitSound(world, hit.length ? 'cobra_bite' : 'cobra_snap', f.x, f.y);
  },
};

export const coil: AbilityDef = {
  id: 'shifter_coil',
  name: 'Coil',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_coil',
  cooldown: (t) => t.shifter.cobra.coil.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const c = tuning.shifter.cobra.coil;
    const v = f.vars;
    const jump = c.distance / c.speed; // seconds the spring itself takes
    if (!(v.coilT > 0)) {
      if (!pressed || !isReady(f, slot) || busy(f) || f.pullById) return;
      v.coilT = c.windup + jump;
      startCooldown(world, f, slot, c.cooldown);
      return emitSound(world, 'cobra_hiss', f.x, f.y);
    }
    if (f.stunT > 0 || f.pullById) return void (v.coilT = 0); // interrupted
    if (v.coilT > jump) {
      v.coilX = DMath.cos(f.aimAngle); // (he can still turn while he's drawing back)
      v.coilY = DMath.sin(f.aimAngle);
    }
    f.rootedT = Math.max(f.rootedT, dt * 2);
    v.coilT -= dt;
    if (v.coilT > jump) return;
    f.x += v.coilX * c.speed * dt;
    f.y += v.coilY * c.speed * dt;
    const [t] = targets(world, f, (x, y, s) => dist(f.x, f.y, x, y) <= f.radius + s + c.reach);
    if (t) {
      v.coilT = f.rootedT = 0;
      hurt(world, t, c.damage, f, COBRA);
      poison(tuning, t, f);
      t.stunT = Math.max(t.stunT, c.hold);
      t.vars.coiledT = c.hold;
      emitSound(world, 'cobra_coil', t.x, t.y);
    } else if (v.coilT <= 0) {
      v.coilT = 0;
      v.recoverT = v.dizzyT = c.missTime;
      emitSound(world, 'lunge_miss', f.x, f.y);
    }
  },
};

export const shed: AbilityDef = {
  id: 'shifter_shed',
  name: 'Shed Skin',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_shed',
  cooldown: (t) => t.shifter.cobra.shed.cooldown,

  update({ world, tuning, fighter: f, slot, pressed }) {
    if (!pressed || !isReady(f, slot) || busy(f)) return;
    const s = tuning.shifter.cobra.shed;
    const v = f.vars;
    spawnPlaceable(world, { ownerId: f.id, kind: SKIN, x: f.x, y: f.y, angle: 0, radius: s.size, ownerPasses: true, hp: s.hp, maxHp: s.hp, breakT: s.life });
    // Everything stuck on him stays with the skin.
    f.pullById = f.rootedT = v.pullHold = v.pinnedT = v.aces = v.flushT = v.daggerT = v.venomT = v.markUntil = 0;
    v.shedT = s.time;
    f.invulnT = Math.max(f.invulnT, s.safe);
    startCooldown(world, f, slot, s.cooldown);
    emitFx(world, 'burst', f.x, f.y, '#e8e0c8', 50, 0.3);
    emitSound(world, 'cobra_shed', f.x, f.y);
  },
};

export const skin: PlaceableKindDef = { kind: SKIN, update() {} };

/** Not a patch on the floor at all: zones have a hook that runs for every fighter, and venom needs one. */
export const venom: ZoneKindDef = {
  kind: 'shifter_venom',
  onFighter() {},
  always(world: World, tuning: Tuning, f: Fighter, dt: number): void {
    const v = f.vars;
    if (v.coiledT > 0) v.coiledT = f.stunT > 0 ? Math.max(0, v.coiledT - dt) : 0;
    if (!(v.venomT > 0) || isDown(f)) return;
    v.venomT = Math.max(0, v.venomT - dt);
    v.venomNext -= dt;
    if (v.venomNext > 0) return;
    v.venomNext += tuning.shifter.cobra.venom.every;
    hurt(world, f, tuning.shifter.cobra.venom.damage, world.fighters.find((o) => o.id === v.venomBy), COBRA);
    emitFx(world, 'burst', f.x, f.y - 10, '#9be84a', 10, 0.25);
  },
};
