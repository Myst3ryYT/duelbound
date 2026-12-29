/**
 * A friendly 2v2: one room, four seats (0 and 1 are the left team, 2 and 3 the right one).
 *   room (pick a seat, the host can add bots) -> pick (fighters) -> match -> rematch? -> pick ...
 *
 * Everyone is connected to the host only. The host decides everything and sends the whole room to everybody
 * whenever something changes; the guests only ask ("I'd like that seat", "I'm ready"). During a match the host also
 * passes the inputs along (net/rollback.ts) and plays the bots.
 * If a guest's connection drops they have tuning.net.reconnectWait seconds to come back, then a bot takes their place.
 */
import type { Look } from '../config/cosmetics.ts';
import { cleanLook } from '../config/cosmetics.ts';
import { applyRules, cleanRules, type Rules } from '../config/rules.ts';
import { TUNING } from '../config/tuning.ts';
import { DebugLink, NET_STATS } from '../net/netDebug.ts';
import type { PlayerCard, RoomSeat, RoomState, TeamMsg } from '../net/protocol.ts';
import { cleanWorld } from '../net/trust.ts';
import { makeKey, type GuestPeer, type HostRoom, type NetLink } from '../platform/peer.ts';
import { BOT_DIFFICULTIES, type BotSetup } from '../sim/bot.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { BUILD, cleanName, QUIET, type OnlineDeps } from './OnlineGame.ts';
import { TeamSession } from './TeamSession.ts';

export interface TeamUi {
  /** Show / update the room with its four seats. */
  showRoom(game: TeamGame): void;
  /** Show / update character select. `fresh` = open it anew. */
  showPick(game: TeamGame, fresh: boolean): void;
  startSession(session: TeamSession): void;
  /** Something to say on the screen after a match. */
  afterMatch(text: string): void;
  chat(from: string, text: string): void;
  /** It's over for us (the host left, connection lost...). */
  message(title: string, text: string): void;
}

export type TeamDeps = Omit<OnlineDeps, 'ui'> & { ui: TeamUi };

/** Host only: someone who joined. */
interface Guest {
  key: string; // lets them back in after a drop
  seat: number;
  link: NetLink | null;
  heard: number; // when we last heard from them
  lostAt: number; // when the connection dropped (0 = it's fine)
  pingMs: number;
  known: boolean; // they've said who they are
  no: number; // which connection of the rollback is theirs
}

/** The bot that plays on for someone who left. */
const STAND_IN: BotSetup = { skill: 'normal', plays: 'random' };

const now = () => performance.now() / 1000;
const others = (seat: number) => [0, 1, 2, 3].filter((i) => i !== seat);

export class TeamGame {
  readonly hosting: boolean;
  readonly code: string;
  /** What everyone sees. The host's is the real one. */
  room: RoomState = { phase: 'room', seats: [null, null, null, null], rules: {}, n: 0, tweaked: false };
  mySeat = 0;
  session: TeamSession | null = null;
  private closed = false;
  private guests: Guest[] = []; // host only
  private host: Guest | null = null; // guest only: our connection to the host
  private subs = new Set<number>(); // seats where a bot is only filling in for someone who left
  private matchNo = 0;
  private syncedAt = 0;
  private rejoining = false;
  private timer: number;

  constructor(private deps: TeamDeps, private at: { room: HostRoom | null } | { peer: GuestPeer; code: string }) {
    this.hosting = 'room' in at;
    this.code = 'room' in at ? at.room!.code : at.code;
    if ('room' in at) {
      this.room.seats[0] = this.seatFor(deps.me);
      at.room!.onGuest = (link, key) => this.welcome(link, key);
    }
    this.timer = window.setInterval(() => this.watch(), 500);
  }

  // --------------------------------------------------- what the App asks for ----

  /** 'waiting' = the host is still alone. */
  get phase(): 'waiting' | RoomState['phase'] | 'closed' {
    return this.closed ? 'closed' : this.hosting && !this.guests.length && this.room.phase === 'room' ? 'waiting' : this.room.phase;
  }
  get rules(): Rules {
    return this.room.rules;
  }
  get tweaked(): boolean {
    return this.room.tweaked;
  }
  get full(): boolean {
    return this.room.seats.every((s) => s);
  }
  /** What everyone is wearing, by seat. */
  get looks(): Look[] {
    return this.room.seats.map((s) => s?.look ?? {});
  }

  /** Sit somewhere else. */
  sit(seat: number): void {
    if (this.hosting) this.move(this.mySeat, seat);
    else this.tell({ t: 'seat', seat });
  }

  pick(classId: string, ready: boolean): void {
    if (this.room.phase !== 'pick') return;
    if (!this.hosting) this.tell({ t: 'pick', classId, ready, rules: this.room.n });
    Object.assign(this.room.seats[this.mySeat]!, { classId, ready });
    if (this.hosting) this.changed();
    else this.refresh();
  }

  chat(text: string): void {
    if (this.hosting) this.toAll({ t: 'chat', from: this.name(this.mySeat), text });
    else this.tell({ t: 'chat', text });
  }

  rematch(): void {
    if (this.closed) return this.deps.ui.afterMatch('This room is closed.');
    if (this.room.phase !== 'match') return;
    this.room.seats[this.mySeat]!.again = true;
    if (this.hosting) this.changed();
    else {
      this.tell({ t: 'rematch' });
      this.refresh();
    }
  }

  /** Nobody has come yet and the room is needed for something else (a 1v1): hand it over. */
  giveRoom(): HostRoom | null {
    if (!('room' in this.at)) return null;
    const { room } = this.at;
    this.at.room = null;
    this.close();
    return room;
  }

  /** Leave on purpose. */
  leave(): void {
    if (this.closed) return;
    if (this.hosting) this.toAll({ t: 'leave' });
    else this.tell({ t: 'leave' });
    this.close();
  }

  // --------------------------------------------------------- host: the room ----

  setRules(rules: Rules): void {
    this.room.rules = rules;
    this.room.n++;
    for (const s of this.room.seats) if (s && !s.bot) s.ready = false; // (everyone has to agree to the new ones)
    this.changed();
  }

  /** A bot on a free seat, or other settings for the one that's there. */
  setBot(seat: number, bot: BotSetup): void {
    const s = this.room.seats[seat];
    if ((s && !s.bot) || this.room.phase !== 'room') return;
    this.room.seats[seat] = { ...(s ?? this.seatFor({ name: 'Bot', dp: null })), bot, ready: true };
    this.changed();
  }

  /** Take out a bot, or send someone away. */
  remove(seat: number): void {
    if (seat === this.mySeat || this.room.phase !== 'room') return;
    const g = this.guests.find((x) => x.seat === seat);
    if (g) this.dismiss(g.link, 'The host needed your seat.');
    this.guests = this.guests.filter((x) => x !== g);
    this.room.seats[seat] = null;
    this.changed();
  }

  /** Other teams: everyone but the host moves one seat on, so three clicks give every combination. */
  mix(): void {
    if (this.room.phase !== 'room') return;
    const [a, b, c] = others(this.mySeat);
    const next = new Map([[a, b], [b, c], [c, a]]);
    const s = this.room.seats;
    [s[b], s[c], s[a]] = [s[a], s[b], s[c]];
    for (const g of this.guests) g.seat = next.get(g.seat)!;
    this.changed();
  }

  /** All four seats are taken: on to choosing fighters. */
  toPick(): void {
    if (!this.full) return;
    const free = CLASS_ORDER.filter((id) => !this.room.seats.some((s) => s!.bot?.plays === id)).sort(() => Math.random() - 0.5);
    for (const s of this.room.seats) Object.assign(s!, { ready: !!s!.bot, again: false }, s!.bot ? { classId: s!.bot.plays === 'random' ? free.pop() : s!.bot.plays } : {});
    this.room.phase = 'pick';
    this.session = null;
    this.changed(true);
  }

  /** Back to the seats. */
  toRoom(): void {
    for (const s of this.room.seats) if (s) Object.assign(s, { ready: !!s.bot, again: false });
    this.room.phase = 'room';
    this.session = null;
    this.changed();
  }

  private move(from: number, to: number): void {
    const s = this.room.seats;
    if (this.room.phase !== 'room' || !(to in s) || s[to]) return;
    [s[to], s[from]] = [s[from], null];
    const g = this.guests.find((x) => x.seat === from);
    if (g) g.seat = to;
    else this.mySeat = to;
    this.changed();
  }

  private seatFor(card: PlayerCard): RoomSeat {
    // Two with the same name: number them, so the chat and the name tags make sense.
    const base = cleanName(card.name, 'Guest');
    let name = base;
    for (let i = 2; this.room.seats.some((s) => s?.name === name); i++) name = `${base.slice(0, 12)} ${i}`;
    return { name, dp: card.dp, look: card.look, classId: CLASS_ORDER[0], ready: false, again: false, bot: null, away: false };
  }

  /** Someone opened a connection to our room (`key` = they were here before). */
  private welcome(link: NetLink, key: string): void {
    const back = key ? this.guests.find((g) => g.key === key) : undefined;
    if (back) return this.attach(back, link);
    let seat = this.room.seats.indexOf(null);
    if (seat < 0) seat = this.room.seats.findIndex((s) => s?.bot); // (people go before bots)
    if (this.closed || this.room.phase !== 'room') return this.dismiss(link, 'They have already started without you.');
    if (seat < 0) return this.dismiss(link, 'That room is full.');
    const g: Guest = { key: makeKey(), seat, link: null, heard: now(), lostAt: 0, pingMs: 0, known: false, no: 0 };
    this.room.seats[seat] = this.seatFor({ name: 'Guest', dp: null });
    this.guests.push(g);
    this.attach(g, link);
  }

  private dismiss(link: NetLink | null, why: string): void {
    link?.send({ t: 'no', why });
    setTimeout(() => link?.close(), 500); // (after it got there)
  }

  /** The room changed: tell everyone, show it, and see if something should happen now. */
  private changed(fresh = false): void {
    this.room.tweaked = JSON.stringify(this.deps.tuning) !== JSON.stringify(TUNING);
    for (const g of this.guests) if (g.link) this.tellRoom(g);
    this.refresh(fresh);
    const { phase, seats } = this.room;
    if (phase === 'pick' && !this.full) this.toRoom(); // someone left
    else if (phase === 'pick' && seats.every((s) => s!.ready && !s!.away)) this.start();
    else if (phase === 'match' && seats.every((s, i) => !s || s.bot || s.again || this.subs.has(i))) {
      // Everyone wants to go again. Seats of people who left are free.
      for (const i of this.subs) seats[i] = null;
      this.subs.clear();
      if (this.full) this.toPick();
      else this.toRoom();
    }
  }

  private tellRoom(g: Guest): void {
    this.send(g, { t: 'room', room: this.room, you: g.seat });
  }

  private start(): void {
    const t = structuredClone(this.deps.tuning);
    applyRules(t, this.room.rules);
    this.matchNo++;
    this.room.phase = 'match';
    this.subs.clear();
    const seats = this.room.seats as RoomSeat[];
    const setup = { matchNo: this.matchNo, classes: seats.map((s) => s.classId), names: seats.map((s) => s.name), tuning: t as unknown };
    this.guests.forEach((g, i) => {
      g.no = i;
      this.tellRoom(g);
      this.send(g, { t: 'start', m: setup.matchNo, seat: g.seat, classes: setup.classes, names: setup.names, tuning: t });
    });
    this.play({ ...setup, seat: this.mySeat, links: this.guests.map((g) => ({ from: [g.seat], to: others(g.seat) })) });
    seats.forEach((s, i) => s.bot && this.session!.addBot(i, s.bot.skill));
  }

  /** A guest is gone for good. */
  private drop(g: Guest): void {
    const { seats, phase } = this.room;
    g.link?.close();
    g.link = null;
    this.guests = this.guests.filter((x) => x !== g);
    const name = this.name(g.seat);
    if (phase === 'match' && this.session) {
      // A bot plays on for them.
      this.session.takeOver(g.no, g.seat, STAND_IN.skill);
      this.subs.add(g.seat);
      Object.assign(seats[g.seat]!, { bot: STAND_IN, away: false });
      this.say(this.session.matchOver ? `${name} left.` : `${name} left. A bot plays on for them.`);
    } else {
      seats[g.seat] = null;
      if (g.known) this.say(`${name} left.`);
    }
    this.changed();
  }

  /** A line in everyone's chat. */
  private say(text: string): void {
    this.toAll({ t: 'chat', from: '', text });
    this.deps.ui.chat('', text);
  }

  // ---------------------------------------------------------- connections ----

  /** Guest: we're connected to a 2v2 room. */
  enter(link: NetLink): void {
    this.host = { key: '', seat: 0, link: null, heard: now(), lostAt: 0, pingMs: 0, known: true, no: 0 };
    this.attach(this.host, link);
  }

  /** Start using this connection (the first one, or a new one after a drop). */
  private attach(g: Guest, real: NetLink): void {
    if (this.closed) return real.close();
    const old = g.link;
    const link = new DebugLink(real);
    g.link = link;
    old?.close();
    g.heard = now();
    g.lostAt = 0;
    link.onMessage = (m) => link === g.link && !this.closed && this.onMessage(g, m as TeamMsg);
    link.onClose = () => link === g.link && this.lost(g);
    this.send(g, { t: 'hello', v: BUILD, card: this.deps.me, team: true, key: this.hosting ? g.key : undefined });
    if (this.hosting) {
      this.room.seats[g.seat]!.away = false;
      this.changed();
    } else if (this.session) this.session.lostAt = null;
  }

  private send(g: Guest | null, m: TeamMsg, fast = false): void {
    if (fast) g?.link?.sendFast(m);
    else g?.link?.send(m);
  }
  private tell(m: TeamMsg): void {
    this.send(this.host, m);
  }
  private toAll(m: TeamMsg, but?: Guest): void {
    for (const g of this.guests) if (g !== but) this.send(g, m);
  }

  /** Twice a second: ping, and notice when things go quiet. */
  private watch(): void {
    const wait = this.deps.tuning.net.reconnectWait;
    for (const g of this.host ? [this.host] : [...this.guests]) {
      if (g.link) {
        this.send(g, { t: 'ping', at: performance.now() }, true);
        if (now() - g.heard > QUIET) this.lost(g);
      } else if (g.lostAt && now() - g.lostAt > wait) {
        if (this.hosting) this.drop(g);
        else this.over('Connection lost', 'The connection to the host was lost.');
      }
    }
    NET_STATS.pingMs = Math.max(0, ...(this.host ? [this.host] : this.guests).map((g) => g.pingMs));
    // If someone's game is different from the host's, the host's is copied over.
    const rb = this.session?.rollback;
    if (!this.hosting || !rb?.desynced || now() - this.syncedAt < 2) return;
    this.syncedAt = now();
    for (const g of this.guests)
      if (rb.isDesynced(g.no)) {
        this.send(g, { t: 'sync', m: this.matchNo, world: rb.exportState() });
        rb.clearDesync(g.no);
      }
  }

  /** A connection dropped: wait for them (host), or try to get back in (guest). */
  private lost(g: Guest): void {
    g.link?.close();
    g.link = null;
    if (this.closed) return;
    g.lostAt ||= Math.max(now() - QUIET, g.heard);
    if (this.hosting && !g.known) this.drop(g); // (a connection that never really worked: don't keep a seat for it)
    else if (this.hosting) {
      this.room.seats[g.seat]!.away = true;
      this.changed();
    } else {
      if (this.session && !this.session.matchOver) this.session.lostAt = g.lostAt;
      void this.rejoin(g);
    }
  }

  private async rejoin(g: Guest): Promise<void> {
    if (this.rejoining || !('peer' in this.at)) return;
    this.rejoining = true;
    while (g.lostAt && !this.closed) {
      try {
        this.attach(g, await this.at.peer.join(this.code, 4000, g.key));
      } catch {
        this.at.peer.viaServer = true; // (directly doesn't work any more)
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    this.rejoining = false;
  }

  /** Guest: there's no room any more. */
  private over(title: string, text: string): void {
    const done = this.session?.matchOver;
    this.close();
    if (done) this.deps.ui.afterMatch(text);
    else this.deps.ui.message(title, text);
  }

  private close(): void {
    this.closed = true;
    clearInterval(this.timer);
    // (a moment later, so a last message still gets out)
    setTimeout(() => {
      for (const g of [...this.guests, this.host]) g?.link?.close();
      if ('room' in this.at) this.at.room?.close();
      else this.at.peer.close();
    }, 150);
  }

  // ------------------------------------------------------------- messages ----

  private onMessage(g: Guest, m: TeamMsg): void {
    if (!m || typeof m !== 'object') return;
    g.heard = now();
    if (m.t === 'i') return this.session?.rollback.receive(m, g.no);
    if (m.t === 'ping') return this.send(g, { t: 'pong', at: Number(m.at) }, true);
    if (m.t === 'pong') {
      const ms = performance.now() - m.at;
      if (ms >= 0 && ms < 60_000) g.pingMs = g.pingMs ? g.pingMs + (ms - g.pingMs) * 0.3 : ms;
      return;
    }
    if (this.hosting) this.fromGuest(g, m);
    else this.fromHost(g, m);
  }

  private fromGuest(g: Guest, m: TeamMsg): void {
    if (!this.guests.includes(g)) return;
    const seat = this.room.seats[g.seat]!;
    switch (m.t) {
      case 'hello': {
        g.known = true;
        if (m.v !== BUILD) return; // (they see the same, and leave by themselves)
        if (this.room.phase === 'match') return;
        const card = { name: String(m.card?.name ?? ''), dp: typeof m.card?.dp === 'number' ? m.card.dp : null, look: cleanLook(m.card?.look) };
        this.room.seats[g.seat] = null; // (its old name is free again)
        const { name, dp, look } = this.seatFor(card);
        this.room.seats[g.seat] = Object.assign(seat, { name, dp, look });
        return this.changed();
      }
      case 'seat':
        return this.move(g.seat, Number(m.seat));
      case 'pick':
        if (this.room.phase !== 'pick' || !getClass(m.classId)) return;
        seat.classId = m.classId;
        seat.ready = m.ready === true && m.rules === this.room.n; // (ready for the old rules doesn't count)
        return this.changed();
      case 'rematch':
        if (this.room.phase !== 'match') return;
        seat.again = true;
        return this.changed();
      case 'chat': {
        if (typeof m.text !== 'string') return;
        const text = m.text.slice(0, 120);
        this.toAll({ t: 'chat', from: seat.name, text }, g);
        return this.deps.ui.chat(seat.name, text);
      }
      case 'leave':
        return this.drop(g);
    }
  }

  private fromHost(g: Guest, m: TeamMsg): void {
    switch (m.t) {
      case 'hello':
        if (m.v !== BUILD) return this.over('Different versions', 'One of you has an older version of the game open. Refresh the page on both sides and try again.');
        if (typeof m.key === 'string') g.key = m.key.slice(0, 60);
        return;
      case 'room': {
        const was = this.room.phase;
        const room = cleanRoom(m.room);
        if (!room || !others(-1).includes(m.you) || !room.seats[m.you]) return;
        this.room = room;
        this.mySeat = m.you;
        if (room.phase !== 'match') this.session = null;
        return this.refresh(room.phase !== was);
      }
      case 'start':
        if (!Number.isFinite(m.m) || !others(-1).includes(m.seat)) return;
        if (![m.classes, m.names].every((l) => Array.isArray(l) && l.length === 4) || !m.classes.every((c) => getClass(c))) return;
        this.matchNo = m.m;
        return this.play({ matchNo: m.m, seat: m.seat, classes: m.classes, names: m.names.map((n) => cleanName(n)), tuning: m.tuning, links: [{ from: others(m.seat), to: [m.seat] }] });
      case 'sync': {
        const world = m.m === this.matchNo && this.session ? cleanWorld(m.world, this.session.rollback.certain) : null;
        if (world) this.session!.rollback.importState(world);
        return;
      }
      case 'chat':
        if (typeof m.text === 'string') this.deps.ui.chat(m.from ? cleanName(m.from) : '', m.text.slice(0, 120));
        return;
      case 'no':
        return this.over('Out of the room', String(m.why).slice(0, 100));
      case 'leave':
        return this.over('The host left', 'They closed the room.');
    }
  }

  // --------------------------------------------------------------- showing ----

  private play(setup: { matchNo: number; seat: number; classes: string[]; names: string[]; tuning: unknown; links: { from: number[]; to: number[] }[] }): void {
    const d = this.deps;
    this.session = new TeamSession(d.keybinds, d.input, d.renderer, { ...setup, pingMs: NET_STATS.pingMs }, (p, link) => this.send(this.host ?? this.guests.find((g) => g.no === link) ?? null, p, true));
    d.ui.startSession(this.session);
  }

  name(seat: number): string {
    return this.room.seats[seat]?.name ?? 'Someone';
  }

  private refresh(fresh = false): void {
    const { phase, seats } = this.room;
    if (phase === 'room') return this.deps.ui.showRoom(this);
    if (phase === 'pick') return this.deps.ui.showPick(this, fresh);
    if (!this.session) return;
    this.session.waitFor(seats.flatMap((s) => (s?.away ? [s.name] : [])));
    // After the match: who wants to go again?
    const people = seats.filter((s) => s && !s.bot) as RoomSeat[];
    const yes = people.filter((s) => s.again);
    if (yes.length) this.deps.ui.afterMatch(`Rematch: ${yes.length} of ${people.length} (${yes.map((s) => s.name).join(', ')})`);
  }
}

/** Never trust what comes over the line, not even from the host. */
function cleanRoom(r: RoomState): RoomState | null {
  if (!r || !['room', 'pick', 'match'].includes(r.phase) || !Array.isArray(r.seats) || r.seats.length !== 4) return null;
  const seat = (s: RoomSeat | null): RoomSeat | null =>
    s && {
      name: cleanName(s.name),
      dp: typeof s.dp === 'number' ? s.dp : null,
      look: cleanLook(s.look),
      classId: getClass(s.classId) ? s.classId : CLASS_ORDER[0],
      ready: s.ready === true,
      again: s.again === true,
      bot: s.bot ? { skill: BOT_DIFFICULTIES.find((d) => d.id === s.bot!.skill)?.id ?? 'normal', plays: getClass(s.bot.plays) ? s.bot.plays : 'random' } : null,
      away: s.away === true,
    };
  return { phase: r.phase, seats: r.seats.map(seat), rules: cleanRules(r.rules), n: Number(r.n), tweaked: r.tweaked === true };
}
