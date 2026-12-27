/**
 * Plays whole matches between two rollback games over a pretend bad connection, and checks that
 * both computers end up with exactly the same match.   npm run net:test
 * (Each kind of connection runs in its own process, all at the same time.)
 */
import { spawn } from 'node:child_process';
import { TUNING } from '../../src/config/tuning.ts';
import { Rollback, checksum, type InputPacket } from '../../src/net/rollback.ts';
import { createMatchWorld } from '../../src/sim/world.ts';
import { BotBrain } from '../../src/sim/bot.ts';
import { getClass } from '../../src/sim/classes/registry.ts';
import '../../src/sim/classes/registry.ts';

const CASES = [
  { name: 'same house', ping: 10, jitter: 2, loss: 0 },
  { name: 'same country', ping: 45, jitter: 6, loss: 1 },
  { name: 'far away', ping: 120, jitter: 15, loss: 3 },
  { name: 'terrible', ping: 220, jitter: 60, loss: 15 },
  { name: 'drops 4 secs', ping: 60, jitter: 8, loss: 1, gone: [20000, 24000] },
];
const PAIRS: [string, string][] = [['sheriff', 'refractor'], ['builder', 'conductor'], ['refractor', 'builder'], ['conductor', 'sheriff'], ['slugger', 'slugger'], ['builder', 'slugger'], ['mage', 'frog'], ['slugger', 'mage'], ['mage', 'sheriff'], ['fencer', 'dealer'], ['dealer', 'builder'], ['refractor', 'fencer'], ['inkwell', 'fencer'], ['refractor', 'inkwell'], ['inkwell', 'inkwell']];
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

const only = process.argv[2];
if (!only) for (const i of CASES.keys()) spawn(process.execPath, ['--experimental-strip-types', '--no-warnings', process.argv[1], String(i)], { stdio: 'inherit' }).on('exit', (code) => code && (process.exitCode = 1));

for (const c of only ? [CASES[Number(only)]] : []) {
  const gone = 'gone' in c ? c.gone! : [0, 0];
  let rolls = 0, depth = 0, ticks = 0, waits = 0, cost = 0, worst = 0, bytes = 0, bad = 0, dmgShown = 0, dmgReal = 0, gap = 0;
  for (const pair of PAIRS) {
    if (!getClass(pair[0]) || !getClass(pair[1])) continue;
    const sides = [0, 1].map((side) => {
      const world = createMatchWorld(TUNING, 'online', pair, ['A', 'B']);
      const ids = world.fighters.map((f) => f.id);
      const rb = new Rollback(world, TUNING, ids[side], ids[1 - side], c.ping < 40 ? 1 : c.ping < 100 ? 2 : 3);
      const bot = new BotBrain(ids[side], 7 + side, 'hard');
      let shown = 0, kos = 0;
      rb.onEvents = (evs, w) => { for (const e of evs) if (e.type === 'damage') { shown++; if (w.fighters.some((f) => f.id === e.targetId && f.hp <= 0)) kos++; } };
      return { rb, bot, inbox: [] as { at: number; p: InputPacket }[], next: side * 90, get shown() { return shown; }, get kos() { return kos; } }; // (B starts 90 ms late)
    });
    for (let now = 0; now < 400000; now++) {
      for (const [i, me] of sides.entries()) {
        me.inbox = me.inbox.filter((m) => m.at > now || (me.rb.receive(JSON.parse(JSON.stringify(m.p))), false));
        if (now < me.next) continue;
        me.next += 1000 / 60 / me.rb.speed;
        const t0 = performance.now();
        const before = me.rb.lastRollback; me.rb.lastRollback = 0;
        me.rb.correct();
        if (me.rb.lastRollback) { rolls++; depth += me.rb.lastRollback; } else me.rb.lastRollback = before;
        if (me.rb.waiting) waits++;
        else me.rb.advance(me.bot.think(me.rb.world, TUNING));
        const dt = performance.now() - t0; cost += dt; worst = Math.max(worst, dt);
        ticks++;
        const p = me.rb.packet(); bytes += JSON.stringify(p).length;
        if (rnd() * 100 >= c.loss && !(now >= gone[0] && now < gone[1])) sides[1 - i].inbox.push({ at: now + c.ping / 2 + rnd() * c.jitter, p });
      }
      if (now > 5000) gap = Math.max(gap, Math.abs(sides[0].rb.tick - sides[1].rb.tick));
      if (sides.every((s) => s.rb.certain.match!.phase === 'matchOver')) break;
    }
    const [a, b] = sides;
    // Replay the certain inputs without any network: the true match.
    const x = a.rb as any, truth = createMatchWorld(TUNING, 'online', pair, ['A', 'B']);
    const ids = truth.fighters.map((f) => f.id);
    const T = new Rollback(truth, TUNING, ids[0], ids[1], 0) as any;
    let real = 0; T.onEvents = (evs: any[]) => (real += evs.filter((e) => e.type === 'damage').length);
    const n = Math.min(a.rb.confirmed, b.rb.confirmed);
    T.theirs = x.theirs.slice(0, n); T.mine = x.mine.slice(0, n);
    while (T.tick < n) { T.simulate(); T.settle(); }
    const sum = checksum(T.world);
    const at = (r: Rollback) => checksum(r.tick === n ? r.world : (r as any).saves[n % 128]);
    const ok = at(a.rb) === sum && at(b.rb) === sum && !a.rb.desynced && !b.rb.desynced && truth.match!.phase === 'matchOver';
    if (!ok) { bad++; console.log('  MISMATCH', pair, a.rb.desynced, b.rb.desynced, truth.match!.phase, truth.match!.wins); }
    dmgShown += a.shown + b.shown; dmgReal += real * 2;
    if (a.kos !== b.kos) console.log('  KO shown differently', a.kos, b.kos);
  }
  if (bad) process.exitCode = 1;
  console.log(`${c.name.padEnd(13)} ping ${String(c.ping).padStart(3)}  ${bad ? bad + ' MATCHES DIFFER' : 'all the same'}  corrections ${((rolls / ticks) * 60).toFixed(1)}/s, ${(depth / Math.max(1, rolls)).toFixed(1)} ticks deep  waiting ${((waits / ticks) * 100).toFixed(2)}%  apart ${gap} ticks  work ${(cost / ticks).toFixed(2)} ms (worst ${worst.toFixed(1)})  ${((bytes / ticks) * 60 / 1024).toFixed(1)} kB/s  hits shown/real ${dmgShown}/${dmgReal}`);
}
