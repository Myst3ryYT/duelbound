/** Plays lots of rounds at once, spread over the computer's cores (two are left free). */
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { playRound, type Side } from './arena.ts';

export type Job = [a: Side, b: Side, seed: number, maxTime?: number];
export type Result = ReturnType<typeof playRound>;

if (!isMainThread) {
  parentPort!.on('message', ({ id, jobs }: { id: number; jobs: Job[] }) => parentPort!.postMessage({ id, results: jobs.map((j) => playRound(...j)) }));
}

export class Pool {
  private workers: Worker[] = [];
  private waiting = new Map<number, (r: Result[]) => void>();
  private nextId = 0;

  constructor(size = Math.max(1, availableParallelism() - 2)) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL(import.meta.url), { execArgv: ['--experimental-strip-types', '--no-warnings'] });
      w.on('message', ({ id, results }: { id: number; results: Result[] }) => {
        this.waiting.get(id)!(results);
        this.waiting.delete(id);
      });
      w.on('error', (e) => {
        console.error(e);
        process.exit(1);
      });
      this.workers.push(w);
    }
  }

  /** Results come back in the same order as the jobs. */
  async play(jobs: Job[]): Promise<Result[]> {
    // Hand out small batches; a worker gets its next one as soon as it's done.
    const size = Math.max(1, Math.ceil(jobs.length / this.workers.length / 5));
    const out: Result[][] = [];
    let next = 0;
    await Promise.all(
      this.workers.map(async (w) => {
        while (next < jobs.length) {
          const at = next;
          next += size;
          const id = this.nextId++;
          out[at / size] = await new Promise<Result[]>((done) => {
            this.waiting.set(id, done);
            w.postMessage({ id, jobs: jobs.slice(at, at + size) });
          });
        }
      }),
    );
    return out.flat();
  }

  close(): void {
    for (const w of this.workers) void w.terminate();
  }
}
