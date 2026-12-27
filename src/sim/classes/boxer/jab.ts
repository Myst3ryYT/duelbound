/**
 * BOXER - LC - Spring Glove (hold, projectile), and his fists in the ring (click, melee)
 * Out in the open he only has a glove on a spring: it shoots out, slows down, and doesn't get very far.
 * Once his ring has caught someone (ring.ts) it's fists instead: one punch per click, as fast as he can click, in
 * combinations: right, right, left hook... The last punch of each hits harder. They hardly shove, and every punch pulls him a step along.
 * Footwork: every hit brings his dash and his Step In back sooner.
 * Fighter variables: fists = 1 while he has someone in his ring (set by ring.ts), comboN / comboI = which combination
 * and which punch of it is next, jabGap = seconds until he starts a new one, punchAsk = seconds a click still counts.
 * Looks only: jabT = seconds left of the punch, jabA = its direction, jabKind = which punch it was (PUNCHES).
 * Numbers: tuning.boxer.spring, tuning.boxer.punch, tuning.boxer.footwork
 */
import type { AbilityContext, AbilityDef } from '../../abilities.ts';
import type { Tuning } from '../../../config/tuning.ts';
import type { Fighter } from '../../types.ts';
import { isReady, startCooldown } from '../../abilities.ts';
import { applyDamage } from '../../damage.ts';
import { applyHitstun, applyKnockback } from '../../status.ts';
import { spawnProjectile } from '../../projectiles.ts';
import { emitFeat, emitSound } from '../../events.ts';
import { inArc } from '../../math.ts';
import { DMath } from '../../dmath.ts';
import { smash, targets } from '../shared/melee.ts';
import { darting } from './stepIn.ts';

/** Every kind of punch. `hand`: 1 = right, -1 = left. */
export const PUNCHES = [
  { hand: 1, way: 'straight' },
  { hand: -1, way: 'straight' },
  { hand: 1, way: 'hook' },
  { hand: -1, way: 'hook' },
  { hand: 1, way: 'upper' },
  { hand: -1, way: 'upper' },
] as const;
const [RIGHT, LEFT, RIGHT_HOOK, LEFT_HOOK, RIGHT_UPPER, LEFT_UPPER] = PUNCHES.map((_, i) => i);
/** His combinations, one after the other. */
const COMBOS = [
  [RIGHT, RIGHT, LEFT_HOOK],
  [LEFT, RIGHT, LEFT, RIGHT_UPPER],
  [LEFT, LEFT, RIGHT_HOOK],
  [RIGHT, LEFT, RIGHT, LEFT_UPPER],
];

export const fists = (f: Fighter): boolean => f.vars.fists > 0;

export const jab: AbilityDef = {
  id: 'boxer_jab',
  name: 'Spring Glove',
  type: 'projectile',
  activation: 'instant',
  icon: 'icon_boxer_spring',
  cooldown: (t) => t.boxer.spring.interval,

  update(ctx) {
    const { fighter: f, pressed, dt } = ctx;
    const v = f.vars;
    for (const t of ['jabT', 'jabGap', 'punchAsk']) v[t] = Math.max(0, (v[t] ?? 0) - dt);
    if (pressed) v.punchAsk = ctx.tuning.boxer.punch.buffer;
    if (!isReady(f, ctx.slot) || darting(f) || v.hayT > 0) return;
    if (fists(f)) {
      if (v.punchAsk > 0) punch(ctx);
    } else if (ctx.held) shoot(ctx);
  },
};

function shoot({ world, tuning, fighter: f, slot }: AbilityContext): void {
  const s = tuning.boxer.spring;
  f.vars.springHand = f.vars.springHand === 1 ? -1 : 1;
  const side = f.aimAngle + Math.PI / 2;
  spawnProjectile(world, tuning, {
    ownerId: f.id,
    kind: 'boxer_spring',
    behavior: 'boxer_spring',
    x: f.x + DMath.cos(f.aimAngle) * (f.radius + 14) + DMath.cos(side) * 8 * f.vars.springHand,
    y: f.y + DMath.sin(f.aimAngle) * (f.radius + 14) + DMath.sin(side) * 8 * f.vars.springHand,
    angle: f.aimAngle,
    speed: s.speed,
    radius: s.size,
    damage: s.damage,
    slowRange: s.range,
    hitstun: tuning.hitstun.spring,
    from: { x: f.x, y: f.y },
  });
  startCooldown(world, f, slot, s.interval);
  emitSound(world, 'spring_shot', f.x, f.y);
}

function punch({ world, tuning, fighter: f, slot }: AbilityContext): void {
  const p = tuning.boxer.punch;
  const v = f.vars;
  if (v.jabGap <= 0) v.comboI = 0;
  const combo = COMBOS[(v.comboN ?? 0) % COMBOS.length];
  const last = v.comboI >= combo.length - 1;
  v.punchAsk = 0;
  v.jabT = p.swingTime;
  v.jabA = f.aimAngle;
  v.jabKind = combo[v.comboI];
  v.jabGap = p.memory;
  v.comboI = last ? 0 : v.comboI + 1;
  if (last) v.comboN = (v.comboN ?? 0) + 1;
  startCooldown(world, f, slot, last ? p.lastInterval : p.interval);

  const touches = (x: number, y: number, size: number) => inArc(f, f.aimAngle, p.range, p.arcDegrees, x, y, size);
  const hit = targets(world, f, touches);
  for (const t of hit) {
    applyDamage(world, t, last ? p.lastDamage : p.damage, f.id);
    applyHitstun(t, last ? tuning.hitstun.cross : tuning.hitstun.jab, tuning.world.tickRate);
    applyKnockback(t, DMath.atan2(t.y - f.y, t.x - f.x), last ? p.lastKnockback : p.knockback);
    emitSound(world, last ? 'cross_hit' : 'jab_hit', t.x, t.y);
  }
  const other = smash(world, f, f.x, f.y, touches, p.damage, p.fling);
  // A step along with it, so they stay in reach.
  if (!hit.some((t) => DMath.hypot(t.x - f.x, t.y - f.y) < f.radius + t.radius + 14)) applyKnockback(f, f.aimAngle, p.step);
  if (hit.length) {
    footwork(tuning, f);
    v.ringHits = (v.ringHits ?? 0) + 1;
    if (v.ringHits === 12) emitFeat(world, 'ropes', f.id);
  } else emitSound(world, other ? 'jab_hit' : 'jab', f.x, f.y);
}

/** He hit someone: his legs are ready again sooner. */
export function footwork(tuning: Tuning, f: Fighter): void {
  const w = tuning.boxer.footwork;
  f.cooldowns.mobility = Math.max(0, f.cooldowns.mobility - w.dash);
  f.cooldowns.secondary = Math.max(0, f.cooldowns.secondary - w.stepIn);
}
