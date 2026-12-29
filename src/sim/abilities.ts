/**
 * The ability framework.
 *
 * Every ability is one file that exports an AbilityDef: some data (name, type,
 * icon, cooldown) plus small behaviour functions. A class is just five
 * abilities, one per slot (see sim/classes/).
 *
 * Two activation styles (from the brief):
 *  - instant:  the ability reacts to the button itself (in `update`).
 *  - variable: pressing the button enters "placing mode" with a preview;
 *              left click confirms (`confirm`), right click or the same key cancels.
 */
import type { Tuning } from '../config/tuning.ts';
import { ACTIONS, type ActionName, type Fighter, type PhysObject, type Placeable, type PlayerInput, type Projectile, type World, type Zone } from './types.ts';

export type AbilityType = 'projectile' | 'placeable' | 'object' | 'misc';

/** Everything an ability's behaviour gets to look at each tick. */
export interface AbilityContext {
  world: World;
  tuning: Tuning;
  fighter: Fighter;
  input: PlayerInput;
  slot: ActionName;
  dt: number;
  pressed: boolean; // button went down this tick
  held: boolean; // button is down
  released: boolean; // button went up this tick
  stunned: boolean; // the fighter is stunned (buttons are all off while stunned)
}

/** What a variable ability shows while you are choosing where to put it. */
export interface PlacementPreview {
  sprite: string;
  x: number;
  y: number;
  x2?: number; // set for line-shaped structures (mirrors): the line goes from (x, y) to (x2, y2)
  y2?: number;
  angle: number;
  radius: number;
  valid: boolean;
}

export interface AbilityDef {
  id: string;
  name: string;
  type: AbilityType;
  activation: 'instant' | 'variable';
  icon: string; // sprite id for the HUD icon (config/assets.ts)
  /** Cooldown length in seconds (read from tuning so it can be tweaked live). */
  cooldown(t: Tuning): number;
  /** Runs every tick for the fighter that has this ability. */
  update?(ctx: AbilityContext): void;
  /** What to show if placed at (x, y): while placing (variable abilities) or while the button is held (holdToPlace). */
  preview?(world: World, tuning: Tuning, fighter: Fighter, x: number, y: number): PlacementPreview | null;
  /** Variable abilities: the player clicked. Return true if it was placed (starts the cooldown). */
  confirm?(ctx: AbilityContext): boolean;
  /**
   * Variable abilities placed by dragging (e.g. mirrors): called every tick while placing,
   * with pressed / held / released describing the LEFT mouse button.
   * Return 'placed' when done (starts the cooldown), or null to keep going.
   */
  placingUpdate?(ctx: AbilityContext): 'placed' | null;
  /** Abilities with stored uses: how many can be stored. `cooldown` is then the time for one use to come back. */
  charges?(t: Tuning): number;
}

/** Behaviour of a placed structure, registered by the class that owns it. */
export interface PlaceableKindDef {
  kind: string;
  update(p: Placeable, world: World, tuning: Tuning, dt: number): void;
}

/** Behaviour of a physics object, registered by the class that owns it. */
export interface ObjectKindDef {
  kind: string;
  restitution(t: Tuning): number; // bounciness, 1 = keeps all speed
  friction(t: Tuning, o: PhysObject): number; // how fast it slows down by itself
  /**
   * Solid objects (furniture) block players and shots like cover: enemy shots
   * damage them instead of knocking them around, the owner's shots pass through.
   * Non-solid ones (tumbleweed) get knocked around by every shot.
   */
  solid?: boolean;
  big?: boolean; // big and slow enough to kick around: only these can be shoved or parried (kick.ts)
  flies?: boolean; // goes over structures, other objects and shots: it only touches fighters and the arena walls (a thrown bat)
  prop?: boolean; // the arena's own (props.ts): it stays until it's broken
  ownShotsPass?: boolean; // its owner's shots go straight past it (a baseball)
  weight?(t: Tuning): number; // how heavy it is when objects collide (default 1; lower = gets pushed around more)
  pushShare?(t: Tuning): number; // solid objects: share (0..1) of a player shoving it that the object moves away (the rest moves the player)
  shotImpulse?(t: Tuning): number; // solid objects: speed added per point of damage of a shot that hits it
  /** It just bounced off a wall or structure; (nx, ny) points away from the surface. */
  onBounce?(world: World, tuning: Tuning, o: PhysObject, nx: number, ny: number): void;
  /** It touched a fighter. Return true to remove the object. */
  onTouch(world: World, tuning: Tuning, o: PhysObject, f: Fighter): boolean;
}

/** Behaviour of a ground zone (sim/zones.ts), registered by the class that owns it. */
export interface ZoneKindDef {
  kind: string;
  /** A fighter is standing in a zone of this kind this tick (called once per kind and owner). */
  onFighter(world: World, tuning: Tuning, z: Zone, f: Fighter, dt: number): void;
  /** Optional: called once per tick for each zone of this kind (e.g. the Conductor's train). */
  update?(world: World, tuning: Tuning, z: Zone, dt: number): void;
  /** Optional: called every tick for every (non-airborne) fighter, standing in this kind of zone or not, after the onFighter calls. For lingering effects. */
  always?(world: World, tuning: Tuning, f: Fighter, dt: number): void;
}

/** What a projectile with this `behavior` does when it ends without hitting a fighter: out of range, or stopped by a wall or structure. */
export type LandHook = (world: World, tuning: Tuning, p: Projectile) => void;

/** Extra effect when a projectile with this `behavior` hits a fighter (after damage). */
export type ProjectileHook = (world: World, tuning: Tuning, p: Projectile, target: Fighter) => void;

/** A small bar shown under the crosshair (charge, resource...). */
export interface CrosshairBar {
  fill: number; // 0..1
  rate?: number; // how fast fill grows per second (lets the screen animate it smoothly between ticks)
  color: string;
}

export interface ClassDef {
  id: string;
  name: string;
  sprite: string; // sprite id for the character (config/assets.ts)
  hidden?: boolean; // left out of the menus (still in the game's code)
  /** For a fighter who changes during a fight (the Shifter): how he looks, and what a button does, right now. */
  spriteNow?(f: Fighter): string;
  abilityNow?(f: Fighter, slot: ActionName): { name: string; icon: string };
  /** ...and everything he can be, for the menus: what left click, right click and C do in each form. */
  forms?: { name: string; icon: string; sprite: string; abilities: { name: string; icon: string }[] }[];
  /** 1 to 5 stars shown on the character select screen. */
  ratings: { difficulty: number; mobility: number; damage: number; defense: number };
  abilities: Record<ActionName, AbilityDef>;
  placeables?: PlaceableKindDef[];
  objects?: ObjectKindDef[];
  zones?: ZoneKindDef[];
  /** Optional: runs once per tick before the abilities (e.g. refilling a class resource like the Frog's slime). */
  tick?(world: World, tuning: Tuning, f: Fighter, dt: number): void;
  projectileHooks?: Record<string, ProjectileHook>;
  landHooks?: Record<string, LandHook>;
  /** Optional bar next to the crosshair, e.g. how far a bat is wound up. */
  crosshairBar?(f: Fighter, t: Tuning): CrosshairBar | null;
  /** Optional: show this ability's stored uses next to the crosshair (e.g. Refractor mirrors). */
  crosshairCharges?: ActionName;
  /** Optional ammo count, shown as pips under the crosshair and on the LC icon. */
  ammo?(f: Fighter, t: Tuning): { current: number; max: number; reloading: boolean } | null;
}

// ---------------------------------------------------------------- helpers ----

/**
 * For instant abilities that put something down: hold the button to see a preview, let go to place it
 * (a quick tap places it straight away). Call every tick; true on the tick it should be placed.
 * Remembers where the crosshair was when the button went down (vars.holdX, holdY).
 */
export function holdToPlace({ fighter: f, slot, pressed, released, stunned }: AbilityContext): boolean {
  const mine = ACTIONS.indexOf(slot) + 1;
  if (pressed && isReady(f, slot)) {
    f.vars.holding = mine;
    f.vars.holdX = f.aimX;
    f.vars.holdY = f.aimY;
  }
  if (f.vars.holding !== mine) return false;
  if (stunned) f.vars.holding = 0; // a stun cancels it
  if (stunned || !released) return false;
  f.vars.holding = 0;
  return true;
}

/**
 * For grabs that are thrown (lasso, chain): press, and it's swung for `seconds` first. Call every tick; true on the tick it
 * leaves. The other player sees it (heavy.ts), and it can be faked (parry.ts). Fighter variables: throwT = seconds left, throwTime = of how many.
 */
export function windUpThrow({ fighter: f, slot, pressed, dt }: AbilityContext, seconds: number): boolean {
  const v = f.vars;
  if (v.throwT > 0) {
    if (f.stunT > 0 || f.pullById || v.dashT > 0 || v.rollT > 0) return !(v.throwT = 0) && false; // interrupted
    if (f.hitstunT > 0) return false; // (a hit only holds it up for a moment)
    v.throwT = Math.max(0, v.throwT - dt);
    return v.throwT === 0;
  }
  if (pressed && isReady(f, slot)) v.throwT = v.throwTime = seconds;
  return false;
}

/** What a button does for this fighter right now (it changes for a Shifter). */
export function abilityNow(cls: ClassDef, f: Fighter, slot: ActionName): { name: string; icon: string } {
  return cls.abilityNow?.(f, slot) ?? cls.abilities[slot];
}

/** What this fighter is about to build, aiming at (x, y). Null if nothing. Both players get to see it. */
export function buildPreview(world: World, tuning: Tuning, f: Fighter, cls: ClassDef | undefined, x: number, y: number): PlacementPreview | null {
  const slot = f.placing ?? (f.vars.holding > 0 ? ACTIONS[f.vars.holding - 1] : null);
  return (slot && cls?.abilities[slot].preview?.(world, tuning, f, x, y)) || null;
}

/** Is this ability switched off by the match rules (tuning.allow)? Then it's never ready, and the HUD shows it greyed out. */
export function isOff(tuning: Tuning, classId: string, slot: ActionName): boolean {
  return (tuning.allow as Record<string, Partial<Record<ActionName, number>>>)[classId]?.[slot] === 0;
}

export function isReady(f: Fighter, slot: ActionName): boolean {
  return f.chargeMax[slot] > 0 ? f.charges[slot] >= 1 : f.cooldowns[slot] <= 0;
}

/**
 * The ability was used: start its cooldown (skipped when the training
 * "cooldowns off" option is on). For abilities with charges, this spends a
 * charge and starts the recharge timer if it isn't already running.
 */
export function startCooldown(world: World, f: Fighter, slot: ActionName, seconds: number): void {
  const s = world.options.cooldownsDisabled ? 0 : seconds;
  if (f.chargeMax[slot] > 0) {
    if (world.options.cooldownsDisabled) return;
    f.charges[slot] = Math.max(0, f.charges[slot] - 1);
    if (f.cooldowns[slot] > 0) return; // a recharge is already running
  }
  f.cooldowns[slot] = s;
  f.cooldownTotals[slot] = s;
}

/** Keep stored charges topped up over time. */
function updateCharges(world: World, tuning: Tuning, f: Fighter, slot: ActionName, def: AbilityDef): void {
  const max = def.charges?.(tuning) ?? 0;
  if (max <= 0) {
    f.chargeMax[slot] = 0;
    return;
  }
  if (f.chargeMax[slot] === 0) f.charges[slot] = max; // first tick: start full
  f.chargeMax[slot] = max;
  if (world.options.cooldownsDisabled) {
    f.charges[slot] = max;
    f.cooldowns[slot] = 0;
    return;
  }
  f.charges[slot] = Math.min(f.charges[slot], max);
  if (f.charges[slot] >= max || f.cooldowns[slot] > 0) return;
  if (f.cooldownTotals[slot] > 0) f.charges[slot]++; // one use came back
  f.cooldownTotals[slot] = 0;
  if (f.charges[slot] < max) {
    f.cooldowns[slot] = def.cooldown(tuning);
    f.cooldownTotals[slot] = f.cooldowns[slot];
  }
}

/** Give a cooldown back (e.g. it turned out to be blocked). */
export function refundCooldown(f: Fighter, slot: ActionName): void {
  f.cooldowns[slot] = 0;
}

/** Run all five abilities of one fighter for one tick. */
export function runAbilities(world: World, tuning: Tuning, f: Fighter, input: PlayerInput, cls: ClassDef, dt: number): void {
  cls.tick?.(world, tuning, f, dt);
  for (const a of ACTIONS) {
    if (isOff(tuning, cls.id, a)) {
      f.cooldowns[a] = 99; // never ready
      f.cooldownTotals[a] = f.chargeMax[a] = f.charges[a] = 0;
      continue;
    }
    const rate = a === 'primary' ? 1 : 1 / Math.max(0.05, tuning.rules.cooldowns);
    f.cooldowns[a] = Math.max(0, f.cooldowns[a] - dt * rate);
    updateCharges(world, tuning, f, a, cls.abilities[a]);
  }
  const stunned = f.stunT > 0 || f.hitstunT > 0 || f.vars.parryT > 0; // (a parry takes both hands)
  if (stunned) f.placing = null;

  // While stunned every button counts as "not held", without firing a "released".
  const edges = (a: ActionName) =>
    stunned
      ? { pressed: false, held: false, released: false }
      : {
          pressed: input.buttons[a] && !f.prevButtons[a],
          held: input.buttons[a],
          released: !input.buttons[a] && f.prevButtons[a],
        };
  const ctx = (slot: ActionName, e: { pressed: boolean; held: boolean; released: boolean }): AbilityContext => ({
    world,
    tuning,
    fighter: f,
    input,
    slot,
    dt,
    stunned,
    ...e,
  });

  // ---- Placing mode: left click confirms, right click / same key cancels ----
  let clicksUsed = false; // while placing, clicks don't also fire LC / RC abilities
  let cancelledSlot: ActionName | null = null;
  if (f.placing) {
    const slot = f.placing;
    const def = cls.abilities[slot];
    clicksUsed = true;
    if (edges('secondary').pressed || edges(slot).pressed) {
      f.placing = null;
      cancelledSlot = slot;
    } else if (def.placingUpdate) {
      // Drag-placed (mirror): the ability reads the left mouse button itself.
      // With no uses left, a new drag can't start (but you stay in placing mode).
      const lc = edges('primary');
      const canStart = isReady(f, slot) || !!f.vars.placeDrag;
      if (def.placingUpdate(ctx(slot, canStart ? lc : { ...lc, pressed: false })) === 'placed') {
        startCooldown(world, f, slot, def.cooldown(tuning));
        f.placing = null; // one press, one structure
      }
    } else if (edges('primary').pressed && def.confirm?.(ctx(slot, edges(slot)))) {
      startCooldown(world, f, slot, def.cooldown(tuning));
      f.placing = null;
    }
    if (!f.placing) {
      f.vars.placeDrag = 0; // forget any half-finished drag
      // Still holding left click from placing? Don't fire until it's let go and pressed again.
      if (input.buttons.primary) f.vars.blockPrimary = 1;
    }
  }
  if (f.vars.blockPrimary && !input.buttons.primary) f.vars.blockPrimary = 0;

  // ---- Every ability's own logic ----
  for (const slot of ACTIONS) {
    const def = cls.abilities[slot];
    let e = edges(slot);
    if (clicksUsed && (slot === 'primary' || slot === 'secondary')) e = { pressed: false, held: false, released: e.released };
    if (slot === cancelledSlot) e = { ...e, pressed: false };
    if (slot === 'primary' && f.vars.blockPrimary) e = { pressed: false, held: false, released: false };

    // Commitment: no attacking just after a dash, and nothing at all just after missing with the hammer.
    // A button pressed a little too soon counts as pressed once that's over, so no click gets lost.
    const attack = slot === 'primary' || slot === 'secondary';
    if (f.vars.recoverT > 0 || (attack && f.vars.lockT > 0)) {
      if (e.pressed) f.vars['early_' + slot] = world.time;
      e = { pressed: false, held: false, released: e.released };
    } else if (f.vars['early_' + slot]) {
      if (world.time - f.vars['early_' + slot] < 0.4) e = { ...e, pressed: true };
      f.vars['early_' + slot] = 0;
    }

    if (def.activation === 'variable' && e.pressed && !f.placing && isReady(f, slot)) {
      f.placing = slot;
      f.vars.placeDrag = 0;
      continue;
    }
    if (!isOff(tuning, cls.id, slot)) def.update?.(ctx(slot, e));
  }
}
