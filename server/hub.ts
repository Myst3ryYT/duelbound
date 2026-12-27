/**
 * The Hub: one small program at Cloudflare that every player talks to. It keeps the accounts, finds
 * opponents and hands out Duel Points. The matches themselves run between the two players' computers.
 *
 * It sleeps whenever nobody says anything (even with players connected), so nothing important lives in
 * plain variables: accounts and matches are in the database, and who is queueing is written on the
 * WebSocket itself (its "attachment").
 */
import { DurableObject } from 'cloudflare:workers';
import { dpChange, LEAVE_COST, LEAVE_LOCK, DODGE, NEW_SKILL, newSeasonDp, newSeasonSkill, PLACEMENTS, rankOf, FIRST_SEASON, skillChange, tierOf, TIERS } from '../src/config/ranks.ts';
import { isRude, NAME_RULE, RESERVED } from '../src/config/names.ts';
import { ACHIEVEMENTS, isDone, tally, trophies, type Tally } from '../src/config/achievements.ts';
import { COINS, type News } from '../src/config/coins.ts';
import { cleanLook, itemOf, owns, priceIn, shopNow, SLOTS, today, type Item, type Look } from '../src/config/cosmetics.ts';
import type { AdminMatch, AdminView, FriendList, FriendState, FromServer, Letter, MatchReport, Role, Stakes, ToServer } from '../src/net/serverProtocol.ts';
import type { Env } from './worker.ts';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const TOKEN_LIFE = 90 * DAY;
const MAX_SAVE = 8000; // characters of saved progress per player
const CLAIM_WAIT = 25_000; // someone says they won and the other says nothing: how long until we believe it
const OWNER = 'gardnn'; // this account (in small letters) is always admin, and the only one who can make others admin
const MAX_FRIENDS = 100;
const INBOX_DAYS = 90; // reports are thrown away after this
const MATCH_DAYS = 30; // finished matches are kept this long (the admin panel can undo them)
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
  paid: string; // JSON list of what already gave its coins: 'trophy.easy', 'stars.easy', 'done.first' (an achievement)
  news: string; // JSON list of coins they haven't been told about yet
  gift: number; // the day of their last daily gift
  skill: number; // hidden rating (config/ranks.ts). 0 = an account from before there was one
  best: number; // most Duel Points ever (-1 = placements not done yet)
  tiers: number; // how many divisions already paid their coins
  season: number; // the season these are for:
  games: number;
  swins: number;
  streak: number; // wins in a row
  locked: number; // no ranked until then (left too many matches)
  created: number;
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
  fought: number; // when the fight began
  done: number; // ...and when it was settled
  outcome: string | null; // '0' / '1' = who won, '-1' = didn't count, 'undone' = an admin took it back
  points: number; // 1 = it gave points
  detail: string; // JSON: what it did to both players (Did), to be able to undo it
  dropped: number; // 1 = side 0 lost its line to us during the fight, 2 = side 1, 3 = both
}
/** What one match did to one player. */
interface Did {
  dp: number; // how many points
  skill: number;
  won: boolean;
  streak: number; // before it
  best: number; // before it
  peak: number; // `best` after it
}
/** Written on each WebSocket. */
interface Seat {
  player: number; // 0 = hasn't logged in yet
  v: string;
  at: number; // when they connected
  lat: number | null;
  lon: number | null;
  since: number; // queueing since (0 = not queueing)
  busy?: boolean; // in a match
  invited?: number[]; // friends they invited into their room
}

export class Hub extends DurableObject<Env> {
  private sql: SqlStorage;
  private seats = new Map<number, WebSocket>(); // player -> socket (only a shortcut: rebuilt after sleeping)
  private calls = new Map<string, { at: number; n: number }>(); // requests per address
  private relays = new Map<number, { id: string; to: number }>(); // whose messages go to whom (a shortcut too: they come thirty times a second)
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
      CREATE INDEX IF NOT EXISTS friends_b ON friends (b);
      CREATE TABLE IF NOT EXISTS past (id INTEGER PRIMARY KEY, player INTEGER NOT NULL, foe TEXT NOT NULL, won INTEGER NOT NULL, change INTEGER NOT NULL, at INTEGER NOT NULL); -- everyone's last matches
      CREATE INDEX IF NOT EXISTS past_player ON past (player, id);
      CREATE TABLE IF NOT EXISTS inbox (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, who INTEGER NOT NULL, about INTEGER NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, n INTEGER NOT NULL DEFAULT 1); -- reports, bugs, crashes (who and about = players, 0 = nobody)
      CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS log (id INTEGER PRIMARY KEY, who TEXT NOT NULL, what TEXT NOT NULL, at INTEGER NOT NULL); -- what admins did
      CREATE TABLE IF NOT EXISTS leaves (player INTEGER NOT NULL, at INTEGER NOT NULL, weight REAL NOT NULL);`);
    // Columns that came later: add them to databases from before.
    const number = 'INTEGER NOT NULL DEFAULT 0';
    const later: Record<string, Record<string, string>> = {
      players: {
        admin: number, banned: number, coins: number, owned: "TEXT NOT NULL DEFAULT '[]'", look: "TEXT NOT NULL DEFAULT '{}'", paid: "TEXT NOT NULL DEFAULT '[]'",
        skill: number, best: 'INTEGER NOT NULL DEFAULT -1', tiers: number, season: number, games: number, swins: number, streak: number, locked: number, gift: number, news: "TEXT NOT NULL DEFAULT '[]'",
      },
      matches: { dropped: number, fought: number, done: number, detail: "TEXT NOT NULL DEFAULT '{}'" },
      past: { match: "TEXT NOT NULL DEFAULT ''" },
    };
    for (const [table, columns] of Object.entries(later)) {
      const have = new Set(this.sql.exec<{ name: string }>(`PRAGMA table_info(${table})`).toArray().map((c) => c.name));
      for (const [name, type] of Object.entries(columns)) if (!have.has(name)) this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${name} ${type}`);
    }
    // Seasons used to go by the calendar. Now an admin starts them, and we're in the one before the first (nobody loses anything).
    if (!this.sql.exec("SELECT 1 FROM settings WHERE name = 'season'").toArray().length) {
      this.sql.exec("INSERT INTO settings VALUES ('season', ?)", FIRST_SEASON);
      this.sql.exec('UPDATE players SET season = ?', FIRST_SEASON);
    }
    for (const p of this.sql.exec('SELECT * FROM players WHERE skill = 0').toArray() as unknown as Player[]) this.newSeason(p); // accounts from before seasons
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); // answered without waking up
  }

  private season(): number {
    return this.sql.exec<{ value: number }>("SELECT value FROM settings WHERE name = 'season'").one().value;
  }

  // ----------------------------------------------------- accounts (HTTP) ----

  async fetch(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (this.tooMany(request.headers.get('x-ip') ?? '')) return fail(429, 'Slow down a little');
    if (path === '/api/play') return this.openSocket(request);
    try {
      switch (`${request.method} ${path}`) {
        case 'POST /api/signup': return await this.signup(request);
        case 'POST /api/login': return await this.login(request);
        case 'POST /api/logout': return await this.logout(request);
        case 'GET /api/me': return await this.me(request);
        case 'PUT /api/save': return await this.saveProgress(request);
        case 'POST /api/delete': return await this.deleteAccount(request);
        case 'POST /api/password': return await this.changePassword(request);
        case 'GET /api/ranked': return await this.pastMatches(request);
        case 'GET /api/leaderboard': return this.leaderboard();
        case 'GET /api/friends': return Response.json(this.friendList(await this.byToken(bearer(request))));
        case 'POST /api/friends': return await this.changeFriend(request);
        case 'POST /api/shop': return await this.shop(request);
        case 'POST /api/report': return await this.letter(request);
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
    if (!NAME_RULE.test(name) || RESERVED.test(name) || isRude(name.replace(/[_-]/g, ' '))) return fail(400, 'Pick another name');
    this.limit('signup ' + request.headers.get('x-ip'), 5, 60 * MINUTE, 'Too many new accounts from here. Try again later.');
    if (this.byName(name)) return fail(409, 'That name is taken');
    const salt = random(16);
    const hash = await sha256(salt + key);
    if (this.byName(name)) return fail(409, 'That name is taken'); // (someone was faster just now)
    this.sql.exec('INSERT INTO players (name, lower, salt, hash, created, skill, season, gift) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', name, name.toLowerCase(), salt, hash, Date.now(), NEW_SKILL, this.season(), today());
    this.note('signup ' + request.headers.get('x-ip'));
    const p = this.byName(name)!;
    this.earn(p.id, COINS.start, { kind: 'gift', title: `Welcome, ${name}`, text: 'Something to spend in the shop.' });
    return this.welcome(p);
  }

  private async login(request: Request): Promise<Response> {
    const p = await this.checkPassword(request, await credentials(request));
    this.pay(p.id);
    return this.welcome(p);
  }

  /** The player with this name and password, or a refusal. */
  private async checkPassword(request: Request, { name, key }: { name: string; key: string }): Promise<Player> {
    const who = [`login ${request.headers.get('x-ip')}`, `login name ${name.toLowerCase()}`];
    this.limit(who[0], 15, 10 * MINUTE, 'Too many tries. Wait a few minutes.');
    this.limit(who[1], 30, 10 * MINUTE, 'Too many tries. Wait a few minutes.');
    const p = this.byName(name);
    const hash = await sha256((p?.salt ?? 'nobody') + key);
    if (!p || !sameText(hash, p.hash)) {
      who.forEach((w) => this.note(w));
      throw new Refusal(401, 'Wrong name or password');
    }
    if (p.banned) throw new Refusal(403, 'This account has been banned');
    return p;
  }

  /** { name, key, next }: a new password. Every computer has to log in again. */
  private async changePassword(request: Request): Promise<Response> {
    const c = await credentials(request);
    if (!KEY_RULE.test(c.next)) return fail(400, 'Fill in both boxes');
    const p = await this.checkPassword(request, c);
    const salt = random(16);
    const hash = await sha256(salt + c.next);
    this.sql.exec('UPDATE players SET salt = ?, hash = ? WHERE id = ?', salt, hash, p.id);
    this.sql.exec('DELETE FROM tokens WHERE player = ?', p.id);
    return this.welcome(this.byId(p.id)!);
  }

  /** Forget someone completely. Needs the password again. */
  private async deleteAccount(request: Request): Promise<Response> {
    const p = await this.checkPassword(request, await credentials(request));
    if (roleOf(p) === 'owner') return fail(403, "The owner's account can't be deleted (whoever took the name next would be the owner)");
    const m = this.openMatch(p.id);
    if (m) this.settle(m, m.started ? (m.a === p.id ? 1 : 0) : -1, 'They left');
    const friends = this.friendIds(p.id);
    this.sql.exec('DELETE FROM players WHERE id = ?', p.id);
    this.sql.exec('DELETE FROM tokens WHERE player = ?', p.id);
    this.sql.exec('DELETE FROM friends WHERE a = ? OR b = ?', p.id, p.id);
    this.sql.exec('DELETE FROM matches WHERE a = ? OR b = ?', p.id, p.id);
    this.sql.exec('DELETE FROM past WHERE player = ? OR foe = ?', p.id, p.name);
    this.sql.exec('DELETE FROM leaves WHERE player = ?', p.id);
    this.sql.exec('DELETE FROM inbox WHERE who = ? OR about = ?', p.id, p.id);
    for (const ws of this.ctx.getWebSockets()) if (getSeat(ws)?.player === p.id) ws.close(1000, 'Deleted');
    for (const f of friends) this.tell(f, { t: 'friends' });
    return Response.json({});
  }

  private async welcome(p: Player): Promise<Response> {
    const token = random(32);
    this.sql.exec('DELETE FROM tokens WHERE expires < ?', Date.now());
    this.sql.exec('INSERT INTO tokens VALUES (?, ?, ?)', await sha256(token), p.id, Date.now() + TOKEN_LIFE);
    return Response.json({ token, me: this.profile(p.id) });
  }

  private async logout(request: Request): Promise<Response> {
    this.sql.exec('DELETE FROM tokens WHERE hash = ?', await sha256(bearer(request)));
    return Response.json({});
  }

  private async me(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    this.pay(p.id);
    return Response.json({ me: this.profile(p.id) });
  }

  private async saveProgress(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    const text = await readText(request, MAX_SAVE);
    const save: unknown = parse(text);
    if (!save || typeof save !== 'object' || Array.isArray(save)) return fail(400, 'Not a save');
    this.sql.exec('UPDATE players SET save = ? WHERE id = ?', JSON.stringify(save), p.id);
    this.pay(p.id);
    return Response.json({ me: this.profile(p.id) });
  }

  private leaderboard(): Response {
    const top = this.sql.exec('SELECT name, dp, streak FROM players WHERE season = ? AND games > 0 AND banned = 0 ORDER BY dp DESC, swins DESC LIMIT 50', this.season()).toArray();
    return Response.json({ top }, { headers: { 'Cache-Control': 'public, max-age=20' } });
  }

  private async pastMatches(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    return Response.json({ past: this.sql.exec('SELECT foe, won, change, at FROM past WHERE player = ? ORDER BY id DESC LIMIT 10', p.id).toArray() });
  }

  /** Everything about their account, for themselves. Takes the news with it: each is told once. */
  private profile(id: number) {
    const p = this.byId(id)!;
    if (p.news !== '[]') this.sql.exec("UPDATE players SET news = '[]' WHERE id = ?", id);
    const place = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players WHERE dp > ? AND season = ? AND games > 0 AND banned = 0', p.dp, p.season).one().n + 1;
    return { name: p.name, dp: p.dp, wins: p.wins, losses: p.losses, place, best: p.best, season: p.season, games: p.games, seasonWins: p.swins, streak: p.streak, locked: Math.max(0, Math.ceil((p.locked - Date.now()) / 1000)), save: parse(p.save) ?? {}, role: roleOf(p), coins: p.coins, owned: parse(p.owned) ?? [], look: this.lookOf(p), news: (parse(p.news) ?? []) as News[], tally: this.tallyOf(p), done: this.paidFor(p).filter((x) => x.startsWith('done.')).map((x) => x.slice(5)) };
  }

  // -------------------------------------------------------- coins and shop ----

  /** Give someone coins, and remember to tell them what for (config/coins.ts has every way to earn them). */
  private earn(id: number, coins: number, why: Omit<News, 'coins'>): void {
    this.sql.exec('UPDATE players SET coins = coins + ? WHERE id = ?', coins, id);
    if (coins <= 0) return;
    const news = [...((parse(this.byId(id)!.news) ?? []) as News[]), { ...why, coins }].slice(-20);
    this.sql.exec('UPDATE players SET news = ? WHERE id = ?', JSON.stringify(news), id);
  }

  private paidFor(p: Player): string[] {
    return (parse(p.paid) as string[] | null) ?? [];
  }

  /** The achievement numbers only the server knows. */
  private tallyOf(p: Player): Tally {
    return { ranked: p.wins, placed: p.best >= 0 ? 1 : 0, streak: p.streak, worn: SLOTS.filter((s) => this.lookOf(p)[s.id]).length, friends: this.friendIds(p.id).length };
  }

  /**
   * Whatever they've earned that hasn't been paid yet: today's gift, trophies, achievements. Each only ever
   * pays once. (Trophies and most achievements are the game's word: playing bots happens on their computer.)
   */
  private pay(id: number): void {
    const p = this.byId(id)!; // (fresh, so two saves at once can't both be paid)
    const save = (parse(p.save) ?? {}) as Parameters<typeof tally>[0];
    const paid = new Set(this.paidFor(p));
    const once = (what: string, coins: number, why: Omit<News, 'coins'>) => {
      if (paid.has(what)) return;
      paid.add(what);
      this.earn(id, coins, why);
    };
    if (p.gift < today()) {
      const { least, most } = COINS.gift;
      this.sql.exec('UPDATE players SET gift = ? WHERE id = ?', today(), id);
      this.earn(id, least + Math.floor(Math.random() * (most - least + 1)), { kind: 'gift', title: 'Daily gift', text: 'Congrats, random coins! Good job showing up.' });
    }
    for (const t of trophies(save)) {
      const name = t.id[0].toUpperCase() + t.id.slice(1);
      once(`trophy.${t.id}`, COINS.trophy[t.id], { kind: 'coins', title: `${name} trophy`, text: 'You beat everyone in the gauntlet on it.' });
      if (t.stars) once(`stars.${t.id}`, COINS.trophy[t.id], { kind: 'coins', title: `${name} trophy, all stars`, text: 'Not a single round lost.' });
    }
    const numbers = tally(save, this.tallyOf(p));
    for (const x of ACHIEVEMENTS) if (isDone(x, numbers)) once(`done.${x.id}`, x.coins, { kind: 'achievement', title: x.name, text: x.about });
    if (paid.size > this.paidFor(p).length) this.sql.exec('UPDATE players SET paid = ? WHERE id = ?', JSON.stringify([...paid]), id);
  }

  /** Bought it, or earned it with their rank. */
  private has(p: Player, item: Item): boolean {
    return owns(item, (parse(p.owned) as string[] | null) ?? [], p.best);
  }

  /** What they're wearing (only things they own). */
  private lookOf(p: Player): Look {
    const look = cleanLook(parse(p.look));
    for (const s of SLOTS) if (look[s.id] && !this.has(p, itemOf(look[s.id])!)) delete look[s.id];
    return look;
  }

  /** { buy: item } or { wear: item } or { off: slot } or { face: fighter for their card } */
  private async shop(request: Request): Promise<Response> {
    const p = await this.byToken(bearer(request));
    const b = parse(await readText(request, 300)) as { buy?: string; wear?: string; off?: string; face?: string } | null;
    const p2 = this.byId(p.id)!; // (fresh: something may have changed while we waited for the text)
    const owned = (parse(p2.owned) as string[] | null) ?? [];
    const look = this.lookOf(p2);
    const item = itemOf(b?.buy ?? b?.wear);
    if (b?.buy) {
      if (!item) return fail(404, 'No such item');
      if (this.has(p2, item)) return fail(409, 'You already have that');
      const price = priceIn(shopNow(), item);
      if (price === null) return fail(403, "That isn't in the shop right now");
      if (p2.coins < price) return fail(402, `You need ${price - p2.coins} more coins`);
      owned.push(item.id);
      this.sql.exec('UPDATE players SET coins = coins - ?, owned = ? WHERE id = ?', price, JSON.stringify(owned), p.id);
    }
    if (item && (b?.buy || this.has(p2, item))) look[item.slot] = item.id;
    const off = SLOTS.find((s) => s.id === b?.off);
    if (off) delete look[off.id];
    if (b?.face) look.face = cleanLook({ face: b.face }).face ?? look.face;
    this.sql.exec('UPDATE players SET look = ? WHERE id = ?', JSON.stringify(look), p.id);
    this.pay(p.id);
    return Response.json({ me: this.profile(p.id) });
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
      friends: this.friendIds(p.id).map((id) => this.byId(id)!).filter(Boolean).map((f) => ({ name: f.name, dp: f.dp, look: this.lookOf(f), state: here.get(f.id) ?? 'offline' as FriendState }))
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

  private invite(p: Player, ws: WebSocket, seat: Seat, to: string, code: string, team: boolean): void {
    const other = this.byName(to);
    if (!other || !/^[A-Z0-9]{4,12}$/.test(code) || !this.friendIds(p.id).includes(other.id)) return;
    setSeat(ws, { ...seat, invited: [...new Set([...(seat.invited ?? []), other.id])].slice(-20) });
    this.tell(other.id, { t: 'invite', from: { name: p.name, dp: p.dp }, code, team });
  }

  private uninvite(ws: WebSocket, seat: Seat): void {
    if (!seat.invited?.length) return;
    const name = this.byId(seat.player)?.name ?? '';
    for (const id of seat.invited) this.tell(id, { t: 'uninvite', name });
    if (ws.readyState === WebSocket.OPEN) setSeat(ws, { ...seat, invited: [] });
  }

  // ----------------------------------------------- reports, bugs, crashes ----

  /** { kind, text, about } : a ranked opponent who misbehaved, a bug, or a crash. Admins read them. */
  private async letter(request: Request): Promise<Response> {
    const b = (parse(await readText(request, 4000)) ?? {}) as { kind?: string; text?: unknown; about?: unknown };
    const text = String(b.text ?? '').trim().slice(0, 1500);
    if (!text) return fail(400, 'Write something first');
    const from = `${b.kind === 'crash' ? 'crash' : 'letter'} ${request.headers.get('x-ip')}`;
    this.limit(from, 8, 60 * MINUTE, "That's a lot of reports. Try again later.");
    this.sql.exec('DELETE FROM inbox WHERE at < ? OR id <= (SELECT MAX(id) FROM inbox) - 500', Date.now() - INBOX_DAYS * DAY);
    if (b.kind === 'crash') {
      // The same crash again only counts up. (Nothing about who it happened to.)
      this.note(from);
      if (this.sql.exec("UPDATE inbox SET n = n + 1, at = ? WHERE kind = 'crash' AND text = ? RETURNING id", Date.now(), text).toArray().length) return Response.json({});
      this.sql.exec("INSERT INTO inbox (kind, who, about, text, at) VALUES ('crash', 0, 0, ?, ?)", text, Date.now());
      return Response.json({});
    }
    const token = bearer(request);
    const me = b.kind === 'player' ? await this.byToken(token) : await this.byToken(token).catch(() => null); // (a bug can be reported by anyone, logged in or not)
    if (b.kind === 'player') {
      // Only someone you really met in ranked lately: names in friendly matches could be made up.
      const p = this.byName(String(b.about ?? ''));
      if (!p || !this.sql.exec('SELECT 1 FROM matches WHERE made > ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?)) LIMIT 1', Date.now() - 7 * DAY, me!.id, p.id, p.id, me!.id).toArray().length) return fail(404, 'You can only report people you met in ranked this week');
      this.note(from);
      this.sql.exec("INSERT INTO inbox (kind, who, about, text, at) VALUES ('player', ?, ?, ?, ?)", me!.id, p.id, text, Date.now());
    } else if (b.kind === 'bug') {
      this.note(from);
      this.sql.exec("INSERT INTO inbox (kind, who, about, text, at) VALUES ('bug', ?, 0, ?, ?)", me?.id ?? 0, text, Date.now());
    } else return fail(400, 'No such thing');
    return Response.json({});
  }

  private inbox(): Letter[] {
    return this.sql.exec("SELECT i.id, i.kind, COALESCE(w.name, '') AS who, COALESCE(p.name, '') AS about, i.text, i.at, i.n FROM inbox i LEFT JOIN players w ON w.id = i.who LEFT JOIN players p ON p.id = i.about ORDER BY i.at DESC LIMIT 100").toArray() as unknown as Letter[];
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
      players: rows.map((r) => ({ name: r.name, dp: r.dp, skill: r.skill, games: r.games, streak: r.streak, coins: r.coins, wins: r.wins, losses: r.losses, created: r.created, locked: Math.max(0, r.locked - Date.now()), role: roleOf(r), banned: !!r.banned, online: here.has(r.id) })),
      total: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM players').one().n,
      online: here.size,
      matches: this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM matches WHERE made > ? AND started = 1', Date.now() - DAY).one().n,
      inbox: this.inbox(),
      season: this.season(),
      history: this.history(find),
      flags: this.flags(),
      log: this.sql.exec<{ who: string; what: string; at: number }>('SELECT who, what, at FROM log ORDER BY id DESC LIMIT 60').toArray(),
    } satisfies AdminView);
  }

  /** The last ranked matches of anyone whose name fits. */
  private history(find: string): AdminMatch[] {
    const rows = this.sql.exec(`SELECT m.*, x.name AS an, y.name AS bn FROM matches m JOIN players x ON x.id = m.a JOIN players y ON y.id = m.b
      WHERE m.settled = 1 AND m.started = 1 AND (x.lower LIKE ? ESCAPE '\\' OR y.lower LIKE ? ESCAPE '\\') ORDER BY m.made DESC LIMIT 40`, `%${find}%`, `%${find}%`).toArray() as unknown as (Match & { an: string; bn: string; made: number })[];
    return rows.map((m) => {
      const d = (parse(m.detail) ?? {}) as { a?: Did; b?: Did };
      return { id: m.id, names: [m.an, m.bn], winner: m.outcome === '0' ? 0 : m.outcome === '1' ? 1 : -1, change: [d.a?.dp ?? 0, d.b?.dp ?? 0], at: m.made, seconds: m.done && m.fought ? Math.round((m.done - m.fought) / 1000) : 0, undone: m.outcome === 'undone', canUndo: m.points === 1 && !!d.a };
    });
  }

  /** Things worth a look. Only information: nothing happens to anyone by itself. */
  private flags(): string[] {
    const out: string[] = [];
    const week = Date.now() - 7 * DAY;
    const name = (id: number) => this.byId(id)?.name ?? '?';
    const pairs = this.sql.exec<{ x: number; y: number; n: number; wins: number }>(`SELECT MIN(a, b) AS x, MAX(a, b) AS y, COUNT(*) AS n, SUM((outcome = '0') = (a < b)) AS wins FROM matches
      WHERE points = 1 AND made > ? GROUP BY x, y HAVING n >= 5 ORDER BY n DESC LIMIT 20`, week).toArray();
    for (const p of pairs) {
      const most = Math.max(p.wins, p.n - p.wins);
      const by = most === p.wins ? p.x : p.y;
      if (most / p.n >= 0.85) out.push(`${name(p.x)} and ${name(p.y)} played ${p.n} times this week, and ${name(by)} won ${most} of them.`);
      else if (p.n >= 15) out.push(`${name(p.x)} and ${name(p.y)} played ${p.n} times this week.`);
    }
    const quick = this.sql.exec<{ who: number; n: number }>(`SELECT CASE WHEN outcome = '0' THEN b ELSE a END AS who, COUNT(*) AS n FROM matches
      WHERE points = 1 AND made > ? AND fought > 0 AND done - fought < 45000 GROUP BY who HAVING n >= 3 ORDER BY n DESC LIMIT 10`, week).toArray();
    for (const q of quick) out.push(`${name(q.who)} lost ${q.n} matches this week in under 45 seconds.`);
    const odd = this.sql.exec<{ who: number; n: number }>(`SELECT who, COUNT(*) AS n FROM (SELECT a AS who FROM matches WHERE blame = 1 AND made > ? UNION ALL SELECT b FROM matches WHERE blame = 1 AND made > ?) GROUP BY who HAVING n >= 3 ORDER BY n DESC LIMIT 10`, week, week).toArray();
    for (const o of odd) out.push(`${name(o.who)} had ${o.n} matches this week where the two games didn't agree on the result.`);
    return out;
  }

  /** Take a match back: points, skill, record and streak as if it never happened. (Coins and whatever they unlocked stay.) */
  private undo(id: string): string {
    const m = this.match(id);
    const d = (parse(m?.detail ?? '') ?? {}) as { a?: Did; b?: Did };
    if (!m || m.points !== 1 || !d.a || !d.b) throw new Refusal(404, "That match can't be undone");
    const names: string[] = [];
    for (const [who, x] of [[m.a, d.a], [m.b, d.b]] as const) {
      const p = this.byId(who);
      if (!p) continue;
      names.push(p.name);
      const later = this.sql.exec('SELECT 1 FROM past WHERE player = ? AND id > (SELECT id FROM past WHERE player = ? AND match = ?) LIMIT 1', who, who, id).toArray().length > 0;
      this.sql.exec('UPDATE players SET dp = ?, skill = skill - ?, best = ?, games = MAX(0, games - 1), swins = MAX(0, swins - ?), wins = wins - ?, losses = losses - ?, streak = ? WHERE id = ?',
        Math.max(0, p.dp - x.dp), x.skill, p.best === x.peak ? x.best : p.best, x.won ? 1 : 0, x.won ? 1 : 0, x.won ? 0 : 1, later ? p.streak : x.streak, who);
      this.tell(who, { t: 'profile' });
    }
    this.sql.exec('DELETE FROM past WHERE match = ?', id);
    this.sql.exec("UPDATE matches SET points = 0, outcome = 'undone' WHERE id = ?", id);
    return names.join(' and ');
  }

  private wrote(who: Player, what: string): void {
    this.sql.exec('INSERT INTO log (who, what, at) VALUES (?, ?, ?)', who.name, what, Date.now());
    this.sql.exec('DELETE FROM log WHERE id <= (SELECT MAX(id) FROM log) - 500');
  }

  /**
   * About someone: { do: 'admin' | 'unadmin' | 'coins' | 'points' | 'fresh' | 'pardon' | 'ban' | 'unban', name, n }.
   * Otherwise: { do: 'notice', text }, { do: 'handled', n: letter }, { do: 'undo', text: match } or { do: 'season', n: the new one }.
   */
  private async adminAction(request: Request): Promise<Response> {
    const me = await this.adminOnly(request);
    const b = (parse(await readText(request, 500)) ?? {}) as { do?: string; name?: string; n?: number; text?: string };
    if (b.do === 'notice') {
      const text = String(b.text ?? '').trim().slice(0, 160);
      if (!text) return fail(400, 'Write something first');
      for (const id of this.present().keys()) this.tell(id, { t: 'notice', text });
      this.wrote(me, `told everyone: ${text}`);
      return Response.json({});
    }
    if (b.do === 'handled') {
      this.sql.exec('DELETE FROM inbox WHERE id = ?', Math.trunc(Number(b.n) || 0));
      return Response.json({});
    }
    const owner = roleOf(me) === 'owner';
    if (b.do === 'undo') {
      this.wrote(me, `took back a match between ${this.undo(String(b.text))}`);
      return Response.json({});
    }
    if (b.do === 'season') {
      if (!owner) return fail(403, 'Only the owner can do that');
      if (b.n !== this.season() + 1) return fail(409, 'That season has already begun'); // (a second click)
      this.sql.exec("UPDATE settings SET value = ? WHERE name = 'season'", b.n);
      this.sql.exec("UPDATE matches SET detail = '{}' WHERE settled = 1"); // (matches from before can't be undone any more: their points are gone)
      this.wrote(me, `started season ${b.n}`);
      for (const id of this.present().keys()) this.tell(id, { t: 'profile' });
      return Response.json({});
    }
    const p = this.byName(String(b.name ?? ''));
    if (!p) return fail(404, 'Nobody has that name');
    const n = Math.trunc(Number(b.n) || 0);
    if ((b.do === 'admin' || b.do === 'unadmin') && !owner) return fail(403, 'Only the owner can do that');
    if ((b.do === 'ban' || b.do === 'unadmin') && (roleOf(p) === 'owner' || (roleOf(p) && !owner))) return fail(403, "You can't do that to them");
    switch (b.do) {
      case 'admin': case 'unadmin':
        this.sql.exec('UPDATE players SET admin = ? WHERE id = ?', b.do === 'admin' ? 1 : 0, p.id);
        this.wrote(me, b.do === 'admin' ? `made ${p.name} admin` : `took admin away from ${p.name}`);
        break;
      case 'coins':
        this.earn(p.id, Math.max(-p.coins, -100_000, Math.min(100_000, n)), { kind: 'gift', title: 'A present', text: `From ${me.name}.` });
        this.wrote(me, `gave ${p.name} ${n} coins`);
        break;
      case 'points': { // set their Duel Points
        this.newSeason(p); // (or the change would be lost when they come back)
        const dp = Math.max(0, Math.min(99_999, n));
        this.sql.exec('UPDATE players SET dp = ?, best = CASE WHEN best >= 0 THEN MAX(best, ?) ELSE best END WHERE id = ?', dp, dp, p.id);
        this.wrote(me, `set ${p.name} from ${p.dp} to ${dp} DP`);
        break;
      }
      case 'fresh': // start ranked over, like a new account (what they unlocked stays)
        this.sql.exec('UPDATE players SET dp = 0, skill = ?, season = ?, games = 0, swins = 0, streak = 0 WHERE id = ?', NEW_SKILL, this.season(), p.id);
        this.wrote(me, `reset ${p.name}'s ranked (they had ${p.dp} DP)`);
        break;
      case 'pardon': // may play ranked again right away
        this.sql.exec('UPDATE players SET locked = 0 WHERE id = ?', p.id);
        this.sql.exec('DELETE FROM leaves WHERE player = ?', p.id);
        this.wrote(me, `pardoned ${p.name}`);
        break;
      case 'unban':
        this.sql.exec('UPDATE players SET banned = 0 WHERE id = ?', p.id);
        this.wrote(me, `unbanned ${p.name}`);
        break;
      case 'ban': {
        this.sql.exec('UPDATE players SET banned = 1, admin = 0 WHERE id = ?', p.id);
        this.wrote(me, `banned ${p.name}`);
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
    return this.newSeason(p);
  }

  /** The first time we see someone in a new season: coins for the last one, and part of the way back down. */
  private newSeason(p: Player): Player {
    const now = this.season();
    if (!p.skill) {
      // An account from before there were seasons: keeps its points
      p.best = p.wins + p.losses >= PLACEMENTS ? p.dp : -1;
      this.sql.exec('UPDATE players SET skill = ?, best = ?, tiers = ?, season = ?, games = ?, swins = ? WHERE id = ?', Math.max(NEW_SKILL, Math.round(800 + p.dp / 2)), p.best, p.best < 0 ? 0 : TIERS.indexOf(tierOf(p.best)) + 1, now, p.wins + p.losses, p.wins, p.id);
    } else if (p.season < now) {
      if (p.games >= PLACEMENTS) this.earn(p.id, rankOf(p.dp).season, { kind: 'coins', title: `Season ${p.season} is over`, text: `You finished it in ${rankOf(p.dp).name}.` });
      this.sql.exec('UPDATE players SET dp = ?, skill = ?, season = ?, games = 0, swins = 0, streak = 0 WHERE id = ?', newSeasonDp(p.dp), newSeasonSkill(p.skill), now, p.id);
    } else return p;
    return this.byId(p.id)!;
  }

  /** More than a person could need, from one address? */
  private tooMany(who: string): boolean {
    const now = Date.now();
    const c = this.calls.get(who);
    if (c && now - c.at < MINUTE) return ++c.n > 300;
    if (this.calls.size > 5000) this.calls.clear();
    this.calls.set(who, { at: now, n: 1 });
    return false;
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
    // Not too many lines from one address, and whoever hasn't said who they are after a while is thrown out.
    const from = `ip ${request.headers.get('x-ip')}`;
    if (this.ctx.getWebSockets(from).length >= 20) return fail(429, 'Too many connections from here');
    for (const ws of this.ctx.getWebSockets()) {
      const seat = getSeat(ws);
      if (seat && !seat.player && Date.now() - (seat.at || 0) > 30_000) ws.close(1008, 'Never said hello');
    }
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [from]);
    const place = (h: string) => (request.headers.get(h) ? Number(request.headers.get(h)) : null);
    setSeat(server, { player: 0, v: '', at: Date.now(), lat: place('x-lat'), lon: place('x-lon'), since: 0 });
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
      case 'queue': {
        if (this.openMatch(seat.player)) return;
        const left = this.byId(seat.player)!.locked - Date.now();
        if (left > 0) return send(ws, { t: 'locked', seconds: Math.ceil(left / 1000) });
        setSeat(ws, { ...seat, since: seat.since || Date.now() });
        this.pair();
        this.tellQueue();
        break;
      }
      case 'cancel':
        setSeat(ws, { ...seat, since: 0 });
        this.tellQueue();
        break;
      case 'started':
        this.sql.exec('UPDATE matches SET started = 1, fought = ? WHERE id = ? AND settled = 0 AND started = 0 AND (a = ? OR b = ?)', Date.now(), String(m.id), seat.player, seat.player);
        break;
      case 'report':
        this.report(seat.player, String(m.id), m.r);
        break;
      case 'quit':
        this.quit(seat.player, String(m.id), m.mine !== false);
        break;
      case 'busy':
        if (!!seat.busy === (m.on === true)) return;
        setSeat(ws, { ...seat, busy: m.on === true });
        return this.tellFriends(seat.player);
      case 'invite':
        return this.invite(this.byId(seat.player)!, ws, seat, String(m.to), String(m.code), m.team === true);
      case 'uninvite':
        return this.uninvite(ws, seat);
      case 'relay': {
        let line = this.relays.get(seat.player);
        if (line?.id !== m.id) {
          const match = this.openMatch(seat.player);
          if (!match || match.id !== m.id) return;
          this.relays.set(seat.player, (line = { id: match.id, to: match.a === seat.player ? match.b : match.a }));
        }
        if (line && typeof m.d === 'string') this.tell(line.to, { t: 'relay', id: line.id, d: m.d });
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
    this.sql.exec('UPDATE matches SET dropped = dropped | CASE WHEN a = ? THEN 1 ELSE 2 END WHERE settled = 0 AND started = 1 AND (a = ? OR b = ?)', seat.player, seat.player, seat.player);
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
   * their hidden skill. At first only good pairs are made; the longer someone waits, the less picky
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
        const gap = Math.abs(a.p.skill - b.p.skill);
        if (waited < 20 && (ping > 60 + waited * 8 || gap > 100 + waited * 20)) continue;
        pairs.push({ a, b, ping, cost: ping + gap / 3 });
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
        send(me.ws, { t: 'match', id, side, code, them: { name: them.p.name, dp: them.p.dp, look: this.lookOf(them.p) }, ping: Math.round(ping), stakes: this.stakes(me.p, them.p) });
      }
    }
    if (taken.size) this.tellQueue();
  }

  private stakes(me: Player, them: Player): Stakes {
    const record = (p: Player) => ({ wins: p.wins, losses: p.losses, streak: p.streak, best: p.best });
    const change = (won: boolean) => dpChange(won, me.dp, me.skill, them.skill, me.games, me.streak).change;
    return { mine: record(me), theirs: record(them), win: change(true), loss: change(false) };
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
      // Both say the other one left: then it's the one who also lost their line to us.
      if (clean.left && theirs.left && (m.dropped === 1 || m.dropped === 2)) return this.settle(m, m.dropped === 1 ? 1 : 0, 'They left', true);
      return this.dispute(m);
    }
    // Only one says so far: ask the other, and wait a moment.
    if (clean.winner < 0) return;
    this.sql.exec('UPDATE matches SET deadline = ? WHERE id = ?', Date.now() + CLAIM_WAIT, id);
    this.tell(side ? m.a : m.b, { t: 'claim', id });
  }

  private quit(player: number, id: string, mine: boolean): void {
    const m = this.match(id);
    if (!m || m.settled || (m.a !== player && m.b !== player)) return;
    if (!m.started) {
      if (mine) this.punish(player, DODGE);
      return this.settle(m, -1, 'They left before it began');
    }
    this.settle(m, m.a === player ? 1 : 0, 'They gave up', true);
  }

  /** Someone left a match (or dodged one: counts for less). The more of that in a day, the longer the wait. */
  private punish(player: number, weight: number): void {
    const count = () => Math.floor((this.sql.exec<{ n: number | null }>('SELECT SUM(weight) AS n FROM leaves WHERE player = ? AND at > ?', player, Date.now() - DAY).one().n ?? 0) + 0.01);
    const before = count();
    this.sql.exec('INSERT INTO leaves VALUES (?, ?, ?)', player, Date.now(), weight);
    const n = count();
    if (n > before) this.sql.exec('UPDATE players SET locked = ? WHERE id = ?', Date.now() + LEAVE_LOCK[Math.min(n, LEAVE_LOCK.length) - 1] * MINUTE, player);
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

  /** Close the match and hand out the points. winner -1 = it doesn't count. `left` = the loser walked out. */
  private settle(m: Match, winner: -1 | 0 | 1, why: string, left = false): void {
    const a = this.byId(m.a);
    const b = this.byId(m.b);
    this.sql.exec('UPDATE matches SET settled = 1, outcome = ?, done = ? WHERE id = ?', String(winner), Date.now(), m.id);
    this.relays.delete(m.a);
    this.relays.delete(m.b);
    if (!a || !b) return;
    const results = new Map<number, ReturnType<Hub['score']>>();
    if (winner >= 0) {
      const [w, l] = winner === 0 ? [a, b] : [b, a];
      results.set(w.id, this.score(w, true, l.skill, l.name, false, m.id)); // (skills as they were before the match)
      results.set(l.id, this.score(l, false, w.skill, w.name, left, m.id));
      if (left) this.punish(l.id, 1);
      this.sql.exec('UPDATE matches SET points = 1, detail = ? WHERE id = ?', JSON.stringify({ a: results.get(a.id)!.did, b: results.get(b.id)!.did }), m.id);
    }
    for (const [p, side] of [[a, 0], [b, 1]] as const) {
      const outcome = winner < 0 ? 'void' : winner === side ? 'win' : 'loss';
      const { change = 0, coins = 0, notes = [] } = results.get(p.id) ?? {};
      this.tell(p.id, { t: 'result', id: m.id, outcome, change, coins, notes, dp: this.byId(p.id)!.dp, why });
    }
  }

  /** One player's side of a match that counts: points, skill, coins, and a line in their history. */
  private score(p: Player, won: boolean, theirSkill: number, foe: string, left: boolean, match: string): { change: number; coins: number; notes: string[]; did: Did } {
    const { change: points, notes } = dpChange(won, p.dp, p.skill, theirSkill, p.games, p.streak);
    const change = left ? -Math.min(p.dp, LEAVE_COST - points) : points;
    if (left) notes.push(`Leaving costs ${LEAVE_COST} more`);
    const dp = p.dp + change;
    const games = p.games + 1;
    const best = p.best >= 0 || games >= PLACEMENTS ? Math.max(p.best, dp) : -1;
    const tiers = best < 0 ? 0 : TIERS.indexOf(tierOf(best)) + 1;
    const up = Math.max(0, tiers - p.tiers) * COINS.rankUp;
    if (won) this.earn(p.id, COINS.rankedWin, { kind: 'coins', title: 'Ranked win', text: `You beat ${foe}.` });
    if (up) this.earn(p.id, up, { kind: 'coins', title: 'Rank up', text: `${tierOf(best).name}, for the first time.` });
    const skill = skillChange(won, p.skill, theirSkill, p.wins + p.losses);
    this.sql.exec('UPDATE players SET dp = ?, skill = ?, best = ?, tiers = ?, games = ?, swins = swins + ?, wins = wins + ?, losses = losses + ?, streak = ? WHERE id = ?',
      dp, p.skill + skill, best, Math.max(tiers, p.tiers), games, won ? 1 : 0, won ? 1 : 0, won ? 0 : 1, won ? p.streak + 1 : 0, p.id);
    this.pay(p.id); // (the ranked achievements)
    this.sql.exec('INSERT INTO past (player, foe, won, change, at, match) VALUES (?, ?, ?, ?, ?, ?)', p.id, foe, won ? 1 : 0, change, Date.now(), match);
    this.sql.exec('DELETE FROM past WHERE player = ? AND id NOT IN (SELECT id FROM past WHERE player = ? ORDER BY id DESC LIMIT 20)', p.id, p.id);
    return { change, coins: (won ? COINS.rankedWin : 0) + up, notes, did: { dp: change, skill, won, streak: p.streak, best: p.best, peak: best } };
  }

  // --------------------------------------------------------------- timer ----

  async alarm(): Promise<void> {
    const late = this.sql.exec('SELECT * FROM matches WHERE settled = 0 AND deadline <= ?', Date.now()).toArray() as unknown as Match[];
    for (const m of late) {
      const claim = parse(m.ra ?? m.rb ?? '') as MatchReport | null;
      // Said they won, and the other never answered: that's someone who left.
      if (claim && claim.winner >= 0 && m.started) this.settle(m, claim.winner as 0 | 1, 'They left', claim.left);
      else this.settle(m, -1, 'The match was never finished');
    }
    this.sql.exec('DELETE FROM matches WHERE settled = 1 AND made < ?', Date.now() - MATCH_DAYS * DAY);
    this.sql.exec('DELETE FROM leaves WHERE at < ?', Date.now() - DAY);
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
async function credentials(r: Request): Promise<{ name: string; key: string; next: string }> {
  const b = parse(await readText(r, 500)) as { name?: unknown; key?: unknown; next?: unknown } | null;
  if (typeof b?.name !== 'string' || typeof b.key !== 'string' || !KEY_RULE.test(b.key)) throw new Refusal(400, 'Fill in both boxes');
  return { name: b.name.trim(), key: b.key, next: String(b.next ?? '') };
}
const KEY_RULE = /^[0-9a-f]{64}$/;

/** Compare without giving away, by how long it takes, how much was right. */
function sameText(a: string, b: string): boolean {
  let different = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) different |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return different === 0;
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
