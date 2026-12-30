/**
 * SHIFTER, as a GORILLA: big fists, no patience for buildings.
 *  - LC Swing (hold): left, right, left. Hits everything in front of him.
 *  - RC Thunder Clap: hold to raise his arms, let go once they're up. A shockwave rolls out in front of him: it
 *    shoves people, wrecks what they built, and turns the Panda's bamboo into spears (bamboo.ts).
 *  - C Leap: jumps to the crosshair, further when he's fresh out of a fast roll. Nothing can hit him up there, but
 *    everyone sees where he'll land. He leaves a hole in the floor there, for the Cobra to dive into (cobra.ts).
 * Fresh out of a fast roll everything he does hits harder, for one attack: whatever lands uses the speed up (momentum below).
 * Fighter variables: clapK / leapK = how much harder that clap or leap hits; punchT = seconds until the fist lands, swipeT = swing animation, side = which fist;
 * clapT = seconds his arms have been going up; clappedT = seconds left of the clap itself (looks); leapT = seconds left in the air, leapX0.. / leapX.. = from and to.
 * Numbers: tuning.shifter.gorilla
 */
import { HEAVY, HEAVY_CLOSE, whiff } from '../../heavy.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { AbilityDef, ZoneKindDef } from '../../abilities.ts';
import type { Fighter, World, Zone } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { emitFx, emitSound } from '../../events.ts';
import { clamp, dist, inArc } from '../../math.ts';
import { capZones, spawnZone } from '../../zones.ts';
import { DMath } from '../../dmath.ts';
import { closestPoint } from '../../placeables.ts';
import { hurt } from './animals.ts';
import { smash, targets } from '../shared/melee.ts';
import { splinter } from './bamboo.ts';
import { BAMBOO, busy, GORILLA, HOLE, WAVE } from './names.ts';

/** How much harder he hits with the speed he still has from the Panda's roll (1 = standing still). */
export function momentum(tuning: Tuning, f: Fighter): number {
  const { rushMax, rushTime, rushDamage } = tuning.shifter.swap;
  const v = f.vars;
  if (!(v.rushT > 0)) return 1;
  return 1 + rushDamage * clamp((v.rushK - 1) / Math.max(0.01, rushMax - 1), 0, 1) * Math.min(1, v.rushT / Math.max(0.01, rushTime));
}

/** A hit with speed behind it gets a ring of its own. */
function heavy(world: World, power: number, x: number, y: number): void {
  if (power > 1.2) emitFx(world, 'ring', x, y, '#ff7a5a', 60 + power * 40, 0.3);
}

export const swing: AbilityDef = {
  id: 'shifter_swing',
  name: 'Gorilla Swing',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_swing',
  cooldown: (t) => t.shifter.gorilla.swing.interval,

  update({ world, tuning, fighter: f, slot, held, stunned, dt }) {
    const s = tuning.shifter.gorilla.swing;
    const v = f.vars;
    if (v.punchT > 0) {
      if (stunned || f.pullById || v.dashT > 0) return void (v.punchT = 0);
      v.punchT -= dt;
      if (v.punchT > 0) return;
      v.punchT = 0;
      const reaches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, s.range, s.arcDegrees, x, y, size);
      let hit = smash(world, f, f.x, f.y, reaches, s.structureDamage, s.fling);
      const power = momentum(tuning, f);
      for (const t of targets(world, f, reaches)) {
        hurt(world, t, s.damage * power, f, GORILLA);
        heavy(world, power, t.x, t.y);
        v.rushT = 0;
        applyHitstun(t, tuning.hitstun.gorilla, tuning.world.tickRate);
        applyKnockback(t, DMath.atan2(t.y - f.y, t.x - f.x), s.knockback * power);
        hit = true;
      }
      v.swipeT = s.swingTime;
      v.swipeA = f.aimAngle;
      emitSound(world, hit ? 'gorilla_hit' : 'gorilla_swing', f.x, f.y);
      return;
    }
    if (!held || !isReady(f, slot) || busy(f) || f.pullById) return;
    v.punchT = s.windup;
    v.side = v.side ? 0 : 1;
    startCooldown(world, f, slot, s.interval);
  },
};

export const clap: AbilityDef = {
  id: 'shifter_clap',
  name: 'Thunder Clap',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_clap',
  cooldown: (t) => t.shifter.gorilla.clap.cooldown,

  update({ world, tuning, fighter: f, input, slot, pressed, dt }) {
    const c = tuning.shifter.gorilla.clap;
    const v = f.vars;
    v.clappedT = Math.max(0, (v.clappedT ?? 0) - dt);
    if (!(v.clapT > 0)) {
      if (!pressed || !isReady(f, slot) || busy(f) || f.pullById) return;
      v.clapT = dt;
      v.clapK = momentum(tuning, f); // (what he had when he started, or it would be gone by the time his arms are up)
      return emitSound(world, 'clap_charge', f.x, f.y);
    }
    if (f.stunT > 0 || f.pullById || v.dashT > 0) return void (v.clapT = 0); // interrupted
    if (input.buttons[slot]) {
      const before = v.clapT;
      v.clapT += dt;
      if (before < c.windup && v.clapT >= c.windup) emitSound(world, 'hammer_ready', f.x, f.y);
      return;
    }
    const full = v.clapT >= c.windup;
    v.clapT = 0;
    if (!full) return; // let go too early: he just puts his arms down
    startCooldown(world, f, slot, c.cooldown);
    v.swipeT = v.rushT = 0;
    v.clappedT = 0.25;
    spawnZone(world, { ownerId: f.id, kind: WAVE, x: f.x, y: f.y, radius: 0, life: c.range / c.speed + 0.05, vars: { angle: f.aimAngle, r: 0, power: v.clapK } });
    emitSound(world, 'clap', f.x, f.y);
  },
};

/** The shockwave: a front that rolls out from where he clapped (vars.r = how far it is). Everything it passes is hit once. */
export const wave: ZoneKindDef = {
  kind: WAVE,
  onFighter() {},
  update(world: World, tuning: Tuning, z: Zone, dt: number): void {
    const c = tuning.shifter.gorilla.clap;
    const v = z.vars!;
    const f = world.fighters.find((o) => o.id === z.ownerId);
    if (!f || v.r >= c.range) return;
    const before = v.r;
    v.r = Math.min(c.range, v.r + c.speed * dt);
    const from = { x: z.x, y: z.y, radius: 0 };
    const inside = (x: number, y: number, size: number) => inArc(from, v.angle, v.r, c.arcDegrees, x, y, size);
    /** Is the front going over this right now? (Things stand still, so each is passed in one tick.) */
    const passing = (x: number, y: number, size: number) => {
      const d = dist(z.x, z.y, x, y);
      return d <= v.r && (d > before || before === 0) && inside(x, y, size);
    };
    for (const t of targets(world, f, inside)) {
      if (v['hit' + t.id] || dist(z.x, z.y, t.x, t.y) + t.radius < before) continue;
      v['hit' + t.id] = v.hit = 1;
      hurt(world, t, c.damage * v.power, f, GORILLA, HEAVY);
      heavy(world, v.power, t.x, t.y);
      applyHitstun(t, tuning.hitstun.clap, tuning.world.tickRate);
      applyKnockback(t, DMath.atan2(t.y - z.y, t.x - z.x), c.knockback * v.power);
      emitSound(world, 'gorilla_hit', t.x, t.y);
    }
    if (smash(world, f, z.x, z.y, passing, c.structureDamage, c.fling)) v.hit = 1;
    for (const p of [...world.placeables]) {
      if (p.kind !== BAMBOO || p.ownerId !== f.id) continue;
      const at = closestPoint(p, z.x, z.y);
      if (!passing(at.x, at.y, p.radius)) continue;
      splinter(world, tuning, p, DMath.atan2(p.y - z.y, p.x - z.x));
      v.hit = 1;
    }
    if (v.r >= c.range && !v.hit) whiff(world, tuning, f); // it rolled out without touching anything
  },
};

/** The hole a leap leaves. It does nothing by itself: the Cobra looks for it. */
export const hole: ZoneKindDef = { kind: HOLE, onFighter() {} };

/** Where a leap to (x, y) would come down. */
export function landing(tuning: Tuning, f: Fighter, x: number, y: number): { x: number; y: number } {
  const l = tuning.shifter.gorilla.leap;
  const far = f.vars.rushT > 0 ? clamp(f.vars.rushK, 1, l.rushRange) : 1;
  const k = Math.min(1, (l.range * far) / (dist(f.x, f.y, x, y) || 1));
  const edge = tuning.world.arenaSize - f.radius;
  return { x: clamp(f.x + (x - f.x) * k, f.radius, edge), y: clamp(f.y + (y - f.y) * k, f.radius, edge) };
}

export const leap: AbilityDef = {
  id: 'shifter_leap',
  name: 'Leap',
  type: 'misc',
  activation: 'instant',
  icon: 'icon_shifter_leap',
  cooldown: (t) => t.shifter.gorilla.leap.cooldown,

  update({ world, tuning, fighter: f, slot, pressed, dt }) {
    const l = tuning.shifter.gorilla.leap;
    const v = f.vars;
    if (!(v.leapT > 0)) {
      if (!pressed || !isReady(f, slot) || busy(f) || f.pullById) return;
      const to = landing(tuning, f, f.aimX, f.aimY);
      Object.assign(v, { leapX0: f.x, leapY0: f.y, leapX: to.x, leapY: to.y, leapT: l.time, leapK: momentum(tuning, f), rushT: 0 });
      startCooldown(world, f, slot, l.cooldown);
      emitSound(world, 'leap', f.x, f.y);
    }
    v.leapT = Math.max(0, v.leapT - dt);
    const k = 1 - v.leapT / Math.max(0.01, l.time);
    f.x = v.leapX0 + (v.leapX - v.leapX0) * k;
    f.y = v.leapY0 + (v.leapY - v.leapY0) * k;
    f.kbVx = f.kbVy = 0;
    v.airT = v.leapT;
    if (v.leapT > 0) {
      // Up in the air: nothing touches him, and he can't do anything else.
      f.invulnT = Math.max(f.invulnT, 0.04);
      f.rootedT = Math.max(f.rootedT, 0.04);
      v.recoverT = Math.max(v.recoverT, 0.04);
      return;
    }
    f.invulnT = f.rootedT = v.recoverT = 0;
    const near = (x: number, y: number, size: number) => dist(f.x, f.y, x, y) <= l.radius + size;
    const broke = smash(world, f, f.x, f.y, near, l.structureDamage, l.fling);
    const under = targets(world, f, near);
    for (const t of under) {
      hurt(world, t, l.damage * v.leapK, f, GORILLA, HEAVY_CLOSE);
      applyHitstun(t, tuning.hitstun.clap, tuning.world.tickRate);
      applyKnockback(t, DMath.atan2(t.y - f.y, t.x - f.x), l.knockback * v.leapK);
    }
    heavy(world, v.leapK, f.x, f.y);
    spawnZone(world, { ownerId: f.id, kind: HOLE, x: f.x, y: f.y, radius: l.holeSize, life: l.holeTime });
    capZones(world, f.id, HOLE, 1);
    emitFx(world, 'ring', f.x, f.y, '#0b0b0e', l.radius, 0.3);
    emitSound(world, 'leap_land', f.x, f.y);
    if (!under.length && !broke) whiff(world, tuning, f);
  },
};
