/**
 * A Session runs one World: it gathers inputs, steps the simulation, and turns
 * the simulation's events into sounds and visuals. Training and bot matches are
 * all sessions, and so are online matches. This base class holds what they share.
 */
import type { Feats } from './feats.ts';
import type { Tuning } from '../config/tuning.ts';
import type { Keybinds } from '../config/keybinds.ts';
import type { InputSource } from '../input/InputSource.ts';
import { fillsScreen } from '../platform/comfort.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { ACTIONS, type Fighter, type GameEvent, type PlayerInput, type World } from '../sim/types.ts';
import { applyDamage, resetHp, stepWorld } from '../sim/world.ts';
import { getClass } from '../sim/classes/registry.ts';
import { abilityNow, buildPreview, isOff, isReady } from '../sim/abilities.ts';
import type { LocalView, Renderer } from '../render/Renderer.ts';
import type { HudAbility, HudInfo } from '../render/hud.ts';
import { playRise, playSound, playSoundByName } from '../audio/sfx.ts';
import { nextParry } from '../sim/kick.ts';

export abstract class Session {
  world!: World;
  /** Positions from the previous tick (everything that moves), for smooth drawing between ticks. */
  prev = new Map<number, { x: number; y: number }>();
  protected tuning: Tuning;
  protected keybinds: Keybinds;
  protected input: InputSource;
  protected renderer: Renderer;
  private form = 0; // the Shifter: which animal we were a moment ago
  private coolingDown = new Set<string>(); // which of our abilities were cooling down a moment ago
  private risingFor = 0; // id of the thing the rising parry sound was last played for

  constructor(tuning: Tuning, keybinds: Keybinds, input: InputSource, renderer: Renderer) {
    this.tuning = tuning;
    this.keybinds = keybinds;
    this.input = input;
    this.renderer = renderer;
  }

  /** The player sitting at this computer. */
  abstract get player(): Fighter;
  /** Whoever they're fighting (dummy, bot, or the other player). */
  abstract get opponent(): Fighter;
  /** Inputs for every fighter this tick (the local player's comes from the keyboard/mouse). */
  protected abstract gatherInputs(local: PlayerInput): Map<number, PlayerInput>;
  /** Text shown bottom-left. */
  protected abstract helpLines(): string[];

  /** Shown on the opponent's file card: words, and 0 to 5 red blocks. */
  protected threat(): HudInfo['threat'] {
    return { label: 'Human', level: 3 };
  }

  /** Run one fixed simulation tick. */
  step(): void {
    const me = this.player;
    const inputs = this.gatherInputs(this.input.sample(this.renderer.view.screenToWorld, me.x, me.y));
    this.prev.clear();
    for (const f of this.world.fighters) this.prev.set(f.id, { x: f.x, y: f.y });
    for (const p of this.world.projectiles) this.prev.set(p.id, { x: p.x, y: p.y });
    for (const o of this.world.objects) this.prev.set(o.id, { x: o.x, y: o.y });
    stepWorld(this.world, inputs, this.tuning);
    this.flushEvents();
  }

  /** The numbers this match is played with. */
  get numbers(): Tuning {
    return this.tuning;
  }

  /** How fast time runs (online: a touch slower or faster to stay level with the other computer). */
  get speed(): number {
    return 1;
  }

  /** What to call the other player. */
  protected rivalName = 'Rival';

  /** Session-specific keys. Call once per frame. */
  handleMenuKeys(): void {}

  /** False until there is something to draw. */
  get ready(): boolean {
    return true;
  }

  /** Online sessions keep running while the pause menu is open. */
  get online(): boolean {
    return false;
  }

  /** A message across the screen (e.g. 'Opponent disconnected'), or null. */
  banner(): string | null {
    return null;
  }

  /**
   * What to draw this frame. Normally the current world, blended with the previous
   * tick by alpha. Online overrides this to hide corrections.
   */
  renderState(alpha: number): { world: World; prev: Map<number, { x: number; y: number }>; alpha: number } {
    return { world: this.world, prev: this.prev, alpha };
  }

  /** Clean up when leaving this session. */
  dispose(): void {}

  /** True when the match has ended (training never ends). */
  get matchOver(): boolean {
    return this.world.match?.phase === 'matchOver';
  }

  /** What the renderer needs to know about the local player (worked out every frame). */
  localView(): LocalView {
    const me = this.player;
    const cross = this.input.crosshair();
    const aim = cross ? this.renderer.view.screenToWorld(cross.x, cross.y) : null;
    const at = aim ?? { x: me.aimX, y: me.aimY };
    const preview = buildPreview(this.world, this.tuning, me, getClass(me.classId), at.x, at.y);
    // No uses left (e.g. all mirrors recharging): show it as blocked.
    if (preview && me.placing && !isReady(me, me.placing) && !me.vars.placeDrag) preview.valid = false;
    this.noticeReady(me);
    return { playerId: me.id, aim, preview, parry: this.parryWarning() };
  }

  /** One of our abilities just came back: play a sound and pop its icon up over our head. (Not for the quick ones.) */
  private noticeReady(me: Fighter): void {
    // (another animal: other abilities, nothing came back)
    const form = me.vars.animal ?? 0;
    if (form !== this.form) this.coolingDown.clear();
    this.form = form;
    for (const slot of ACTIONS) {
      if (slot === 'primary' || slot === 'mobility' || me.cooldownTotals[slot] < 2) continue;
      if (!isReady(me, slot)) this.coolingDown.add(slot);
      else if (this.coolingDown.delete(slot) && me.hp > 0 && this.world.match?.phase !== 'countdown') {
        playSound('ability_ready');
        this.renderer.juice.popIcon(abilityNow(getClass(me.classId)!, me, slot).icon);
      }
    }
  }

  /** Something is about to hit us that a kick could send back: the hint, a split second before. Plays its little sound once for each thing. */
  private parryWarning(): LocalView['parry'] {
    const world = this.world;
    const me = world.fighters.find((f) => f.id === this.player.id);
    const { warning, parryWindow } = this.tuning.kick;
    const fighting = !world.match || world.match.phase === 'fight';
    const cue = me && me.hp > 0 && fighting && me.stunT <= 0 && !(me.vars.gloveT > 0) && me.kickCd <= 0 && me.invulnT <= 0 ? nextParry(world, this.tuning, me, warning) : null;
    if (!cue) {
      this.risingFor = 0;
      return null;
    }
    if (this.risingFor !== cue.id) {
      this.risingFor = cue.id;
      playRise(cue.t, me!.x);
    }
    return { t: cue.t, total: warning, now: cue.t < parryWindow * 0.7, key: this.key('kick') };
  }

  hud(): HudInfo {
    return {
      helpLines: this.helpLines(),
      abilities: this.abilityHud(),
      roundTimeTotal: this.tuning.match.roundTime,
      roundsToWin: this.tuning.match.roundsToWin,
      threat: this.threat(),
      mySide: this.player.side,
      rivalName: this.rivalName,
      banner: this.banner(),
    };
  }

  protected key(name: keyof Keybinds): string {
    const keys = this.keybinds[name];
    return keyLabel(name === 'pause' && fillsScreen() ? (keys[1] ?? keys[0]) : keys[0]);
  }

  private abilityHud(): HudAbility[] {
    const me = this.player;
    const cls = getClass(me.classId);
    if (!cls) return [];
    const slow = this.tuning.rules.cooldowns; // (a match rule: longer or shorter cooldowns)
    const kick: HudAbility = {
      basic: true,
      icon: 'icon_kick',
      name: 'Kick',
      key: keyLabel(this.keybinds.kick[0]),
      cooldown: me.kickCd,
      total: this.tuning.kick.cooldown,
      active: false,
      ready: me.kickCd <= 0,
      disabled: !this.tuning.rules.kick || me.vars.silenced > 0 || me.vars.mountT > 0,
    };
    const { block, rules } = this.tuning;
    const guard: HudAbility = {
      ...kick,
      name: 'Block',
      key: keyLabel(this.keybinds.block[0]),
      cooldown: me.vars.guardUsed ?? 0,
      total: block.guard,
      active: me.vars.blocking > 0,
      ready: !me.vars.guardBroken && !(me.vars.guardUsed > 0),
      disabled: !rules.block || me.vars.silenced > 0 || me.vars.mountT > 0,
    };
    return [...ACTIONS.map((slot) => ({
      basic: slot === 'mobility',
      ...abilityNow(cls, me, slot),
      key: keyLabel(this.keybinds[slot][0]),
      cooldown: me.cooldowns[slot] * (slot === 'primary' ? 1 : slow),
      total: me.cooldownTotals[slot] * (slot === 'primary' ? 1 : slow),
      active: me.placing === slot || (slot === 'secondary' && me.vars.hamT > 0) || (slot === 'ability1' && me.vars.gloveT > 0) || (slot === 'ability2' && (me.vars.hand > 0 || me.vars.phaseT > 0)) || (slot === 'secondary' && (me.vars.clapT > 0 || me.vars.outT > 0)) || (slot === 'ability1' && me.vars.hayT > 0) || ACTIONS[me.vars.holding - 1] === slot,
      count: slot === 'primary' ? cls.ammo?.(me, this.tuning)?.current : undefined,
      charges: me.chargeMax[slot] > 0 ? me.charges[slot] : undefined,
      chargeMax: me.chargeMax[slot] > 0 ? me.chargeMax[slot] : undefined,
      disabled: isOff(this.tuning, cls.id, slot) || me.vars.silenced > 0 || (me.vars.mountT > 0 && slot !== 'primary' && slot !== 'ability2'), // (caught in a Boxer's ring, or on the horse)
      ready: isReady(me, slot) || (me.chargeMax[slot] === 0 && me.cooldownTotals[slot] < 0.75), // tiny cooldowns (fire rate) don't flash the icon
    })), kick, guard];
  }

  // ---- Dev panel test buttons ----
  damageOpponent(amount: number): void {
    applyDamage(this.world, this.opponent, amount, this.player.id);
    this.flushEvents();
  }
  damageSelf(amount: number): void {
    applyDamage(this.world, this.player, amount, this.opponent.id);
    this.flushEvents();
  }
  healAll(): void {
    for (const f of this.world.fighters) resetHp(this.world, f);
    this.flushEvents();
  }

  /** Turn simulation events into sounds and visual effects, then clear them. */
  protected flushEvents(): void {
    this.playEvents(this.world.events, this.world);
    this.world.events.length = 0;
  }

  /** Watches for achievements, in matches that count (the App decides). */
  feats: Feats | null = null;

  /** Play sounds and effects for simulation events. */
  protected playEvents(events: GameEvent[], world: World): void {
    this.feats?.see(events, world, this.player);
    for (const e of events) {
      this.renderer.onEvent(e, world);
      if (e.type === 'damage') {
        const mine = e.targetId !== this.player.id;
        // Your own hits ring out higher as the combo grows; hits on you sound duller.
        playSound('hit', { x: e.x, vol: 0.6 + Math.min(0.7, e.amount / 60), pitch: mine ? 1 + Math.min(0.6, this.renderer.juice.combo.hits * 0.03) : 0.75 });
        if (e.amount >= this.tuning.visuals.shakeMinDamage) playSound('big_hit', { x: e.x });
        const target = world.fighters.find((f) => f.id === e.targetId);
        if (target?.kind === 'player' && target.hp <= 0) playSound('ko');
      }
      if (e.type === 'parry') playSound('parry', { x: e.x, pitch: 0.7 + e.power * 0.3 }); // higher with every parry in a rally
      if (e.type === 'hpReset') playSound('reset');
      if (e.type === 'sound') playSoundByName(e.sound, e.x || e.y ? { x: e.x } : {}); // (0, 0) = not from anywhere: no left / right
    }
  }
}
