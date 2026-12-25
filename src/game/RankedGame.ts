/**
 * A ranked match: the server found an opponent, and the two computers connect to each other like in a
 * friend game. If no direct connection works, everything goes through the server instead.
 * Afterwards both sides tell the server how it went; it only hands out Duel Points if they agree.
 */
import { TUNING } from '../config/tuning.ts';
import { loadSetting } from '../platform/storage.ts';
import { NET_STATS } from '../net/netDebug.ts';
import { GuestPeer, HostRoom, type NetLink } from '../platform/peer.ts';
import type { FromServer } from '../net/serverProtocol.ts';
import type { Matchmaker, Result } from '../net/matchmaker.ts';
import { OnlineGame, type OnlineDeps } from './OnlineGame.ts';
import type { OnlineSession, OnlineSetup } from './OnlineSession.ts';

const DIRECT_TIME = 9000; // ms to try a direct connection before going through the server
const VIA = 'via'; // (over the server) "let's go through the server"
const PICK_TIME = 30; // seconds to pick a fighter
const now = () => performance.now() / 1000;

export class RankedGame extends OnlineGame {
  /** What the server decided (null = not yet). */
  result: Result | null = null;
  onResult: (r: Result) => void = () => {};
  private server: Matchmaker;
  private relay: RelayLink | null = null;
  private began = now();
  private lobbyAt = 0;
  private reported = false;
  private claimedAt = 0;
  private check: number;
  /** Settings: never connect directly, so the opponent's computer doesn't learn our internet address. */
  private hidden = loadSetting('hideAddress', false);

  constructor(deps: OnlineDeps, server: Matchmaker, m: Extract<FromServer, { t: 'match' }>) {
    super(m.side, m.code, deps);
    this.server = server;
    this.them = m.them;
    server.onResult = (r) => this.decided(r);
    server.onClaim = () => (this.claimedAt = now());
    server.onRelay = (d) => this.fromRelay(d);
    this.check = window.setInterval(() => this.look(), 250);
    void (m.side === 0 ? this.openRoom() : this.findRoom());
  }

  /** Seconds left to pick a fighter. */
  get pickLeft(): number {
    return Math.max(0, Math.ceil(PICK_TIME - (now() - this.lobbyAt)));
  }

  // ---------------------------------------------------------- connecting ----

  private async openRoom(): Promise<void> {
    if (this.hidden) return this.server.relay(VIA); // tell the guest not to wait for a direct connection
    try {
      const room = await HostRoom.create(this.code);
      if (this.phase === 'closed') room.close();
      else this.useRoom(room);
    } catch {
      /* the guest will come through the server */
    }
  }

  private async findRoom(): Promise<void> {
    if (this.hidden) return this.attach(this.newRelay());
    const until = performance.now() + DIRECT_TIME;
    this.peer = new GuestPeer();
    while (performance.now() < until && this.phase === 'waiting') {
      try {
        return this.attach(await this.peer.join(this.code, until - performance.now()));
      } catch {
        await new Promise((r) => setTimeout(r, 500)); // the room may not be open yet
      }
    }
    if (this.phase === 'waiting' && !this.relay) this.attach(this.newRelay());
  }

  /** After a drop: once more directly, then through the server. */
  private directTries = 0;
  protected async reconnect(): Promise<NetLink> {
    if (!this.hidden && this.directTries++ < 1) return super.reconnect();
    return this.newRelay();
  }

  private newRelay(): RelayLink {
    this.relay = new RelayLink((d) => this.server.relay(d));
    return this.relay;
  }

  /** Something from the other player by way of the server. */
  private fromRelay(d: string): void {
    if (d === VIA) {
      if (this.side === 1 && this.phase === 'waiting' && !this.relay) {
        this.peer?.close();
        this.attach(this.newRelay());
      }
      return;
    }
    if (!this.relay?.open) {
      if (this.side === 1) return; // (the guest decides when to switch)
      this.attach(this.newRelay());
    }
    this.relay!.receive(d);
  }

  protected attach(link: NetLink): void {
    NET_STATS.relayed = link instanceof RelayLink;
    super.attach(link);
  }

  // --------------------------------------------------------------- match ----

  protected sendRules(): void {} // ranked is always the normal game
  protected knowThem(): void {} // the server already told us who they are
  protected get staysOpen(): boolean {
    return false;
  }
  /** Nothing to send: everyone plays with the game's own numbers (see start). */
  protected numbers(): object {
    return {};
  }

  protected toLobby(): void {
    this.lobbyAt = now();
    super.toLobby();
  }

  protected start(setup: OnlineSetup): void {
    this.server.started();
    super.start({ ...setup, tuning: TUNING });
  }

  /** Four times a second: time limits, and telling the server how it went. */
  private look(): void {
    if (this.phase === 'waiting' && now() - this.began > 25) return this.stop('No connection', `Couldn't connect to ${this.them.name}. No points changed.`);
    if (this.phase === 'lobby') {
      if (this.pickLeft <= 0 && !this.myPick.ready) this.pick(this.myPick.classId, true);
      if (now() - this.lobbyAt > PICK_TIME + 15) this.stop('No answer', `${this.them.name} never picked a fighter. No points changed.`);
    }
    const s = this.session;
    if (!s || this.reported) return;
    if (s.winner >= 0) this.report(s, s.winner);
    else if (this.claimedAt && now() - this.claimedAt > 6) this.report(s, -1); // they say it's over, but it isn't here
  }

  private report(s: OnlineSession, winner: -1 | 0 | 1): void {
    this.reported = true;
    const w = s.rollback.certain;
    this.server.report({ winner, sum: JSON.stringify([w.match!.wins, w.fighters.map((f) => f.hp)]), clean: !s.rollback.desynced, left: s.endReason !== null });
  }

  /** The two games no longer match (a bug, or someone tampered with theirs): stop, nobody gets points. */
  protected checkSync(s: OnlineSession): void {
    if (!s.rollback.desynced || s.winner >= 0) return;
    this.report(s, -1);
    this.stop('Match stopped', "Your two games didn't agree on what happened. No points changed.");
  }

  private stop(title: string, text: string): void {
    if (this.phase === 'closed') return;
    if (!this.reported) this.server.quit(false);
    this.leaveQuietly();
    this.deps.ui.message(title, text);
  }

  private decided(r: Result): void {
    this.result = r;
    this.onResult(r);
    if (this.phase === 'lobby' || this.phase === 'waiting') {
      this.leaveQuietly();
      this.deps.ui.message('Called off', `${r.why}. No points changed.`);
    } else if (r.outcome === 'win' && this.session && this.session.winner < 0) this.session.end(this.side, 'They gave up');
  }

  protected gone(title: string, text: string): void {
    if (this.phase === 'lobby') return this.stop(title, `${text} No points changed.`);
    super.gone(title, text);
  }

  /** Leaving on purpose. In the middle of a fight that's a loss. */
  leave(): void {
    if (!this.result && !this.reported && (!this.session || this.session.winner < 0)) this.server.quit(true);
    super.leave();
  }

  protected close(): void {
    if (this.session && this.session.winner >= 0 && !this.reported) this.report(this.session, this.session.winner);
    super.close();
    clearInterval(this.check);
  }
}

/** A connection that goes through the server. */
class RelayLink implements NetLink {
  open = true;
  onMessage: (msg: unknown, fast: boolean) => void = () => {};
  onClose: () => void = () => {};
  private out: (d: string) => void;
  private odd = false;

  constructor(out: (d: string) => void) {
    this.out = out;
  }
  send(msg: unknown): void {
    if (this.open) this.out(JSON.stringify(msg));
  }
  sendFast(msg: unknown): void {
    this.odd = !this.odd;
    if (this.odd || (msg as { t?: string }).t !== 'i') this.send(msg); // half as often is plenty: every packet repeats the last one
  }
  receive(d: string): void {
    if (!this.open) return;
    try {
      this.onMessage(JSON.parse(d), false);
    } catch {
      /* garbled */
    }
  }
  close(): void {
    this.open = false;
  }
}
