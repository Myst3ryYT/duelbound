/**
 * Which frame of the character sheet someone is in right now. This is how you read a fight: everything a fighter does or is
 * about to do has a pose of its own (tools/art/rig.py draws them, config/poses.ts lists them), so there's no need for marks
 * on the floor or symbols over their heads. Also where their hand is, for whatever they hold.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Fighter } from '../sim/types.ts';
import { ART_PIXEL as P } from '../config/assets.ts';
import { FLOOR, FRAME_H, HANDS, POSES, type PoseName } from '../config/poses.ts';
import { winding } from '../sim/heavy.ts';
import { animalOf, PANDA } from '../sim/classes/shifter/names.ts';
import { BACK, FRONT, SIDE, type Facing } from './sprites.ts';

/** What the renderer remembers about a fighter between frames. */
export interface Motion {
  clock: number;
  steps: number; // frames walked so far
  recoil: number; // 1 -> 0 after a shot
  tumbling: boolean; // thrown off a horse
}

/** A pose, and which of its frames. */
export type Frame = [PoseName, number];

/** Those who throw things: they do it with their whole arm. */
const THROWERS = new Set(['dealer', 'shinobi']);

/** Holding something that points where they aim? (Then they walk with it in front of them.) */
export function armed(f: Fighter): boolean {
  if (f.classId === 'shifter') return animalOf(f) === PANDA; // (his blowpipe)
  return !THROWERS.has(f.classId) || !!f.vars.bladeT;
}

/** Drawing back: further and further, and all the way back when it's ready. */
const third = (k: number) => (k >= 1 ? 2 : k > 0.4 ? 1 : 0);

export function frameOf(t: Tuning, f: Fighter, m: Motion): Frame {
  const v = f.vars;
  const flip = (speed: number) => Math.floor(m.clock * speed + f.id) % 2;
  if (f.hp <= 0) return ['down', 0];
  if (v.rollT > 0 || m.tumbling) return ['tuck', 0];
  if (f.stunT > 0 || v.dizzyT > 0) return ['stun', flip(4)];
  if (f.hitstunT > 0 || f.pullById || v.tiedT > 0) return ['hurt', 0];
  if (v.mountT > 0) return ['ride', 0];

  // The kick: knee up, foot out, back.
  const since = v.kickAgo ?? 9;
  if (since < t.kick.windup) return ['kick', 0];
  if (since < t.kick.windup + 0.18) return ['kick', 1];
  if (since < t.kick.windup + 0.27) return ['kick', 2];

  // Heavy moves landing
  if (v.lungeGo > 0 || v.lungeBack > 0 || v.lungeFake > 0) return ['lunge', 0];
  const jump = t.shifter.cobra.coil.distance / t.shifter.cobra.coil.speed;
  if ((v.coilT > 0 && v.coilT <= jump) || v.biteT > 0) return ['lunge', 0];
  const swing = (left: number, whole: number): Frame => ['swing', left > whole * 0.55 ? 0 : 1];
  if (v.swingT > 0) return swing(v.swingT, t.builder.hammer.swingTime);
  if (v.batSwingT > 0) return swing(v.batSwingT, t.slugger.bat.swingTime);
  if (v.cutT > 0) return swing(v.cutT, t.fencer.cut.swingTime);
  if (v.leapT > 0) return ['cheer', 1];
  if (v.clappedT > 0) return ['clap', 0];
  if (v.swipeT > 0) return ['throw', 1];
  if (v.punchT > 0) return ['throw', 0];
  if (v.hookId > 0) return ['pull', 1]; // hauling them in

  // ...and being wound up
  const k = winding(t, f);
  if (k > 0) {
    if (v.lungeT > 0 || v.coilT > 0) return ['pull', third(k)];
    if (v.clapT > 0) return ['spread', third(k)];
    if (v.kamaT > 0) return ['spread', flip(16)]; // whirling the chain
    if (v.rayWarm > 0) return ['cast', flip(14)];
    return ['raise', third(k)];
  }
  if (v.kamaT > 0) return ['swing', 0];
  if (v.conjT > 0) return ['cast', flip(12)];
  if (v.dashT > 0 || v.stepT > 0) return ['dash', 0];
  if (v.gloveThrowT > 0 || v.batThrownT > 0) return ['throw', 1];
  if (v.rayOn || v.gloveT > 0 || v.holding > 0 || f.placing) return ['cast', 0];
  if (THROWERS.has(f.classId) && !v.bladeT && m.recoil > 0) return ['throw', 1];
  if (Math.hypot(v.slideX || 0, v.slideY || 0) > 110) return ['dash', 1]; // skidding

  const holds = armed(f);
  if (Math.hypot(f.vx, f.vy) > 20) return [holds ? 'run' : 'walk', ((Math.floor(m.steps) % 4) + 4) % 4];
  return [holds ? 'ready' : 'stand', flip(1.6)];
}

/** Which way they're turned for this angle. Left is the side view, mirrored. */
export function facingOf(aim: number): { facing: Facing; left: boolean } {
  const deg = (aim * 180) / Math.PI; // screen coordinates: +90 is down
  const facing = deg > 45 && deg < 135 ? FRONT : deg < -45 && deg > -135 ? BACK : SIDE;
  return { facing, left: Math.abs(deg) > 90 };
}

export const columnOf = ([pose, n]: Frame): number => POSES[pose][0] + n;

/** Where the weapon hand is, from the middle of the fighter, and which way what it holds points. busy = it can't hold anything now. */
export function handOf(frame: Frame, aim: number): { x: number; y: number; angle: number; busy: boolean } {
  const { facing, left } = facingOf(aim);
  const [x, y, deg] = HANDS[facing][columnOf(frame)];
  const mirror = left && facing === SIDE;
  const own = ((deg ?? NaN) * Math.PI) / 180;
  return { x: (mirror ? -x : x) * P, y: (FLOOR - FRAME_H / 2 + y) * P, angle: Number.isNaN(own) ? aim : mirror ? Math.PI - own : own, busy: deg === null };
}

/** Where each weapon is held: this pixel of its picture is in the hand. */
export const GRIPS: Record<string, readonly [number, number]> = {
  held_sheriff: [2.5, 6],
  held_refractor: [3, 5.5],
  held_builder: [3.5, 6],
  held_conductor: [3, 4],
  held_hammer: [3, 6],
  held_slugger: [3, 3],
  held_fencer: [1.5, 3.5],
  held_dealer: [3, 9],
  held_shinobi: [4, 4.5],
  held_shifter: [5, 2],
};

/** Not pointed where they aim while nothing's going on, but turned by this much: the bat rests on his shoulder. */
export const RESTS: Record<string, number> = { held_slugger: -1.25 };
