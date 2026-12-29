/**
 * Shared data types for the simulation.
 *
 * The simulation is the "rules of the game". It has no drawing, no sound and no
 * browser code, so the exact same files can later run on a server or inside a
 * desktop build. Everything it needs comes in as plain data (inputs + tuning),
 * and everything it produces is plain data (the World + events).
 */

import type { Tuning } from '../config/tuning.ts';

/** The five ability slots every class has. Keys are set in config/keybinds.ts. */
export type ActionName = 'primary' | 'secondary' | 'ability1' | 'ability2' | 'mobility';
export const ACTIONS: readonly ActionName[] = ['primary', 'secondary', 'ability1', 'ability2', 'mobility'];

/** Every button a player can hold: the five ability slots plus the kick (F) and the parry (Left Shift), which every class shares. */
export type ButtonName = ActionName | 'kick' | 'parry';
export const BUTTONS: readonly ButtonName[] = [...ACTIONS, 'kick', 'parry'];

/** Makes { primary: v, ..., kick: v, parry: v } */
export function perButton<T>(v: T): Record<ButtonName, T> {
  return { ...perAction(v), kick: v, parry: v };
}

/** Makes { primary: v, secondary: v, ... } */
export function perAction<T>(v: T): Record<ActionName, T> {
  return { primary: v, secondary: v, ability1: v, ability2: v, mobility: v };
}

/**
 * What one player is doing during one simulation tick.
 * Keyboard/mouse (or later a controller) is turned into this by the input layer.
 * Online, this is exactly what the guest sends to the host.
 */
export interface PlayerInput {
  seq: number; // increasing counter, used later by the netcode
  moveX: number; // -1 (left) .. 1 (right)
  moveY: number; // -1 (up) .. 1 (down)
  aimX: number; // world position the player is aiming at
  aimY: number;
  buttons: Record<ButtonName, boolean>; // true while the button is held
}

export function emptyInput(): PlayerInput {
  return { seq: 0, moveX: 0, moveY: 0, aimX: 0, aimY: 0, buttons: perButton(false) };
}

/** A character in the arena: a player or the training dummy. */
export interface Fighter {
  id: number;
  kind: 'player' | 'dummy';
  side: 0 | 1; // 0 = left HP bar, 1 = right HP bar
  classId: string; // which class this fighter plays ('none' for the dummy)
  name: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  aimAngle: number; // radians, 0 = facing right
  aimX: number;
  aimY: number;
  hp: number;
  maxHp: number;
  radius: number; // body radius for movement collisions
  /** Which buttons were held last tick, so we can tell "just pressed" from "held". */
  prevButtons: Record<ButtonName, boolean>;

  // ---- Abilities and status effects ----
  cooldowns: Record<ActionName, number>; // seconds left before each ability is ready
  cooldownTotals: Record<ActionName, number>; // full length of the current cooldown (for the HUD)
  charges: Record<ActionName, number>; // stored uses, for abilities that have charges (e.g. Mirror)
  chargeMax: Record<ActionName, number>; // 0 = this ability doesn't use charges
  placing: ActionName | null; // a "variable" ability waiting for a click, or null
  rootedT: number; // seconds left where the fighter can't walk
  stunT: number; // seconds left where the fighter can't walk or use abilities
  kickCd: number; // seconds until the kick (F) can be used again
  kbVx: number; // knockback velocity (a shove from a hit; fades by itself, see tuning.player.knockFriction)
  kbVy: number;
  hitstunT: number; // seconds left of hitstun (a split-second freeze after a big hit: no moving or abilities)
  invulnT: number; // seconds left where projectiles and objects pass through
  pullById: number; // id of whoever is dragging this fighter (Sheriff lasso), 0 = nobody
  pullT: number; // seconds left of being dragged (safety limit)
  /** Free-form numbers abilities use to remember things (charge time, teleport target...). */
  vars: Record<string, number>;
}

/** A flying projectile. Moves in a straight line. */
export interface Projectile {
  id: number;
  ownerId: number; // who it belongs to (it never hurts its owner)
  kind: string; // which sprite to draw (see config/assets.ts)
  behavior: string; // special on-hit behaviour ('' = just damage; e.g. 'lasso')
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number; // visual radius; the hitbox is bigger (tuning.projectiles.hitboxScale)
  damage: number;
  stunnedMultiplier: number; // damage to a stunned enemy, times this
  traveled: number; // distance flown so far
  bounces: number; // walls / structures it can still bounce off (0 = dies on contact)
  trail: number; // seconds a visual trail lingers behind it (0 = no trail)
  splits: boolean; // doubles when it bounces off its owner's mirror (Refractor shotgun)
  doublings: number; // how many times it (or the pellet it split from) has doubled so far
  life: number; // seconds left before it vanishes on its own
  physics: number; // how hard it shoves physics objects (tumbleweeds, furniture): 1 = normal, 0.1 = barely
  hitstun: number; // hitstun frames put on a fighter it hits (0 = none)
  slowRange: number; // distance over which it slows to a stop and vanishes (0 = flies at full speed)
  startSpeed: number; // speed it was fired at (used by slowRange)
}

/** A structure on the map (wall, mirror, crystal...). Blocks movement, can be shot down. */
export interface Placeable {
  id: number;
  ownerId: number;
  kind: string; // which behaviour + sprite (see sim/classes/registry.ts)
  shape: 'circle' | 'segment'; // a round structure, or a line (like a mirror)
  x: number; // centre
  y: number;
  x1: number; // segment shapes: the two end points (unused for circles)
  y1: number;
  x2: number;
  y2: number;
  angle: number;
  radius: number; // circle: its radius. segment: half its thickness
  reflective: boolean; // bounces projectiles instead of stopping them (mirrors)
  blocksOwn: boolean; // the owner's own shots are blocked by it too (Builder wall); normally your shots pass your structures
  ownerPasses: boolean; // the owner and the owner's shots go straight through it (the Shifter's old skin)
  vx: number; // drifting speed (most structures stand still: 0)
  vy: number;
  breakT: number; // seconds until it breaks by itself (-1 = never)
  hp: number;
  maxHp: number;
  age: number; // seconds since placed
  timer: number; // free timer for the behaviour (e.g. time to next shot)
}

/**
 * A physics object (Bramble tumbleweed, Builder furniture): rolls, bounces, and
 * gets knocked around by shots or blocks them (see ObjectKindDef.solid).
 */
export interface PhysObject {
  id: number;
  ownerId: number; // whose it is now (a kick can take it over)
  makerId: number; // who made it
  kind: string; // which behaviour + sprite
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number; // seconds left
  spin: number; // rotation, for looks
  hp: number; // health, for objects that can be shot to pieces (0 = can't be)
  maxHp: number;
  armed: number; // 1 while it's been flung and hurts on contact (Builder furniture)
  power: number; // its damage is multiplied by this (goes up with every parry)
  air: number; // how high up it is; above 0 it touches nothing (the Slugger's popped ball)
  curve: number; // while curveT > 0 its path bends by this many radians per second (the Slugger's curveball)
  curveT: number;
}

/** A flat patch on the floor (Frog slime, Conductor track): doesn't block anything, affects fighters standing in it (see sim/zones.ts). */
export interface Zone {
  id: number;
  ownerId: number;
  kind: string; // which behaviour (see ClassDef.zones)
  x: number;
  y: number;
  radius: number;
  life: number; // seconds left
  maxLife: number; // seconds it lasted in total (for fading out)
  x2?: number; // line-shaped zones (train tracks): the zone runs from (x, y) to (x2, y2), `radius` thick on each side
  y2?: number;
  vars?: Record<string, number>; // free-form numbers the zone's class uses (e.g. where the train is)
}

/** Things that happened during a tick. The game layer turns these into sounds and effects. */
export type GameEvent =
  | { type: 'damage'; targetId: number; sourceId: number; amount: number; x: number; y: number }
  | { type: 'hpReset'; targetId: number }
  | { type: 'sound'; sound: string; x: number; y: number }
  | { type: 'bounce'; projectileId: number; x: number; y: number } // so trails can show the exact corner
  | { type: 'parry'; fighterId: number; x: number; y: number; angle: number; power: number } // a kick sent something back
  | { type: 'feat'; feat: string; fighterId: number } // they did something there's an achievement for (config/achievements.ts)
  | { type: 'fx'; fx: 'ring' | 'burst'; x: number; y: number; color: string; radius: number; duration: number };

/** Match modes. */
export type GameMode = 'training' | 'bot' | 'online';

/** Round flow of a real match (not used in training). */
export interface MatchState {
  phase: 'countdown' | 'fight' | 'roundOver' | 'tie' | 'pick' | 'matchOver'; // pick = choosing the next fighter (tuning.match.newFighters)
  phaseT: number; // seconds left of the countdown / result screen
  roundTime: number; // seconds left on the round clock
  round: number; // 1, 2, 3...
  wins: [number, number]; // rounds won by side 0 (left) and side 1 (right)
  roundWinner: -1 | 0 | 1; // side that won the last round (-1 = none yet / tie)
  matchWinner: -1 | 0 | 1; // side that won the match (-1 = not over)
  used: string[][]; // for each fighter: the classes they have played in this match
  picks: string[]; // for each fighter: what they chose for the next round ('' = still choosing)
}

/** The arena changing during a round (sim/stage.ts). */
export interface StageState {
  wait: number; // seconds until the next thing happens
  props: number; // seconds until the next crates or barrels (sim/props.ts)
  last: number; // which one was last (so it's never the same twice in a row)
}

export interface World {
  mode: GameMode;
  tick: number; // how many simulation steps have run
  time: number; // seconds since the world was created
  fighters: Fighter[];
  projectiles: Projectile[];
  placeables: Placeable[];
  objects: PhysObject[];
  zones: Zone[];
  match: MatchState | null; // null in training
  stage: StageState; // what the arena itself is up to
  events: GameEvent[]; // cleared at the start of every tick
  nextId: number;
  options: {
    cooldownsDisabled: boolean; // training option: abilities have no cooldown
    dummyFires: boolean; // training option: the dummy shoots at the player
    damage: number; // match rule: all damage times this (copied from tuning.rules every tick)
    parry: Tuning['parry']; // the numbers of the parry (the same as in tuning)
  };
}
