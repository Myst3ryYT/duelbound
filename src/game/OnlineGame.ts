/**
 * One online game, for both sides (friends with a room code, and ranked):
 *   waiting for someone -> character select -> match -> rematch? -> character select ...
 * It owns the connection. When that drops, the guest keeps trying to come back for
 * tuning.net.reconnectWait seconds, and the match simply carries on.
 * The App gives it a few UI callbacks (OnlineUi).
 */
import type { Tuning } from '../config/tuning.ts';
import type { Keybinds } from '../config/keybinds.ts';
import type { InputSource } from '../input/InputSource.ts';
import type { Renderer } from '../render/Renderer.ts';
import { type HostRoom, type GuestPeer, makeKey, type NetLink } from '../platform/peer.ts';
import { cleanLook } from '../config/cosmetics.ts';
import { applyRules, cleanRules, type Rules } from '../config/rules.ts';
import { TUNING } from '../config/tuning.ts';
import type { NetMsg, PlayerCard } from '../net/protocol.ts';
import { cleanWorld } from '../net/trust.ts';
import { DebugLink, NET_STATS } from '../net/netDebug.ts';
import { getClass, CLASS_ORDER } from '../sim/classes/registry.ts';
import { OnlineSession, type OnlineSetup } from './OnlineSession.ts';

/** The game's version: both players need the same one, or their games would drift apart. */
export const BUILD: string = __BUILD__;

export interface Pick {
  classId: string;
  ready: boolean;
}

export interface OnlineUi {
  /** Host only: the room is open and waiting for someone to join. */
  showWaiting(code: string): void;
  /** Show / update character select. `fresh` = open it anew. */
  showLobby(game: OnlineGame, mine: Pick, theirs: Pick, fresh: boolean): void;
  /** A match started: draw and run this session. */
  startSession(session: OnlineSession): void;
  /** Something to say on the screen after a match (e.g. about the rematch). */
  afterMatch(text: string): void;
  /** They said something. */
  chat(from: string, text: string): void;
  /** Something ended the online game (they left before a match, connection failed...). */
  message(title: string, text: string): void;
}

export interface OnlineDeps {
  tuning: Tuning;
  keybinds: Keybinds;
  input: InputSource;
  renderer: Renderer;
  ui: OnlineUi;
  me: PlayerCard;
}

type Phase = 'waiting' | 'lobby' | 'match' | 'closed';

export const QUIET = 4; // seconds without hearing anything before we call the connection dead
const now = () => performance.now() / 1000;

export class OnlineGame {
  phase: Phase = 'waiting';
  readonly side: 0 | 1;
  session: OnlineSession | null = null;
  protected them: PlayerCard = { name: 'Rival', dp: null };
  protected deps: OnlineDeps;
  private room: HostRoom | null = null; // host only
  protected peer: GuestPeer | null = null; // guest only
  readonly code: string;
  private link: NetLink | null = null;
  private lastHeard = 0;
  private lostAt: number | null = null;
  private rejoining = false;
  private key = ''; // lets the guest back in
  private mine: Pick = { classId: CLASS_ORDER[0], ready: false };
  private theirs: Pick = { classId: CLASS_ORDER[0], ready: false };
  private votes = { me: false, them: false };
  private matchNo = 0;
  /** Friend games: the match rules (the host's count), and whether the host changed other numbers too. */
  rules: Rules = {};
  tweaked = false;
  private rulesNo = 0;
  private syncedAt = 0;
  private pings: number[] = [];
  private timer: number;

  constructor(side: 0 | 1, code: string, deps: OnlineDeps) {
    this.side = side;
    this.code = code;
    this.deps = deps;
    if (side === 0) this.key = makeKey();
    this.timer = window.setInterval(() => this.watch(), 500);
  }

  get hosting(): boolean {
    return this.side === 0;
  }

  /** Wait for a friend in this room. */
  static host(deps: OnlineDeps, rules: Rules, room: HostRoom): OnlineGame {
    const g = new OnlineGame(0, room.code, deps);
    g.rules = rules;
    g.useRoom(room);
    return g;
  }

  /** We're in a friend's room (joinRoom.ts). */
  static joined(code: string, deps: OnlineDeps, peer: GuestPeer, link: NetLink): OnlineGame {
    const g = new OnlineGame(1, code, deps);
    g.peer = peer;
    g.attach(link);
    return g;
  }

  /** Nobody has come yet and the room is needed for something else (a 2v2): hand it over. */
  giveRoom(): HostRoom | null {
    const room = this.room;
    this.room = null;
    this.close();
    return room;
  }

  protected useRoom(room: HostRoom): void {
    this.room = room;
    room.onGuest = (link, key) => {
      const back = key === this.key;
      if (!back && (this.link?.open || (this.phase !== 'waiting' && !this.session?.matchOver))) return link.close(); // full
      if (!back) this.phase = 'waiting';
      this.attach(link);
    };
  }

  /** Start using this connection (the first one, or a new one after a drop). */
  protected attach(real: NetLink): void {
    if (this.phase === 'closed') return real.close();
    const old = this.link;
    const link = new DebugLink(real); // adds fake lag when testing (dev panel)
    this.link = link;
    old?.close();
    this.lostAt = null;
    this.lastHeard = now();
    if (this.session) this.session.lostAt = null;
    link.onMessage = (m) => link === this.link && this.onMessage(m as NetMsg);
    link.onClose = () => link === this.link && this.lost();
    this.pings = [];
    this.send({ t: 'hello', v: BUILD, card: this.deps.me, key: this.side === 0 ? this.key : undefined });
    if (this.side === 0) this.sendRules();
    for (let i = 0; i < 4; i++) setTimeout(() => this.ping(), i * 60);
    if (this.phase === 'waiting') this.toLobby();
    else if (this.phase === 'lobby') this.sendPick();
  }

  protected send(m: NetMsg, fast = false): void {
    if (fast) this.link?.sendFast(m);
    else this.link?.send(m);
  }

  // ---------------------------------------------------------- connection ----

  private ping(): void {
    this.send({ t: 'ping', at: performance.now() }, true);
  }

  /** Twice a second: ping, and notice when things go quiet. */
  private watch(): void {
    if (this.phase === 'closed' || this.phase === 'waiting') return;
    if (this.link) {
      this.ping();
      if (now() - this.lastHeard > QUIET) this.lost();
    } else if (this.lostAt !== null && now() - this.lostAt > this.deps.tuning.net.reconnectWait) {
      this.lostAt = null;
      this.gone('Connection lost', `The connection to ${this.them.name} was lost.`);
    }
    const s = this.session;
    if (s && this.phase === 'match') this.checkSync(s);
  }

  /** The connection dropped: wait for them (host) or try to get back in (guest). */
  private lost(): void {
    this.link?.close();
    this.link = null;
    if (this.phase === 'closed' || this.phase === 'waiting') return;
    if (this.lostAt === null) this.lostAt = Math.max(now() - QUIET, this.lastHeard);
    if (this.session && !this.session.matchOver) this.session.lostAt = this.lostAt;
    void this.rejoin();
  }

  /** A new connection to the same game, or an error. */
  protected async reconnect(): Promise<NetLink> {
    if (!this.peer) throw new Error('Only the guest can rejoin');
    return this.peer.join(this.code, 4000, this.key);
  }

  /** Coming back directly didn't work: next time through the server. (Ranked has its own way, see there.) */
  protected tryServer(): void {
    if (this.peer) this.peer.viaServer = true;
  }

  private async rejoin(): Promise<void> {
    if (this.side === 0 || this.rejoining) return;
    this.rejoining = true;
    while (this.lostAt !== null && !this.isClosed()) {
      try {
        this.attach(await this.reconnect());
      } catch {
        this.tryServer();
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    this.rejoining = false;
  }
  private isClosed(): boolean {
    return this.phase === 'closed';
  }

  /** They're not coming back. */
  protected gone(title: string, text: string): void {
    this.link?.close();
    this.link = null;
    const s = this.session;
    if (this.phase === 'match' && s) {
      if (s.winner < 0) s.end(this.side, title);
      this.deps.ui.afterMatch(`${this.them.name} left.`);
      if (!this.staysOpen) this.close(); // (a host's room stays open for the next friend)
      return;
    }
    if (this.staysOpen) this.phase = 'waiting';
    else this.close();
    this.deps.ui.message(title, this.staysOpen ? `${text} Your room is still open.` : text);
  }

  // ------------------------------------------------------------ messages ----

  /** They introduced themselves. */
  protected knowThem(card: PlayerCard | undefined): void {
    this.them = { name: cleanName(card?.name), dp: typeof card?.dp === 'number' ? card.dp : null, look: cleanLook(card?.look) };
  }

  /** Does the room stay open for someone new when they leave? */
  protected get staysOpen(): boolean {
    return this.room !== null;
  }

  /** The numbers to play with (the host's count). */
  protected numbers(): object {
    const t = structuredClone(this.deps.tuning);
    applyRules(t, this.rules);
    return t;
  }

  /** The other player. */
  get rival(): PlayerCard {
    return this.them;
  }

  /** Host, before a match: play by other rules. Both players have to say they're ready again. */
  setRules(rules: Rules): void {
    this.rules = rules;
    this.rulesNo++;
    this.mine.ready = this.theirs.ready = false;
    this.sendRules();
    if (this.phase === 'lobby') this.showLobby(false);
  }

  protected sendRules(): void {
    this.tweaked = JSON.stringify(this.deps.tuning) !== JSON.stringify(TUNING);
    this.send({ t: 'rules', n: this.rulesNo, rules: this.rules, tweaked: this.tweaked });
  }

  private sendPick(): void {
    this.send({ t: 'pick', ...this.mine, rules: this.rulesNo });
  }

  get myPick(): Pick {
    return this.mine;
  }

  private onMessage(m: NetMsg): void {
    if (!m || typeof m !== 'object') return;
    this.lastHeard = now();
    switch (m.t) {
      case 'i':
        this.session?.rollback.receive(m);
        return;
      case 'ping':
        this.send({ t: 'pong', at: Number(m.at) }, true);
        return;
      case 'pong': {
        const ms = performance.now() - m.at;
        if (!(ms >= 0 && ms < 60_000)) return;
        this.pings.push(ms);
        if (this.pings.length > 7) this.pings.shift();
        NET_STATS.pingMs = this.pings.slice().sort((a, b) => a - b)[this.pings.length >> 1];
        return;
      }
      case 'hello':
        if (m.v !== BUILD) {
          this.close();
          this.deps.ui.message('Different versions', 'One of you has an older version of the game open. Refresh the page on both sides and try again.');
          return;
        }
        this.knowThem(m.card);
        if (this.side === 1 && typeof m.key === 'string') this.key = m.key.slice(0, 60);
        if (this.phase === 'lobby') this.showLobby(false);
        return;
      case 'pick':
        if (this.phase !== 'lobby' || !getClass(m.classId)) return;
        this.theirs = { classId: m.classId, ready: m.ready === true && m.rules === this.rulesNo }; // (ready for the old rules doesn't count)
        this.showLobby(false);
        this.maybeStart();
        return;
      case 'rules':
        if (this.side !== 1) return;
        this.rules = cleanRules(m.rules);
        this.tweaked = m.tweaked === true;
        this.rulesNo = Number(m.n);
        this.mine.ready = this.theirs.ready = false;
        if (this.phase === 'lobby') this.showLobby(false);
        return;
      case 'start':
        if (this.side !== 1 || this.phase !== 'lobby' || !Number.isFinite(m.m)) return;
        if (!Array.isArray(m.classes) || m.classes.length !== 2 || !m.classes.every((c) => getClass(c))) return;
        this.start({ matchNo: m.m, seat: 1, classes: m.classes, names: [this.them.name, this.deps.me.name], tuning: m.tuning, them: this.them, pingMs: NET_STATS.pingMs });
        return;
      case 'sync':
        if (this.side === 1 && m.m === this.matchNo && this.session) {
          const world = cleanWorld(m.world, this.session.rollback.certain);
          if (world) this.session.rollback.importState(world);
        }
        return;
      case 'rematch':
        this.votes.them = true;
        this.countVotes();
        return;
      case 'chat':
        if (typeof m.text === 'string') this.deps.ui.chat(this.them.name, m.text.slice(0, 120));
        return;
      case 'leave':
        this.gone('Opponent left', `${this.them.name} left.`);
        return;
    }
  }

  chat(text: string): void {
    this.send({ t: 'chat', text });
  }

  // ------------------------------------------------- lobby, match, rematch ----

  protected toLobby(): void {
    this.phase = 'lobby';
    this.session = null;
    this.votes = { me: false, them: false };
    this.mine.ready = this.theirs.ready = false;
    if (this.side === 0) this.sendRules(); // (in case the host changed a number since)
    this.showLobby(true);
  }

  private showLobby(fresh: boolean): void {
    this.deps.ui.showLobby(this, this.mine, this.theirs, fresh);
  }

  /** Local player changed their pick / ready state. */
  pick(classId: string, ready: boolean): void {
    if (this.phase !== 'lobby') return;
    this.mine = { classId, ready };
    this.sendPick();
    this.maybeStart();
  }

  /** Both ready: the host gives the starting signal. */
  private maybeStart(): void {
    if (this.side !== 0 || this.phase !== 'lobby' || !this.mine.ready || !this.theirs.ready || !this.link) return;
    const setup: OnlineSetup = {
      matchNo: this.matchNo + 1,
      seat: 0,
      classes: [this.mine.classId, this.theirs.classId],
      names: [this.deps.me.name, this.them.name],
      tuning: this.numbers(),
      them: this.them,
      pingMs: NET_STATS.pingMs,
    };
    this.send({ t: 'start', m: setup.matchNo, tuning: setup.tuning, classes: [this.mine.classId, this.theirs.classId], names: [this.deps.me.name, this.them.name] });
    this.start(setup);
  }

  protected start(setup: OnlineSetup): void {
    const d = this.deps;
    this.matchNo = setup.matchNo;
    this.session = new OnlineSession(d.keybinds, d.input, d.renderer, setup, (p) => this.send(p, true));
    this.phase = 'match';
    this.votes = { me: false, them: false };
    d.ui.startSession(this.session);
  }

  /** Friend games: if the two games ever differ, the host's is copied over. */
  protected checkSync(s: OnlineSession): void {
    if (!s.rollback.desynced || this.side !== 0 || now() - this.syncedAt < 2) return;
    this.syncedAt = now();
    this.send({ t: 'sync', m: this.matchNo, world: s.rollback.exportState() });
    s.rollback.clearDesync();
  }

  rematch(): void {
    this.votes.me = true;
    this.send({ t: 'rematch' });
    this.countVotes();
  }

  private countVotes(): void {
    if (this.phase !== 'match') return;
    if (this.votes.me && this.votes.them) this.toLobby();
    else this.deps.ui.afterMatch(this.votes.me ? `Waiting for ${this.them.name}...` : `${this.them.name} wants a rematch!`);
  }

  /** Leave on purpose. */
  leave(): void {
    this.leaveQuietly();
  }

  protected leaveQuietly(): void {
    this.send({ t: 'leave' });
    this.close();
  }

  protected close(): void {
    this.phase = 'closed';
    clearInterval(this.timer);
    const { link, room, peer } = this;
    // (a moment later, so a last message still gets out)
    setTimeout(() => {
      link?.close();
      room?.close();
      peer?.close();
    }, 150);
  }
}

export function cleanName(name: unknown, or = 'Rival'): string {
  const s = String(name ?? '').replace(/[^\w \-]/g, '').trim().slice(0, 14);
  return s || or;
}
