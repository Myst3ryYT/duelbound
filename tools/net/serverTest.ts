/**
 * Tries out the server with made-up players: accounts, the queue, Duel Points, quitting and cheating.
 * `npm run server:test` starts its own copy of the server with an empty database, and stops it again.
 * (Needs `npm run build` once, for the website files.)
 */
import { execSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { CLASS_IDS } from '../../src/config/classIds.ts';
import { COINS } from '../../src/config/coins.ts';
import { ITEMS, shopNow, shopOn } from '../../src/config/cosmetics.ts';
import type { FromServer, MatchReport, ToServer } from '../../src/net/serverProtocol.ts';

const PORT = 8799;
const BASE = `http://localhost:${PORT}`;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tag = Date.now().toString(36).slice(-6);
let bad = 0;
const check = (what: string, ok: boolean, extra: unknown = '') => {
  if (!ok) bad++;
  console.log(ok ? '  ok  ' : ' FAIL ', what, ok ? '' : JSON.stringify(extra));
};
const call = async (method: string, path: string, body?: unknown, token = '') => {
  const r = await fetch(BASE + path, { method, headers: { Authorization: `Bearer ${token}` }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, ...((await r.json()) as Record<string, any>) } as Record<string, any>;
};
const key = (c: string) => c.repeat(64);

class Fake {
  got: FromServer[] = [];
  ws!: WebSocket;
  name: string;
  token = '';
  constructor(name: string) {
    this.name = name;
  }
  async signup() {
    const r = await call('POST', '/api/signup', { name: this.name, key: key('a') });
    if (!r.token) throw new Error(`Couldn't make a test account: ${r.error}`);
    this.token = r.token;
    return this.connect();
  }
  async connect() {
    this.ws = new WebSocket(BASE.replace('http', 'ws') + '/api/play');
    this.ws.onmessage = (e) => this.got.push(JSON.parse(String(e.data)));
    await new Promise((r) => (this.ws.onopen = r));
    this.send({ t: 'hello', token: this.token, v: tag });
    await this.next('me');
    return this;
  }
  send(m: ToServer) {
    this.ws.send(JSON.stringify(m));
  }
  /** Wait for a message of this kind (and take it). */
  async next<T extends FromServer['t']>(t: T, ms = 3000): Promise<Extract<FromServer, { t: T }>> {
    for (let i = 0; i < ms / 20; i++) {
      const k = this.got.findIndex((m) => m.t === t);
      if (k >= 0) return this.got.splice(k, 1)[0] as Extract<FromServer, { t: T }>;
      await wait(20);
    }
    return { t, missing: true } as never;
  }
}
const report = (winner: -1 | 0 | 1, more: Partial<MatchReport> = {}): MatchReport => ({ winner, sum: 'same', clean: true, left: false, ...more });

// The server, with a database of its own that starts out empty.
const folder = '.wrangler/test';
rmSync(folder, { recursive: true, force: true });
const server = spawn(process.execPath, ['node_modules/wrangler/bin/wrangler.js', 'dev', '--port', String(PORT), '--inspector-port', '0', '--persist-to', folder], { stdio: 'ignore' });
process.on('exit', () => {
  try {
    if (process.platform === 'win32') execSync(`taskkill /pid ${server.pid} /t /f`, { stdio: 'ignore' }); // (with everything it started)
    else server.kill();
  } catch {
    /* already gone */
  }
});
for (let i = 0; ; i++) {
  if (await fetch(BASE + '/api/leaderboard').then((r) => r.ok, () => false)) break;
  if (i > 60) throw new Error("The test server didn't start");
  await wait(500);
}

// Friendly rooms through the server
{
  console.log('Rooms');
  const line = async (hello: object) => {
    const l = { got: [] as any[], code: 0, ws: new WebSocket(BASE.replace('http', 'ws') + '/api/room/ABCDE') };
    l.ws.onmessage = (e) => l.got.push(JSON.parse(String(e.data)));
    l.ws.onclose = (e) => (l.code = e.code);
    await new Promise((r) => (l.ws.onopen = r));
    l.ws.send(JSON.stringify(hello));
    await wait(250);
    return l;
  };
  const say = async (l: { ws: WebSocket }, m: object) => (l.ws.send(JSON.stringify(m)), await wait(150));
  check('nobody there: no room', (await line({ key: '' })).code === 4004);
  const secret = 'a'.repeat(36);
  const host = await line({ host: secret });
  check('someone else can\'t take the code', (await line({ host: 'b'.repeat(36) })).code === 4003);
  const g = [await line({ key: '' }), await line({ key: 'back' }), await line({ key: '' })];
  const came = host.got.filter((m) => m.hi !== undefined);
  check('three guests come in', came.length === 3 && came[1].hi === 'back' && g.every((x) => x.got[0]?.ok === 1), host.got);
  await say(g[2], { hello: 3 });
  check('guest to host', host.got.at(-1).from === came[2].from && host.got.at(-1).d === '{"hello":3}', host.got.at(-1));
  await say(host, { to: came[1].from, d: '{"x":1}' });
  check('host to one guest only', g[1].got.at(-1).x === 1 && g[0].got.length === 1 && g[2].got.length === 1);
  await say(host, { to: came[0].from, bye: 1 });
  check('the host hangs up on one', g[0].code === 1000 && g[1].code === 0);
  const again = await line({ host: secret });
  check('the host comes back: guests have to come again', again.got[0]?.ok === 1 && g[1].code === 1000 && g[2].code === 1000);
  const last = await line({ key: '' });
  again.ws.close();
  await wait(250);
  check('the host leaves: everyone out', last.code === 1000);
}

const A = await new Fake('A_' + tag).signup();
const B = await new Fake('B_' + tag).signup();
console.log('Accounts');
check('same name again is refused', (await call('POST', '/api/signup', { name: A.name.toLowerCase(), key: key('b') })).status === 409);
check('bad name is refused', (await call('POST', '/api/signup', { name: '<b>x</b>', key: key('b') })).status === 400);
check('wrong password', (await call('POST', '/api/login', { name: A.name, key: key('b') })).status === 401);
const again = await call('POST', '/api/login', { name: A.name, key: key('a') });
check('right password', again.status === 200 && again.me.name === A.name, again);
check('save', (await call('PUT', '/api/save', { wins: { 'sheriff.easy': 'clear' } }, A.token)).status === 200);
check('save comes back', (await call('GET', '/api/me', undefined, A.token)).me.save.wins['sheriff.easy'] === 'clear');
check('no token', (await call('GET', '/api/me')).status === 401);
check('huge save is refused', (await call('PUT', '/api/save', { x: 'y'.repeat(20000) }, A.token)).status === 413);

/** Queue both and return the match (host first). */
async function meet(x: Fake, y: Fake) {
  x.got = [];
  y.got = [];
  x.send({ t: 'queue' });
  y.send({ t: 'queue' });
  const [m, n] = [await x.next('match', 15000), await y.next('match', 15000)];
  const [host, guest] = m.side === 0 ? [x, y] : [y, x];
  return { id: m.id, host, guest, ok: m.id === n.id && m.side !== n.side && m.code === n.code };
}

console.log('Matches');
let m = await meet(A, B);
check('both get the same match', m.ok, m);
m.host.send({ t: 'started', id: m.id });
m.host.send({ t: 'relay', id: m.id, d: 'psst' });
check('relay', (await m.guest.next('relay')).d === 'psst');
m.host.send({ t: 'report', id: m.id, r: report(0) });
check('the other is asked about a claim', (await m.guest.next('claim')).id === m.id);
m.guest.send({ t: 'report', id: m.id, r: report(0) });
const [win, loss] = [await m.host.next('result'), await m.guest.next('result')];
check('a first win counts double, and pays', win.outcome === 'win' && win.change >= 40 && win.dp === win.change && win.coins === COINS.rankedWin, win);
check('losing pays nothing', loss.coins === 0, loss);
check('loser never goes below 0', loss.outcome === 'loss' && loss.dp === 0, loss);

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
m.host.send({ t: 'report', id: m.id, r: report(0) });
m.guest.send({ t: 'report', id: m.id, r: report(1) });
const fight = await m.host.next('result');
check('both say they won: no points', fight.outcome === 'void' && fight.change === 0, fight);

m = await meet(A, B);
m.guest.send({ t: 'quit', id: m.id, mine: true });
check('leaving before the fight: no points', (await m.host.next('result')).outcome === 'void');

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.guest.send({ t: 'quit', id: m.id, mine: true });
const q = [await m.host.next('result'), await m.guest.next('result')];
check('quitting is losing', q[0].outcome === 'win' && q[1].outcome === 'loss', q);
m.guest.got = [];
m.guest.send({ t: 'queue' });
const locked = await m.guest.next('locked');
check('and a short break from ranked', locked.seconds > 60 && locked.seconds <= 120, locked);
const quitter = m.guest;
const boss = await new Fake('GARDNN').signup();
const pardon = () => call('POST', '/api/admin', { do: 'pardon', name: quitter.name }, boss.token);
await pardon();

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.guest.ws.close();
m.host.send({ t: 'report', id: m.id, r: report(0, { left: true }) });
const pulled = await m.host.next('result', 32000);
check('pulling the plug is losing (after 25 s)', pulled.outcome === 'win' && pulled.change > 0, pulled);
await m.guest.connect();
for (const x of [A, B]) await call('POST', '/api/admin', { do: 'pardon', name: x.name }, boss.token);

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.host.send({ t: 'report', id: m.id, r: report(1) });
const fourth = await m.guest.next('result');
check('playing the same friend again and again still counts', fourth.outcome === 'win' && fourth.change > 0, fourth);

console.log('Coins and the shop');
const mine = async (x: Fake) => (await call('GET', '/api/me', undefined, x.token)).me;
const before = await mine(A);
const both = [before, await mine(B)]; // (who hosts is up to chance, so either of them can be the one who won)
check('coins come with a reason', both.every((p) => p.coins >= COINS.start && p.news.every((n: any) => n.title && n.text && n.coins > 0)) && both.some((p) => p.coins > COINS.start), both);
check('...told only once', (await mine(A)).news.length === 0);
const put = async (save: object) => (await call('PUT', '/api/save', save, A.token)).me;
const some = Object.fromEntries(CLASS_IDS.slice(1).map((c) => [`${c}.easy`, 'flawless']));
check('single gauntlet fights pay nothing', (await put({ wins: some })).coins === before.coins);
const wins = { ...some, 'sheriff.easy': 'clear' };
const three = await Promise.all([1, 2, 3].map(() => put({ wins })));
check('a trophy pays once', (await mine(A)).coins === before.coins + COINS.trophy.easy, three);
check('...and says so', three.flatMap((x) => x.news).filter((n: any) => n.title === 'Easy trophy').length === 1, three);
check('all its stars pay as much again', (await put({ wins: { ...wins, 'sheriff.easy': 'flawless' } })).coins === before.coins + 2 * COINS.trophy.easy);
const feat = await put({ wins, stats: { wins: 3, flush: 1, nonsense: 5, untouched: 'lots' } });
check('achievements', feat.done.includes('first') && feat.done.includes('dealer') && !feat.done.includes('untouched') && !feat.done.includes('ten') && feat.news.length === 2, feat);
check('...pay once', (await put({ wins, stats: { wins: 4, flush: 2 } })).coins === feat.coins);
const had = feat.coins;
const { deals, shelves } = shopOn(shopNow());
const onSale = [...deals.map((d) => d.item), ...shelves.flatMap((s) => s.items)];
check('two of every kind and two deals, nothing twice', deals.length === 2 && shelves.every((s) => s.items.length === 2 && s.items.every((i) => i.slot === s.slot)) && new Set(onSale).size === onSale.length);
const at = (utc: string) => shopNow(Date.parse(utc));
check('new shop at 6 and 18, US Central, winter and summer', at('2026-12-27T11:59:59Z') + 1 === at('2026-12-27T12:00:00Z') && at('2026-12-27T23:59:59Z') + 1 === at('2026-12-28T00:00:00Z') && at('2027-07-01T10:59:59Z') + 1 === at('2027-07-01T11:00:00Z'));
const cheap = shelves.find((s) => s.slot === 'title')!.items.sort((x, y) => x.price - y.price)[0];
const dear = [...onSale].sort((x, y) => y.price - x.price).find((i) => !deals.some((d) => d.item === i))!;
const bought = await call('POST', '/api/shop', { buy: cheap.id }, A.token);
check('buying', bought.status === 200 && bought.me.coins === had - cheap.price && bought.me.look.title === cheap.id, bought);
check("can't buy it twice", (await call('POST', '/api/shop', { buy: cheap.id }, A.token)).status === 409);
check("can't buy what you can't pay", (await call('POST', '/api/shop', { buy: dear.id }, A.token)).status === 402);
const gone = ITEMS.find((i) => !i.rank && !onSale.includes(i))!;
check("can't buy what isn't on sale today", (await call('POST', '/api/shop', { buy: gone.id }, A.token)).status === 403);
check("can't wear what you don't own", !(await call('POST', '/api/shop', { wear: dear.id }, A.token)).me.look[dear.slot]);
check('the fighter on your card', (await call('POST', '/api/shop', { face: 'fencer' }, A.token)).me.look.face === 'fencer' && (await call('POST', '/api/shop', { face: 'nonsense' }, A.token)).me.look.face === 'fencer');
check("can't buy or wear a rank you never had", (await call('POST', '/api/shop', { buy: 'paint.duelist' }, A.token)).status === 403 && !(await call('POST', '/api/shop', { wear: 'paint.duelist' }, A.token)).me.look.paint);
check('taking it off', !(await call('POST', '/api/shop', { off: 'title' }, A.token)).me.look.title);

console.log('Friends');
A.got = [];
B.got = [];
A.send({ t: 'invite', to: B.name, code: 'ABCDE' });
await wait(200);
check('strangers can not invite', !B.got.some((x) => x.t === 'invite'));
check('asking', (await call('POST', '/api/friends', { add: B.name }, A.token)).sent[0] === B.name);
check('they hear about it', (await B.next('friends')).t === 'friends' && (await call('GET', '/api/friends', undefined, B.token)).asks[0] === A.name);
check('saying yes', (await call('POST', '/api/friends', { add: A.name }, B.token)).friends[0].state === 'online');
A.got = [];
B.send({ t: 'busy', on: true });
await A.next('friends');
check('friends see you are busy', (await call('GET', '/api/friends', undefined, A.token)).friends[0].state === 'busy');
A.send({ t: 'invite', to: B.name, code: 'ABCDE' });
check('invite', (await B.next('invite')).code === 'ABCDE');
A.send({ t: 'uninvite' });
check('taking it back', (await B.next('uninvite')).name === A.name);
check('no such person', (await call('POST', '/api/friends', { add: 'nobody_here' }, A.token)).status === 404);
check('unfriending', (await call('POST', '/api/friends', { remove: B.name }, A.token)).friends.length === 0);

console.log('Reports');
check('names like ours are refused', (await call('POST', '/api/signup', { name: 'Admin_1', key: key('b') })).status === 400 && (await call('POST', '/api/signup', { name: 'duel-bound', key: key('b') })).status === 400);
check('reporting someone you met', (await call('POST', '/api/report', { kind: 'player', about: B.name, text: 'Rude chat' }, A.token)).status === 200);
check('not someone you never met', (await call('POST', '/api/report', { kind: 'player', about: 'GARDNN', text: 'Rude chat' }, A.token)).status === 404);
check('not without an account', (await call('POST', '/api/report', { kind: 'player', about: B.name, text: 'x' })).status === 401);
check('a bug, without an account', (await call('POST', '/api/report', { kind: 'bug', text: 'It broke' })).status === 200);
for (let i = 0; i < 2; i++) await call('POST', '/api/report', { kind: 'crash', text: 'Error: test' });
const inbox = (await call('GET', '/api/admin', undefined, boss.token)).inbox as { id: number; kind: string; who: string; about: string; n: number }[];
check('admins see them', inbox.length === 3 && inbox.some((l) => l.kind === 'player' && l.who === A.name && l.about === B.name) && inbox.some((l) => l.kind === 'crash' && l.n === 2 && !l.who), inbox);
await call('POST', '/api/admin', { do: 'handled', n: inbox[0].id }, boss.token);
check('dealt with', (await call('GET', '/api/admin', undefined, boss.token)).inbox.length === 2);

console.log('Admins');
check('the owner is admin', (await mine(boss)).role === 'owner');
check('others are not', (await call('GET', '/api/admin', undefined, A.token)).status === 403 && (await call('POST', '/api/admin', { do: 'admin', name: A.name }, A.token)).status === 403);
await call('POST', '/api/admin', { do: 'admin', name: A.name }, boss.token);
check('making someone admin', (await mine(A)).role === 'admin' && (await call('GET', '/api/admin?find=' + tag, undefined, A.token)).players.length === 2);
check('admins can not make admins', (await call('POST', '/api/admin', { do: 'admin', name: B.name }, A.token)).status === 403);
check('admins can not touch the owner', (await call('POST', '/api/admin', { do: 'ban', name: 'GARDNN' }, A.token)).status === 403);
B.got = [];
await call('POST', '/api/admin', { do: 'notice', text: 'hello' }, A.token);
check('notice', (await B.next('notice')).text === 'hello');
const poor = (await mine(B)).coins;
await call('POST', '/api/admin', { do: 'coins', name: B.name, n: 500 }, A.token);
check('giving coins', (await mine(B)).coins === poor + 500);
await call('POST', '/api/admin', { do: 'unadmin', name: A.name }, boss.token);
check('taking admin away', (await call('GET', '/api/admin', undefined, A.token)).status === 403);
await call('POST', '/api/admin', { do: 'ban', name: B.name }, boss.token);
check('banned', (await call('GET', '/api/me', undefined, B.token)).status === 401 && (await call('POST', '/api/login', { name: B.name, key: key('a') })).status === 403);
await call('POST', '/api/admin', { do: 'unban', name: B.name }, boss.token);
const back = await call('POST', '/api/login', { name: B.name, key: key('a') });
check('unbanned', back.status === 200);
B.token = back.token;

console.log('Ranked');
const past = (await call('GET', '/api/ranked', undefined, A.token)).past;
check('match history', past.length === 4 && past[0].foe === B.name, past);
const who = await mine(A);
check('placements and streaks are counted', who.games === 4 && who.best === -1 && who.season === 0, who);

const act = (x: object, token = boss.token) => call('POST', '/api/admin', x, token);
const view = async () => call('GET', '/api/admin?find=' + tag, undefined, boss.token);
const [a0, b0] = [await mine(A), await mine(B)];
const hist = (await view()).history;
check('admins see the matches', hist.length === 5 && hist.filter((x: any) => x.canUndo).length === 4, hist);
const last = hist.find((x: any) => x.canUndo);
check('undo', (await act({ do: 'undo', text: last.id })).status === 200);
const [a1, b1] = [await mine(A), await mine(B)];
const side = last.names[0] === A.name ? 0 : 1;
check('...gives both back what they had', a1.games === a0.games - 1 && b1.games === b0.games - 1 && a1.dp === a0.dp - last.change[side] && a1.wins + b1.wins === a0.wins + b0.wins - 1, [a0, a1, last]);
check('...once', (await act({ do: 'undo', text: last.id })).status === 404 && (await view()).history.some((x: any) => x.undone));
await act({ do: 'points', name: A.name, n: 777 });
check('setting points', (await mine(A)).dp === 777);
check('only the owner starts a season', (await act({ do: 'season', n: 1 }, A.token)).status === 403);
check('a new season', (await act({ do: 'season', n: 1 })).status === 200 && (await act({ do: 'season', n: 1 })).status === 409 && (await mine(A)).season === 1 && (await mine(A)).dp === 466 && (await mine(A)).games === 0);
await act({ do: 'fresh', name: A.name });
check('starting over', (await mine(A)).dp === 0);
check('everything is in the log', (await view()).log.length >= 8 && (await view()).log[0].what.includes(A.name), (await view()).log);

console.log('Passwords and goodbyes');
check('a new password needs the old one', (await call('POST', '/api/password', { name: A.name, key: key('b'), next: key('c') }, A.token)).status === 401);
const fresh = await call('POST', '/api/password', { name: A.name, key: key('a'), next: key('c') }, A.token);
check('changing it logs out the others', fresh.status === 200 && (await call('GET', '/api/me', undefined, A.token)).status === 401);
A.token = fresh.token;
check('other websites are refused', (await fetch(BASE + '/api/leaderboard', { headers: { Origin: 'https://example.com' } })).status === 403);
const C = await new Fake('C_' + tag).signup();
check('new accounts get pocket money', (await mine(C)).coins === 200);
check('deleting needs the password', (await call('POST', '/api/delete', { name: C.name, key: key('b') }, C.token)).status === 401);
check('deleting', (await call('POST', '/api/delete', { name: C.name, key: key('a') }, C.token)).status === 200 && (await call('GET', '/api/me', undefined, C.token)).status === 401 && (await call('POST', '/api/login', { name: C.name, key: key('a') })).status === 401);
check('the owner stays', (await call('POST', '/api/delete', { name: 'GARDNN', key: key('a') }, boss.token)).status === 403);

const board = await call('GET', '/api/leaderboard');
check('a new season starts with an empty leaderboard', board.top.length === 0, board);
const old = A.ws;
await A.connect();
check('opening it twice closes the first', (await new Promise((r) => (old.readyState > 1 ? r(true) : ((old.onclose = () => r(true)), setTimeout(() => r(false), 2000))))) === true);
console.log(bad ? `${bad} FAILED` : 'All good');
process.exit(bad ? 1 : 0);
