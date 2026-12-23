/**
 * How good are the bots, and are the classes fair?
 *   node --experimental-strip-types tools/bots/ladder.ts [rounds per pairing]
 */
import { BOT_DIFFICULTIES } from '../../src/sim/bot.ts';
import { CLASSES } from './arena.ts';
import { Pool, type Job } from './pool.ts';

const N = Number(process.argv[2] ?? 200);
const pool = new Pool();
const pct = (x: number) => `${Math.round(x * 100)}%`;
let seed = 1000;

console.log('Each difficulty against the one below it (all classes mixed):');
for (let i = 1; i < BOT_DIFFICULTIES.length; i++) {
  const jobs: Job[] = Array.from({ length: N * 2 }, (_, k) => [
    { classId: CLASSES[k % CLASSES.length], difficulty: BOT_DIFFICULTIES[i].id },
    { classId: CLASSES[Math.floor(k / CLASSES.length) % CLASSES.length], difficulty: BOT_DIFFICULTIES[i - 1].id },
    seed++,
  ]);
  const won = (await pool.play(jobs)).reduce((s, r) => s + (r.result + 1) / 2, 0);
  console.log(`  ${BOT_DIFFICULTIES[i].name.padEnd(7)} beats ${BOT_DIFFICULTIES[i - 1].name.padEnd(7)} ${pct(won / jobs.length)}`);
}

for (const difficulty of ['normal', 'expert'] as const) {
  console.log(`\nClass (row) against class (column), both ${difficulty}:`);
  console.log(' '.repeat(12) + CLASSES.map((c) => c.slice(0, 6).padStart(8)).join('') + '   overall   round');
  for (const a of CLASSES) {
    let total = 0;
    let time = 0;
    let line = a.padEnd(12);
    for (const b of CLASSES) {
      // Swap sides half the time.
      const jobs: Job[] = Array.from({ length: N }, (_, k) => (k % 2 ? [{ classId: b, difficulty }, { classId: a, difficulty }, seed++] : [{ classId: a, difficulty }, { classId: b, difficulty }, seed++]));
      let won = 0;
      (await pool.play(jobs)).forEach((r, k) => {
        won += ((k % 2 ? -r.result : r.result) + 1) / 2;
        time += r.time;
      });
      if (b !== a) total += won / N / (CLASSES.length - 1);
      line += pct(won / N).padStart(8);
    }
    console.log(line + pct(total).padStart(10) + `${(time / N / CLASSES.length).toFixed(0)}s`.padStart(8));
  }
}
pool.close();
