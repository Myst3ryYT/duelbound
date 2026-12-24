/**
 * Tries out the server with made-up players: accounts, the queue, Duel Points, quitting and cheating.
 * `npm run server:test` starts its own copy of the server with an empty database, and stops it again.
 * (Needs `npm run build` once, for the website files.)
 */
import { execSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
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
check('winner gains 20', win.outcome === 'win' && win.change === 20 && win.dp === 20, win);
check('loser never goes below 0', loss.outcome === 'loss' && loss.dp === 0, loss);

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
m.host.send({ t: 'report', id: m.id, r: report(0) });
m.guest.send({ t: 'report', id: m.id, r: report(1) });
const fight = await m.host.next('result');
check('both say they won: no points', fight.outcome === 'void' && fight.change === 0, fight);

m = await meet(A, B);
m.guest.send({ t: 'quit', id: m.id });
check('leaving before the fight: no points', (await m.host.next('result')).outcome === 'void');

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.guest.send({ t: 'quit', id: m.id });
const q = [await m.host.next('result'), await m.guest.next('result')];
check('quitting is losing', q[0].outcome === 'win' && q[1].outcome === 'loss', q);

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.guest.ws.close();
m.host.send({ t: 'report', id: m.id, r: report(0, { left: true }) });
const pulled = await m.host.next('result', 32000);
check('pulling the plug is losing (after 25 s)', pulled.outcome === 'win' && pulled.change > 0, pulled);
await m.guest.connect();

m = await meet(A, B);
m.host.send({ t: 'started', id: m.id });
await wait(50);
m.host.send({ t: 'quit', id: m.id });
const fourth = await m.guest.next('result');
check('the 4th match in a day gives nothing', fourth.outcome === 'win' && fourth.change === 0, fourth);

const board = await call('GET', '/api/leaderboard');
check('leaderboard', board.top.some((p: { name: string }) => p.name === A.name), board);
const old = A.ws;
await A.connect();
check('opening it twice closes the first', (await new Promise((r) => (old.readyState > 1 ? r(true) : ((old.onclose = () => r(true)), setTimeout(() => r(false), 2000))))) === true);
console.log(bad ? `${bad} FAILED` : 'All good');
process.exit(bad ? 1 : 0);
