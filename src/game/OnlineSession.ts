/**
 * An online match. Both computers run the whole game; net/rollback.ts keeps them the same.
 * This adds what the player sees and hears: smooth corrections, sounds, and what happens
 * when the connection drops.
 */
import { TUNING, type Tuning } from '../config/tuning.ts';
import type { Keybinds } from '../config/keybinds.ts';
import type { InputSource } from '../input/InputSource.ts';
import type { Fighter, MatchState, PlayerInput, World } from '../sim/types.ts';
import { createMatchWorld } from '../sim/world.ts';
import type { Renderer } from '../render/Renderer.ts';
import { deepAssignNumbers } from '../dev/tuningFile.ts';
import { Rollback, type InputPacket } from '../net/rollback.ts';
import type { PlayerCard } from '../net/protocol.ts';
import { rankOf, RANKS } from '../config/ranks.ts';
import { NET_STATS } from '../net/netDebug.ts';
import { Session } from './Session.ts';

type Pos = { x: number; y: number };

export interface OnlineSetup {
  matchNo: number;
  side: 0 | 1;
  classes: [string, string];
  names: [string, string];
  tuning: unknown; // the host's numbers
  them: PlayerCard;
  pingMs: number;
}

export class OnlineSession extends Session {
  readonly side: 0 | 1;
  readonly rollback: Rollback;
  /** Set when the match was cut short (someone left): the reason to show. */
  endReason: string | null = null;
  /** The connection is gone since then (seconds), or null. */
  lostAt: number | null = null;
  private forcedWinner: 0 | 1 | null = null;
  private them: PlayerCard;
  private send: (p: InputPacket) => void;
  private drawn = new Map<number, Pos>(); // where everything was drawn last tick
  private offsets = new Map<number, Pos>(); // how far each thing is drawn from its real place (corrections fade out)

  constructor(keybinds: Keybinds, input: InputSource, renderer: Renderer, setup: OnlineSetup, send: (p: InputPacket) => void) {
    // A copy of its own, so the dev panel can't change a running online match.
    const tuning: Tuning = structuredClone(TUNING);
    deepAssignNumbers(tuning, setup.tuning as object);
    super(tuning, keybinds, input, renderer);
    this.side = setup.side;
    this.send = send;
    this.them = setup.them;
    this.rivalName = setup.names[1 - setup.side];
    this.world = createMatchWorld(tuning, 'online', setup.classes, setup.names);
    // A tiny delay on your own inputs (17 to 50 ms, by ping) saves most corrections.
    const delay = setup.pingMs < 40 ? 1 : setup.pingMs < 110 ? 2 : 3;
    NET_STATS.delay = delay;
    this.rollback = new Rollback(this.world, tuning, this.player.id, this.opponent.id, delay, setup.matchNo);
    this.rollback.onEvents = (events, world) => this.playEvents(events, world);
    renderer.reset();
  }

  get online(): boolean {
    return true;
  }
  get speed(): number {
    return this.rollback.speed;
  }
  get player(): Fighter {
    return this.world.fighters.find((f) => f.side === this.side)!;
  }
  get opponent(): Fighter {
    return this.world.fighters.find((f) => f.side !== this.side)!;
  }

  protected gatherInputs(): Map<number, PlayerInput> {
    return new Map(); // (not used: see step)
  }

  /** The result that counts: only what's certain. */
  private get result(): MatchState {
    return this.rollback.certain.match!;
  }
  get matchOver(): boolean {
    return this.forcedWinner !== null || this.result.phase === 'matchOver';
  }
  /** Side that won (-1 = still going). */
  get winner(): -1 | 0 | 1 {
    return this.forcedWinner ?? this.result.matchWinner;
  }

  step(): void {
    if (this.forcedWinner !== null) return;
    const rb = this.rollback;
    rb.correct();
    this.world = rb.world;
    this.absorbCorrections();
    this.prev = new Map(this.drawn);
    if (!rb.waiting) {
      const me = this.player;
      rb.advance(this.input.sample(this.renderer.view.screenToWorld, me.x, me.y));
      this.world = rb.world;
      for (const [id, o] of this.offsets) {
        o.x *= this.tuning.net.smoothing;
        o.y *= this.tuning.net.smoothing;
        if (Math.abs(o.x) + Math.abs(o.y) < 0.5) this.offsets.delete(id);
      }
    }
    this.drawn.clear();
    for (const t of this.things()) this.drawn.set(t.id, this.shown(t));
    this.send(rb.packet());
    NET_STATS.rollback = rb.lastRollback;
    NET_STATS.guessing = rb.tick - rb.confirmed;
  }

  private things(): (Pos & { id: number })[] {
    return [...this.world.fighters, ...this.world.projectiles, ...this.world.objects];
  }
  private shown(t: Pos & { id: number }): Pos {
    const o = this.offsets.get(t.id);
    return o ? { x: t.x + o.x, y: t.y + o.y } : { x: t.x, y: t.y };
  }

  /** After a correction things are suddenly somewhere else: keep drawing them where they were, and let them slide over. */
  private absorbCorrections(): void {
    for (const t of this.things()) {
      const was = this.drawn.get(t.id);
      if (!was) continue;
      const x = was.x - t.x;
      const y = was.y - t.y;
      const d = Math.hypot(x, y);
      if (d < 0.5 || d > 260) this.offsets.delete(t.id); // (too far to slide: just jump)
      else this.offsets.set(t.id, { x, y });
    }
  }

  renderState(alpha: number): { world: World; prev: Map<number, Pos>; alpha: number } {
    const w = this.world;
    const sure = this.result;
    let match = w.match!;
    // Never show a K.O. or a result that's only a guess.
    if (match.phase !== sure.phase && match.phase !== 'fight' && sure.phase === 'fight') match = { ...sure, roundTime: match.roundTime };
    if (this.forcedWinner !== null) match = { ...match, phase: 'matchOver', matchWinner: this.forcedWinner };
    const move = <T extends Pos & { id: number }>(list: T[]) => (this.offsets.size ? list.map((t) => (this.offsets.has(t.id) ? { ...t, ...this.shown(t) } : t)) : list);
    const unsureKo = match.phase === 'fight';
    const fighters = move(w.fighters).map((f) => (unsureKo && f.hp <= 0 ? { ...f, hp: 1 } : f));
    return { world: { ...w, match, fighters, projectiles: move(w.projectiles), objects: move(w.objects) }, prev: this.prev, alpha };
  }

  /** End the match now (someone left or never came back). */
  end(winner: 0 | 1, reason: string): void {
    if (this.winner >= 0) return;
    this.forcedWinner = winner;
    this.endReason = reason;
    this.lostAt = null;
  }

  banner(): string | null {
    if (this.lostAt === null) return null;
    const left = Math.max(0, Math.ceil(this.tuning.net.reconnectWait - (performance.now() / 1000 - this.lostAt)));
    return `Connection trouble: waiting ${left}s for ${this.rivalName}`;
  }

  // The dev panel's test buttons don't work online.
  damageOpponent(): void {}
  damageSelf(): void {}
  healAll(): void {}

  protected threat() {
    const { dp } = this.them;
    if (dp === null) return { label: 'Human', level: 3 };
    return { label: `${rankOf(dp).name} ${dp} DP`, level: Math.max(1, RANKS.indexOf(rankOf(dp))) };
  }

  protected helpLines(): string[] {
    return [`ONLINE  ${Math.round(NET_STATS.pingMs)} ms`, `${this.key('pause')}  menu (no pause)`, 'ENTER  chat'];
  }
}
