/**
 * The Hub: one small program at Cloudflare that every player talks to. It keeps the accounts, finds
 * opponents and hands out Duel Points. The matches themselves run between the two players' computers.
 *
 * It sleeps whenever nobody says anything (even with players connected), so nothing important lives in
 * plain variables: accounts and matches are in the database, and who is queueing is written on the
 * WebSocket itself (its "attachment").
 */
import { DurableObject } from 'cloudflare:workers';
import { lossCost, SAME_OPPONENT_LIMIT, winGain } from '../src/config/ranks.ts';
import { isRude, NAME_RULE } from '../src/config/names.ts';
import { cleanLook, COINS, itemOf, SLOTS, type Look } from '../src/config/cosmetics.ts';
import { CLASS_IDS } from '../src/config/classIds.ts';
import type { AdminView, FriendList, FriendState, FromServer, MatchReport, Role, ToServer } from '../src/net/serverProtocol.ts';
import type { Env } from './worker.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const TOKEN_LIFE = 90 * DAY;
const MAX_SAVE = 8000; // characters of saved progress per player
const CLAIM_WAIT = 25_000; // someone says they won and the other says nothing: how long until we believe it
const OWNER = 'gardnn'; // this account (in small letters) is always admin, and the only one who can make others admin
const MAX_FRIENDS = 100;
const MATCH_LIMIT = 20 * MINUTE; // nobody reported anything after this: forget the match

interface Player {
  id: number;
  name: string;
  lower: string;
  salt: string;
  hash: string;
  dp: number;
  wins: number;
  losses: number;
  save: string;
  admin: number;
  banned: number;
  coins: number;
  owned: string; // JSON list of shop items
  look: string; // JSON: what they're wearing
  paid: string; // JSON list of gauntlet wins that already gave coins
}
interface Match {
  id: string;
  a: number; // player on side 0
  b: number; // player on side 1
  started: number; // 0 = still picking fighters
  settled: number;
  deadline: number;
  ra: string | null; // side 0's report
  rb: string | null;
}
/** Written on each WebSocket. */
interface Seat {
  player: number; // 0 = hasn't logged in yet
  v: string;
  lat: number | null;
  lon: number | null;
  since: number; // queueing since (0 = not queueing)
  busy?: boolean; // in a match
  invited?: number[]; // friends they invited into their room
}

export class Hub extends DurableObject<Env> {
  private sql: SqlStorage;
  private seats = new Map<number, WebSocket>(); // player -> socket (only a shortcut: rebuilt after sleeping)
  private rate = new WeakMap<WebSocket, { at: number; n: number }>();

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS players (id INTEGER PRIMARY KEY, name TEXT NOT NULL, lower TEXT NOT NULL UNIQUE, salt TEXT NOT NULL, hash TEXT NOT NULL,
        dp INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, losses INTEGER NOT NULL DEFAULT 0, save TEXT NOT NULL DEFAULT '{}', created INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS by_dp ON players (dp);
      CREATE TABLE IF NOT EXISTS tokens (hash TEXT PRIMARY KEY, player INTEGER NOT NULL, expires INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS matches (id TEXT PRIMARY KEY, a INTEGER NOT NULL, b INTEGER NOT NULL, made INTEGER NOT NULL, started INTEGER NOT NULL DEFAULT 0,
        settled INTEGER NOT NULL DEFAULT 0, deadline INTEGER NOT NULL, ra TEXT, rb TEXT, outcome TEXT, blame INTEGER NOT NULL DEFAULT 0, points INTEGER NOT NULL DEFAULT 0);
      CREATE INDEX IF NOT EXISTS open_matches ON matches (settled, deadline);
      CREATE INDEX IF NOT EXISTS by_a ON matches (a, made);
      CREATE INDEX IF NOT EXISTS by_b ON matches (b, made);
      CREATE TABLE IF NOT EXISTS tries (who TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS friends (a INTEGER NOT NULL, b INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b)); -- a asked b; ok = b said yes
      CREATE INDEX IF NOT EXISTS friends_b ON friends (b);`);
    // Columns that came later: add them to databases from before.
    const have = new Set(this.sql.exec<{ name: string }>('PRAGMA table_info(players)').toArray().map((c) => c.name));
    for (const [name, type] of [['admin', 'INTEGER NOT NULL DEFAULT 0'], ['banned', 'INTEGER NOT NULL DEFAULT 0'], ['coins', 'INTEGER NOT NULL DEFAULT 0'], ['owned', "TEXT NOT NULL DEFAULT '[]'"], ['look', "TEXT NOT NULL DEFAULT '{}'"], ['paid', "TEXT NOT NULL DEFAULT '[]'"]])
      if (!have.has(name)) this.sql.exec(`ALTER TABLE players ADD COLUMN ${name} ${type}`);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking up
  }

  // ----------------------------------------------------- accounts (HTTP) ----

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/api/play') return this.openSocket(request);
    try {
      switch (`${request.method} ${path}`) {
        case 'POST /api/signup': return await this.signup(request);
        case 'POST /api/login': return await this.login(request);
        case 'POST /api/logout': return await this.logout(request);
        case 'GET /api/me': return await this.me(request);
        case 'PUT /api/save': return await this.saveProgress(request);
        case 'GET /api/leaderboard': return this.leaderboard();
        case 'GET /api/friends': return Response.json(this.friendList(await this.byToken(bearer(request))));
        case 'POST /api/friends': return await this.changeFriend(request);
        case 'POST /api/shop': return await this.shop(request);
        case 'GET /api/admin': return await this.adminView(request);
        case 'POST /api/admin': return await this.adminAction(request);
      }
      return fail(404, 'No such thing');
    } catch (err) {
      if (err instanceof Refusal) return fail(err.status, err.message);
      console.error(err);
      return fail(500, 'Something went wrong on the server');
    }
  }

  private async signup(request: Request): Promise<Response> {
    const { name, key } = await credentials(request);
    if (!NAME_RULE.test(name) || isRude(name.replace(/[_-]/g, ' '))) return fail(400, 'Pick another name');
    this.limit('signup ' + request.headers.get('x-ip'), 5, 60 * MINUTE, 'Too many new accounts from here. Try again later.');
    if (this.byName(name)) return fail(409, 'That name is taken');
    const salt = random(16);
    const hash = await sha256(salt + key);
    if (this.byName(name)) return fail(409, 'That name is taken'); // (someone was faster just now)
    this.sql.exec('INSERT INTO players (name, lower, salt, hash, created) VALUES (?, ?, ?, ?, ?)', name, name.toLowerCase(), salt, hash, Date.now());
    this.note('signup ' + request.headers.get('x-ip'));
    return this.welcome(this.byName(name)!);
  }

  private async login(request: Request): Promise<Response> {
    const { name, key } = await credentials(request);
    const who = [`login ${request.headers.get('x-ip')}`, `login name ${name.toLowerCase()}`];
    this.limit(who[0], 15, 10 * MINUTE, 'Too many tries. Wait a few minutes.');
    this.limit(who[1], 30, 10 * MINUTE, 'Too many tries. Wait a few minutes.');
    const p = this.byName(name);
    const hash = await sha256((p?.salt ?? 'nobody') + key);
    if (!p || hash !== p.hash) {
      who.forEach((w) => this.note(w));
      return fail(401, 'Wrong name or password');
    }
    if (p.banned) return fail(403, 'This account has been banned');
    return this.welcome(p);
  }

  private async welcome(p: Player): Promise<Response> {
    const token = random(32);
    this.sql.exec('DELETE FROM tokens WHERE expires < ?', Date.now());
    this.sql.exec('INSERT INTO tokens VALUES (?, ?, ?)', await sha256(token), p.id, Date.now() + TOKEN_LIFE);
    return Response.json({ token, me: this.profile(p) });
  }

  private async logout(request: Request): Promise<Response> {
    this.sql.exec('DELETE FROM tokens WHERE hash = ?', await sha256(bearer(request)));
    return Response.json({});
  }

  private async me(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    this.payGauntlet(p, p.save); // (wins from before there were coins)
    return Response.json({ me: this.profile(this.byId(p.id)!) });
  }

  private async saveProgress(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    const text = await readText(request, MAX_SAVE);
    const save: unknown = parse(text);
    if (!save || typeof save !== 'object' || Array.isArray(save)) return fail(400, 'Not a save');
    this.sql.exec('UPDATE players SET save = ? WHERE id = ?', JSON.stringify(save), p.id);
    const coins = this.payGauntlet(p, text);
    return Response.json({ coins });
  }

  private leaderboard(): Response {
    const top = this.sql.exec('SELECT name, dp, wins, losses FROM players WHERE wins + losses > 0 AND banned = 0 ORDER BY dp DESC, wins DESC LIMIT 50').toArray();
    return Response.json({ top }, { headers: { 'Cache-Control': 'public, max-age=20' } });
  }

  private profile(p: Player) {
    const place = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE dp > ? AND wins + losses > 0', p.dp).one().n + 1;
    return { name: p.name, dp: p.dp, wins: p.wins, losses: p.losses, place, save: parse(p.save) ?? {}, role: roleOf(p), coins: p.coins, owned: parse(p.owned) ?? [], look: this.lookOf(p) };
  }

  // -------------------------------------------------------- coins and shop ----

  /** Coins for gauntlet wins that haven't paid yet. (The game says what was won; each fight only ever pays once.) Returns their coins. */
  private payGauntlet(who: Player, save: string): number {
    const p = this.byId(who.id)!; // (fresh, so two saves at once can't both be paid)
    const wins = (parse(save) as { wins?: Record<string, unknown> } | null)?.wins ?? {};
    const paid = new Set((parse(p.paid) as string[] | null) ?? []);
    let coins = 0;
    for (const id of CLASS_IDS)
      for (const [difficulty, worth] of Object.entries(COINS.gauntlet)) {
        const fight = `${id}.${difficulty}`;
        if (!wins[fight] || paid.has(fight)) continue;
        paid.add(fight);
        coins += worth;
      }
    if (coins) this.sql.exec('UPDATE players SET coins = coins + ?, paid = ? WHERE id = ?', coins, JSON.stringify([...paid]), p.id);
    return p.coins + coins;
  }

  /** What they're wearing (only things they own). */
  private lookOf(p: Player): Look {
    const owned = (parse(p.owned) as string[] | null) ?? [];
    const look = cleanLook(parse(p.look));
    for (const s of SLOTS) if (look[s.id] && !owned.includes(look[s.id]!)) delete look[s.id];
    return look;
  }

  /** { buy: item } or { wear: item } or { off: slot } */
  private async shop(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    const b = parse(await readText(request, 300)) as { buy?: string; wear?: string; off?: string } | null;
    const p2 = this.byId(p.id)!; // (fresh: something may have changed while we waited for the text)
    const owned = (parse(p2.owned) as string[] | null) ?? [];
    const look = this.lookOf(p2);
    const item = itemOf(b?.buy ?? b?.wear);
    if (b?.buy) {
      if (!item) return fail(404, 'No such item');
      if (owned.includes(item.id)) return fail(409, 'You already have that');
      if (p2.coins < item.price) return fail(402, `You need ${item.price - p2.coins} more coins`);
      owned.push(item.id);
      this.sql.exec('UPDATE players SET coins = coins - ?, owned = ? WHERE id = ?', item.price, JSON.stringify(owned), p.id);
    }
    if (item && owned.includes(item.id)) look[item.slot] = item.id;
    const off = SLOTS.find((s) => s.id === b?.off);
    if (off) delete look[off.id];
    this.sql.exec('UPDATE players SET look = ? WHERE id = ?', JSON.stringify(look), p.id);
    return Response.json({ me: this.profile(this.byId(p.id)!) });
  }

  // ------------------------------------------------------------- friends ----

  private friendIds(id: number): number[] {
    return this.sql.exec<{ f: number }>('SELECT CASE WHEN a = ? THEN b ELSE a END AS f FROM friends WHERE ok = 1 AND (a = ? OR b = ?)', id, id, id).toArray().map((r) => r.f);
  }

  /** Everyone who's connected right now, and whether they're in a match. */
  private present(except?: WebSocket): Map<number, FriendState> {
    const here = new Map<number, FriendState>();
    for (const ws of this.ctx.getWebSockets()) {
      const seat = ws !== except && ws.readyState === WebSocket.OPEN ? getSeat(ws) : null;
      if (seat?.player) here.set(seat.player, seat.busy ? 'busy' : 'online');
    }
    return here;
  }

  private friendList(p: Player): FriendList {
    const here = this.present();
    const names = (sql: string) => this.sql.exec<{ name: string }>(sql, p.id).toArray().map((r) => r.name);
    const order = { online: 0, busy: 1, offline: 2 };
    return {
      friends: this.friendIds(p.id).map((id) => this.byId(id)!).filter(Boolean).map((f) => ({ name: f.name, dp: f.dp, state: here.get(f.id) ?? 'offline' as FriendState }))
        .sort((x, y) => order[x.state] - order[y.state] || x.name.localeCompare(y.name)),
      asks: names('SELECT name FROM friends JOIN players ON players.id = a WHERE b = ? AND ok = 0'),
      sent: names('SELECT name FROM friends JOIN players ON players.id = b WHERE a = ? AND ok = 0'),
    };
  }

  /** { add: name } asks someone (or says yes to them), { remove: name } says no, takes it back, or ends it. */
  private async changeFriend(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    const b = parse(await readText(request, 200)) as { add?: string; remove?: string } | null;
    const other = this.byName(String(b?.add ?? b?.remove ?? '').trim());
    if (!other) return fail(404, 'Nobody has that name');
    if (other.id === p.id) return fail(400, "That's you");
    if (b?.add) {
      const asked = this.sql.exec('SELECT 1 FROM friends WHERE a = ? AND b = ?', other.id, p.id).toArray().length > 0;
      if (asked) this.sql.exec('UPDATE friends SET ok = 1 WHERE a = ? AND b = ?', other.id, p.id);
      else {
        this.limit(`friend ${p.id}`, 30, 60 * MINUTE, 'Too many friend requests. Try again later.');
        const n = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM friends WHERE a = ? OR b = ?', p.id, p.id).one().n;
        if (n >= MAX_FRIENDS) return fail(400, 'Your list is full');
        this.note(`friend ${p.id}`);
        this.sql.exec('INSERT OR IGNORE INTO friends (a, b) VALUES (?, ?)', p.id, other.id);
      }
    } else this.sql.exec('DELETE FROM friends WHERE (a = ? AND b = ?) OR (a = ? AND b = ?)', p.id, other.id, other.id, p.id);
    this.tell(other.id, { t: 'friends' });
    return Response.json(this.friendList(p));
  }

  /** Let someone's friends know that they came or went. */
  private tellFriends(id: number, except?: WebSocket): void {
    const here = this.present(except);
    for (const f of this.friendIds(id)) if (here.has(f)) this.tell(f, { t: 'friends' });
  }

  private invite(p: Player, ws: WebSocket, seat: Seat, to: string, code: string): void {
    const other = this.byName(to);
    if (!other || !/^[A-Z0-9]{4,12}$/.test(code) || !this.friendIds(p.id).includes(other.id)) return;
    setSeat(ws, { ...seat, invited: [...new Set([...(seat.invited ?? []), other.id])].slice(-20) });
    this.tell(other.id, { t: 'invite', from: { name: p.name, dp: p.dp }, code });
  }

  private uninvite(ws: WebSocket, seat: Seat): void {
    if (!seat.invited?.length) return;
    const name = this.byId(seat.player)?.name ?? '';
    for (const id of seat.invited) this.tell(id, { t: 'uninvite', name });
    if (ws.readyState === WebSocket.OPEN) setSeat(ws, { ...seat, invited: [] });
  }

  // -------------------------------------------------------------- admins ----

  private async adminOnly(request: Request): Promise<Player> {
    const p = await this.byToken(bearer(request));
    if (!roleOf(p)) throw new Refusal(403, 'Admins only');
    return p;
  }

  private async adminView(request: Request): Promise<Response> {
    await this.adminOnly(request);
    const find = (new URL(request.url).searchParams.get('find') ?? '').toLowerCase().replace(/[^a-z0-9_-]/g, '').replace(/_/g, '\\_');
    const here = this.present();
    const rows = this.sql.exec("SELECT * FROM players WHERE lower LIKE ? ESCAPE '\\' ORDER BY admin DESC, id DESC LIMIT 60", `%${find}%`).toArray() as unknown as Player[];
    return Response.json({
      players: rows.map((r) => ({ name: r.name, dp: r.dp, coins: r.coins, wins: r.wins, losses: r.losses, role: roleOf(r), banned: !!r.banned, online: here.has(r.id) })),
      total: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players').one().n,
      online: here.size,
      matches: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE made > ? AND started = 1', Date.now() - DAY).one().n,
    } satisfies AdminView);
  }

  /** { do: 'admin' | 'unadmin' | 'coins' | 'ban' | 'unban', name, n } or { do: 'notice', text } */
  private async adminAction(request: Request): Promise<Response> {
    const me = await this.adminOnly(request);
    const b = (parse(await readText(request, 500)) ?? {}) as { do?: string; name?: string; n?: number; text?: string };
    if (b.do === 'notice') {
      const text = String(b.text ?? '').trim().slice(0, 160);
      if (text) for (const id of this.present().keys()) this.tell(id, { t: 'notice', text });
      return Response.json({});
    }
    const p = this.byName(String(b.name ?? ''));
    if (!p) return fail(404, 'Nobody has that name');
    const owner = roleOf(me) === 'owner';
    if ((b.do === 'admin' || b.do === 'unadmin') && !owner) return fail(403, 'Only the owner can do that');
    if ((b.do === 'ban' || b.do === 'unadmin') && (roleOf(p) === 'owner' || (roleOf(p) && !owner))) return fail(403, "You can't do that to them");
    switch (b.do) {
      case 'admin': case 'unadmin':
        this.sql.exec('UPDATE players SET admin = ? WHERE id = ?', b.do === 'admin' ? 1 : 0, p.id);
        break;
      case 'coins':
        this.sql.exec('UPDATE players SET coins = MAX(0, coins + ?) WHERE id = ?', Math.max(-100_000, Math.min(100_000, Math.trunc(Number(b.n) || 0))), p.id);
        break;
      case 'unban':
        this.sql.exec('UPDATE players SET banned = 0 WHERE id = ?', p.id);
        break;
      case 'ban': {
        this.sql.exec('UPDATE players SET banned = 1, admin = 0 WHERE id = ?', p.id);
        this.sql.exec('DELETE FROM tokens WHERE player = ?', p.id);
        this.tell(p.id, { t: 'denied', why: 'This account has been banned' });
        for (const ws of this.ctx.getWebSockets()) if (getSeat(ws)?.player === p.id) ws.close(1000, 'Banned');
        break;
      }
      default:
        return fail(400, 'No such thing');
    }
    this.tell(p.id, { t: 'profile' });
    return Response.json({});
  }

  private byName(name: string): Player | undefined {
    return this.sql.exec('SELECT * FROM players WHERE lower = ?', name.toLowerCase()).toArray()[0] as unknown as Player | undefined;
  }
  private byId(id: number): Player | undefined {
    return this.sql.exec('SELECT * FROM players WHERE id = ?', id).toArray()[0] as unknown as Player | undefined;
  }
  private async byToken(token: string): Promise<Player> {
    const row = this.sql.exec<{ player: number }>('SELECT player FROM tokens WHERE hash = ? AND expires > ?', await sha256(token), Date.now()).toArray()[0];
    const p = row && this.byId(row.player);
    if (!p) throw new Refusal(401, 'Please log in again');
    return p;
  }

  /** Refuse if `who` did this `max` times lately. */
  private limit(who: string, max: number, period: number, message: string): void {
    this.sql.exec('DELETE FROM tries WHERE at < ?', Date.now() - 60 * MINUTE);
    if (this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM tries WHERE who = ? AND at > ?', who, Date.now() - period).one().n >= max) throw new Refusal(429, message);
  }
  private note(who: string): void {
    this.sql.exec('INSERT INTO tries VALUES (?, ?)', who, Date.now());
  }

  // ------------------------------------------- queue and matches (WebSocket) ----

  private openSocket(request: Request): Response {
    if (request.headers.get('Upgrade') !== 'websocket') return fail(426, 'WebSocket only');
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    const place = (h: string) => (request.headers.get(h) ? Number(request.headers.get(h)) : null);
    setSeat(server, { player: 0, v: '', lat: place('x-lat'), lon: place('x-lon'), since: 0 });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (typeof raw !== 'string' || raw.length > 16_000 || this.tooFast(ws)) return ws.close(1008, 'Too much');
    const m = parse(raw) as ToServer | null;
    const seat = getSeat(ws);
    if (!m || !seat) return;
    if (m.t === 'hello') return this.hello(ws, seat, String(m.token), String(m.v).slice(0, 40));
    if (!seat.player) return;
    switch (m.t) {
      case 'queue':
        if (this.openMatch(seat.player)) return;
        setSeat(ws, { ...seat, since: seat.since || Date.now() });
        this.pair();
        this.tellQueue();
        break;
      case 'cancel':
        setSeat(ws, { ...seat, since: 0 });
        this.tellQueue();
        break;
      case 'started':
        this.sql.exec('UPDATE matches SET started = 1 WHERE id = ? AND settled = 0 AND (a = ? OR b = ?)', String(m.id), seat.player, seat.player);
        break;
      case 'report':
        this.report(seat.player, String(m.id), m.r);
        break;
      case 'quit':
        this.quit(seat.player, String(m.id));
        break;
      case 'busy':
        if (!!seat.busy === (m.on === true)) return;
        setSeat(ws, { ...seat, busy: m.on === true });
        return this.tellFriends(seat.player);
      case 'invite':
        return this.invite(this.byId(seat.player)!, ws, seat, String(m.to), String(m.code));
      case 'uninvite':
        return this.uninvite(ws, seat);
      case 'relay': {
        const match = this.openMatch(seat.player);
        if (match && match.id === m.id && typeof m.d === 'string') this.tell(match.a === seat.player ? match.b : match.a, { t: 'relay', id: match.id, d: m.d });
        return; // (no alarm needed)
      }
    }
    await this.setTimer();
  }

  webSocketClose(ws: WebSocket): void {
    const seat = getSeat(ws);
    if (seat && this.seats.get(seat.player) === ws) this.seats.delete(seat.player);
    if (seat?.since) this.tellQueue(ws);
    if (!seat?.player) return;
    this.uninvite(ws, seat);
    this.tellFriends(seat.player, ws);
  }

  private async hello(ws: WebSocket, seat: Seat, token: string, v: string): Promise<void> {
    let p: Player;
    try {
      p = await this.byToken(token);
    } catch {
      return send(ws, { t: 'denied', why: 'Please log in again' });
    }
    for (const other of this.ctx.getWebSockets()) {
      if (other === ws || getSeat(other)?.player !== p.id) continue;
      this.uninvite(other, getSeat(other)!);
      setSeat(other, { ...getSeat(other)!, player: 0, since: 0 });
      send(other, { t: 'denied', why: 'You opened the game somewhere else' });
      other.close(1000, 'Opened somewhere else');
    }
    setSeat(ws, { ...seat, player: p.id, v });
    this.seats.set(p.id, ws);
    send(ws, { t: 'me', card: { name: p.name, dp: p.dp } });
    this.tellFriends(p.id);
  }

  private tooFast(ws: WebSocket): boolean {
    const r = this.rate.get(ws);
    const now = Date.now();
    if (!r || now - r.at > 1000) this.rate.set(ws, { at: now, n: 1 });
    else if (++r.n > 200) return true;
    return false;
  }

  private tell(player: number, m: FromServer): void {
    let ws = this.seats.get(player);
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      ws = this.ctx.getWebSockets().find((s) => s.readyState === WebSocket.OPEN && getSeat(s)?.player === player);
      if (ws) this.seats.set(player, ws);
    }
    if (ws) send(ws, m);
  }

  private queue(except?: WebSocket): { ws: WebSocket; seat: Seat }[] {
    return this.ctx.getWebSockets().filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN).map((ws) => ({ ws, seat: getSeat(ws)! })).filter((q) => q.seat?.player && q.seat.since);
  }

  private tellQueue(except?: WebSocket): void {
    const all = this.queue(except);
    for (const q of all) send(q.ws, { t: 'queue', searching: all.length });
  }

  /**
   * Put people together, best pairs first. A pair is better the closer they are (ping) and the closer
   * their Duel Points. At first only good pairs are made; the longer someone waits, the less picky
   * it gets, and with hardly anyone around it gives in quickly.
   */
  private pair(): void {
    const all = this.queue().map((q) => ({ ...q, p: this.byId(q.seat.player)! })).filter((q) => q.p);
    const pairs: { a: (typeof all)[0]; b: (typeof all)[0]; ping: number; cost: number }[] = [];
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1)) {
        if (a.seat.v !== b.seat.v) continue; // different versions of the game can't play together
        const waited = ((Date.now() - Math.min(a.seat.since, b.seat.since)) / 1000) * (all.length <= 3 ? 3 : 1);
        const ping = guessPing(a.seat, b.seat);
        const gap = Math.abs(a.p.dp - b.p.dp);
        const again = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE made > ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))', Date.now() - 10 * MINUTE, a.p.id, b.p.id, b.p.id, a.p.id).one().n;
        if (waited < 20 && (ping > 60 + waited * 8 || gap > 150 + waited * 40 || (again > 0 && waited < 10))) continue;
        pairs.push({ a, b, ping, cost: ping + gap / 4 + again * 60 });
      }
    });
    const taken = new Set<WebSocket>();
    for (const { a, b, ping } of pairs.sort((x, y) => x.cost - y.cost)) {
      if (taken.has(a.ws) || taken.has(b.ws)) continue;
      taken.add(a.ws).add(b.ws);
      const [host, guest] = crypto.getRandomValues(new Uint8Array(1))[0] % 2 ? [a, b] : [b, a];
      const id = random(12);
      const code = random(8).toUpperCase();
      this.sql.exec('INSERT INTO matches (id, a, b, made, deadline) VALUES (?, ?, ?, ?, ?)', id, host.p.id, guest.p.id, Date.now(), Date.now() + MATCH_LIMIT);
      for (const [me, them, side] of [[host, guest, 0], [guest, host, 1]] as const) {
        setSeat(me.ws, { ...me.seat, since: 0 });
        send(me.ws, { t: 'match', id, side, code, them: { name: them.p.name, dp: them.p.dp, look: this.lookOf(them.p) }, ping: Math.round(ping) });
      }
    }
    if (taken.size) this.tellQueue();
  }

  // ------------------------------------------------------------- results ----

  private openMatch(player: number): Match | undefined {
    return this.sql.exec('SELECT * FROM matches WHERE settled = 0 AND (a = ? OR b = ?) ORDER BY made DESC LIMIT 1', player, player).toArray()[0] as unknown as Match | undefined;
  }
  private match(id: string): Match | undefined {
    return this.sql.exec('SELECT * FROM matches WHERE id = ?', id).toArray()[0] as unknown as Match | undefined;
  }

  /** One player says how the match went. Nobody is believed about their own win: the loser has to agree, or stay silent. */
  private report(player: number, id: string, r: MatchReport): void {
    const m = this.match(id);
    if (!m || m.settled || (m.a !== player && m.b !== player) || !r || ![-1, 0, 1].includes(r.winner)) return;
    const side = m.a === player ? 0 : 1;
    const clean: MatchReport = { winner: r.winner, sum: String(r.sum).slice(0, 200), clean: r.clean === true, left: r.left === true };
    this.sql.exec(`UPDATE matches SET ${side ? 'rb' : 'ra'} = ? WHERE id = ?`, JSON.stringify(clean), id);
    const theirs = parse((side ? m.ra : m.rb) ?? '') as MatchReport | null;
    if (!m.started) return this.settle(m, -1, 'They left before it began');
    if (clean.winner === 1 - side && clean.clean) return this.settle(m, clean.winner as 0 | 1, ''); // "I lost": no reason to doubt that
    if (theirs) {
      if (theirs.winner >= 0 && theirs.winner === clean.winner && theirs.clean && clean.clean && (theirs.sum === clean.sum || theirs.left || clean.left)) return this.settle(m, clean.winner as 0 | 1, '');
      return this.dispute(m);
    }
    // Only one says so far: ask the other, and wait a moment.
    if (clean.winner < 0) return;
    this.sql.exec('UPDATE matches SET deadline = ? WHERE id = ?', Date.now() + CLAIM_WAIT, id);
    this.tell(side ? m.a : m.b, { t: 'claim', id });
  }

  private quit(player: number, id: string): void {
    const m = this.match(id);
    if (!m || m.settled || (m.a !== player && m.b !== player)) return;
    if (!m.started) return this.settle(m, -1, 'They left before it began');
    this.settle(m, m.a === player ? 1 : 0, 'They gave up');
  }

  /**
   * The two reports don't fit together: no points. (Someone may be cheating, or their connection broke in a
   * strange way.) Someone this keeps happening to with different people takes the loss instead.
   */
  private dispute(m: Match): void {
    const [a, b] = [this.disputes(m.a), this.disputes(m.b)];
    this.sql.exec('UPDATE matches SET blame = 1 WHERE id = ?', m.id);
    if (a >= 3 && b <= 1) return this.settle(m, 1, '');
    if (b >= 3 && a <= 1) return this.settle(m, 0, '');
    this.settle(m, -1, "Your two games didn't agree on what happened");
  }
  private disputes(player: number): number {
    return this.sql.exec<{ n: number }>('SELECT COUNT(DISTINCT CASE WHEN a = ? THEN b ELSE a END) AS n FROM matches WHERE blame = 1 AND made > ? AND (a = ? OR b = ?)', player, Date.now() - 7 * DAY, player, player).one().n;
  }

  /** Close the match and hand out the points. winner -1 = it doesn't count. */
  private settle(m: Match, winner: -1 | 0 | 1, why: string): void {
    const a = this.byId(m.a);
    const b = this.byId(m.b);
    if (!a || !b) return;
    let gain = 0;
    let cost = 0;
    if (winner >= 0) {
      const [w, l] = winner === 0 ? [a, b] : [b, a];
      const played = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE points = 1 AND made > ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))', Date.now() - DAY, a.id, b.id, b.id, a.id).one().n;
      if (played >= SAME_OPPONENT_LIMIT) why = `Only your first ${SAME_OPPONENT_LIMIT} matches a day against the same player count`;
      else {
        gain = winGain(w.dp, l.dp);
        cost = lossCost(l.dp, w.dp);
        this.sql.exec('UPDATE players SET dp = dp + ?, wins = wins + 1, coins = coins + ? WHERE id = ?', gain, COINS.rankedWin, w.id);
        this.sql.exec('UPDATE players SET dp = MAX(0, dp - ?), losses = losses + 1, coins = coins + ? WHERE id = ?', cost, COINS.rankedLoss, l.id);
      }
    }
    this.sql.exec('UPDATE matches SET settled = 1, outcome = ?, points = ? WHERE id = ?', String(winner), gain ? 1 : 0, m.id);
    for (const [p, side] of [[a, 0], [b, 1]] as const) {
      const outcome = winner < 0 ? 'void' : winner === side ? 'win' : 'loss';
      this.tell(p.id, { t: 'result', id: m.id, outcome, change: outcome === 'win' ? gain : outcome === 'loss' ? -cost : 0, coins: !gain || winner < 0 ? 0 : outcome === 'win' ? COINS.rankedWin : COINS.rankedLoss, dp: this.byId(p.id)!.dp, why });
    }
  }

  // --------------------------------------------------------------- timer ----

  async alarm(): Promise<void> {
    const late = this.sql.exec('SELECT * FROM matches WHERE settled = 0 AND deadline <= ?', Date.now()).toArray() as unknown as Match[];
    for (const m of late) {
      const claim = parse(m.ra ?? m.rb ?? '') as MatchReport | null;
      // Said they won, and the other never answered: that's someone who left.
      if (claim && claim.winner >= 0 && m.started) this.settle(m, claim.winner as 0 | 1, 'They left');
      else this.settle(m, -1, 'The match was never finished');
    }
    this.sql.exec('DELETE FROM matches WHERE settled = 1 AND made < ?', Date.now() - 8 * DAY);
    this.pair();
    await this.setTimer();
  }

  /** Wake up again when there's something to do (nobody waiting = keep sleeping). */
  private async setTimer(): Promise<void> {
    const next = this.sql.exec<{ at: number | null }>('SELECT MIN(deadline) AS at FROM matches WHERE settled = 0').one().at;
    const at = Math.min(next ?? Infinity, this.queue().length >= 2 ? Date.now() + 2000 : Infinity);
    if (at < Infinity) await this.ctx.storage.setAlarm(Math.max(at, Date.now() + 100));
  }
}

// ------------------------------------------------------------- helpers ----

class Refusal extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const roleOf = (p: Player): Role => (p.lower === OWNER ? 'owner' : p.admin ? 'admin' : '');
const fail = (status: number, error: string) => Response.json({ error }, { status });
const send = (ws: WebSocket, m: FromServer) => {
  try {
    ws.send(JSON.stringify(m));
  } catch {
    /* just closed */
  }
};
const getSeat = (ws: WebSocket) => ws.deserializeAttachment() as Seat | null;
const setSeat = (ws: WebSocket, s: Seat) => ws.serializeAttachment(s);
const bearer = (r: Request) => (r.headers.get('Authorization') ?? '').replace(/^Bearer /, '');

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function readText(r: Request, max: number): Promise<string> {
  if (Number(r.headers.get('Content-Length') ?? 0) > max) throw new Refusal(413, 'Too big');
  const text = await r.text();
  if (text.length > max) throw new Refusal(413, 'Too big');
  return text;
}

/** Name, and the key the browser made from the password (we never see the password itself). */
async function credentials(r: Request): Promise<{ name: string; key: string }> {
  const b = parse(await readText(r, 500)) as { name?: unknown; key?: unknown } | null;
  if (typeof b?.name !== 'string' || typeof b.key !== 'string' || !/^[0-9a-f]{64}$/.test(b.key)) throw new Refusal(400, 'Fill in both boxes');
  return { name: b.name.trim(), key: b.key };
}

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const random = (bytes: number) => hex(crypto.getRandomValues(new Uint8Array(bytes)));
const sha256 = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));

/** Ping between two players, guessed from the distance (unknown = assume it's so-so). */
function guessPing(a: Seat, b: Seat): number {
  if (a.lat === null || a.lon === null || b.lat === null || b.lon === null) return 60;
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 15 + 2 * 6371 * Math.asin(Math.sqrt(h)) * 0.016;
}
