/**
 * Fighter movement: snappy walking, bumping into each other and the arena walls.
 */
import { emitSound } from './events.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Fighter, PlayerInput, World } from './types.ts';
import { clamp, length } from './math.ts';
import { DMath } from './dmath.ts';
import { isDown } from './teams.ts';

/**
 * Move one fighter for one tick.
 * - Direction changes are instant (no sliding).
 * - Speed ramps from 0 to full over `accelFrames` ticks.
 * - Letting go of the keys stops you on the spot.
 */
export function moveFighter(f: Fighter, input: PlayerInput, tuning: Tuning, dt: number): void {
  const len = length(input.moveX, input.moveY);
  if (len < 0.01) {
    f.vx = 0;
    f.vy = 0;
    return;
  }
  const dirX = input.moveX / len;
  const dirY = input.moveY / len;
  const topSpeed = tuning.player.moveSpeed * (f.vars.speedMult || 1) * (f.vars.selfSlow || 1); // winding up a hammer slows you down; zones (like Frog slime) can speed you up or slow you down
  const maxSpeed = topSpeed * Math.min(1, len); // len < 1 only with analog sticks
  const step = topSpeed / Math.max(1, tuning.player.accelFrames);
  const speed = Math.min(maxSpeed, length(f.vx, f.vy) + step);
  f.vx = dirX * speed;
  f.vy = dirY * speed;
  f.x += f.vx * dt;
  f.y += f.vy * dt;
}

/** The end of a dash: the rest of its speed carries you on along the floor. (You can walk and attack meanwhile.) */
export function startSlide(world: World, tuning: Tuning, f: Fighter, dirX: number, dirY: number): void {
  emitSound(world, 'slide', f.x, f.y);
  f.vars.slideX = dirX * tuning.player.slide.speed;
  f.vars.slideY = dirY * tuning.player.slide.speed;
}

/** Every tick: slide on, slower and slower. */
export function updateSlide(tuning: Tuning, f: Fighter, dt: number): void {
  const v = f.vars;
  if (!v.slideX && !v.slideY) return;
  if (f.stunT > 0 || f.pullById || f.rootedT > 0 || length(v.slideX, v.slideY) < 25) return void (v.slideX = v.slideY = 0);
  f.x += v.slideX * dt;
  f.y += v.slideY * dt;
  const drag = DMath.exp(-tuning.player.slide.friction * dt);
  v.slideX *= drag;
  v.slideY *= drag;
}

/** Point the fighter at where the player is aiming. */
export function updateAim(f: Fighter, input: PlayerInput): void {
  f.aimX = input.aimX;
  f.aimY = input.aimY;
  const dx = input.aimX - f.x;
  const dy = input.aimY - f.y;
  if (dx !== 0 || dy !== 0) f.aimAngle = DMath.atan2(dy, dx);
}

/**
 * Stop fighters from overlapping. Players push each other apart equally;
 * the training dummy never moves, so only the player gets pushed.
 */
export function separateFighters(fighters: Fighter[]): void {
  for (let i = 0; i < fighters.length; i++) {
    for (let j = i + 1; j < fighters.length; j++) {
      const a = fighters[i];
      const b = fighters[j];
      if (a.vars.vanishT > 0 || b.vars.vanishT > 0 || a.vars.digT > 0 || b.vars.digT > 0) continue; // the Shinobi (or the Cobra) isn't there right now
      if (a.vars.leapT > 0 || b.vars.leapT > 0) continue; // the Gorilla is up in the air
      if (isDown(a) || isDown(b)) continue; // (step right over them)
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = length(dx, dy);
      const overlap = a.radius + b.radius - d;
      if (overlap <= 0) continue;
      // If they are exactly on top of each other, push sideways.
      const nx = d > 0.0001 ? dx / d : 1;
      const ny = d > 0.0001 ? dy / d : 0;
      const aFixed = a.kind === 'dummy';
      const bFixed = b.kind === 'dummy';
      if (aFixed && bFixed) continue;
      const aShare = aFixed ? 0 : bFixed ? 1 : 0.5;
      const bShare = 1 - aShare;
      a.x -= nx * overlap * aShare;
      a.y -= ny * overlap * aShare;
      b.x += nx * overlap * bShare;
      b.y += ny * overlap * bShare;
    }
  }
}

/** Keep a fighter fully inside the square arena. */
export function clampToArena(f: Fighter, arenaSize: number): void {
  f.x = clamp(f.x, f.radius, arenaSize - f.radius);
  f.y = clamp(f.y, f.radius, arenaSize - f.radius);
}
