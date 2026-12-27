/**
 * A 2v2 match: an online match (OnlineSession.ts) with four fighters. The host also plays the bots, and the one who
 * takes over when somebody leaves for good.
 */
import type { PlayerInput } from '../sim/types.ts';
import { BotBrain, type BotDifficulty } from '../sim/bot.ts';
import { OnlineSession } from './OnlineSession.ts';

export class TeamSession extends OnlineSession {
  private bots = new Map<number, BotBrain>(); // by fighter id
  private away: { names: string; since: number } | null = null;

  addBot(seat: number, skill: BotDifficulty): void {
    const { id } = this.world.fighters[seat];
    this.bots.set(id, new BotBrain(id, Math.floor(Math.random() * 1e9), skill));
  }

  /** Whoever sat here (on connection `link`) isn't coming back. */
  takeOver(link: number, seat: number, skill: BotDifficulty): void {
    this.rollback.takeOver(link, this.world.fighters[seat].id);
    this.addBot(seat, skill);
  }

  protected botInputs(): Map<number, PlayerInput> {
    return new Map([...this.bots].map(([id, bot]) => [id, bot.think(this.world, this.tuning)]));
  }

  /** Everyone is waiting for these people's connection (nobody = play on). */
  waitFor(names: string[]): void {
    this.away = names.length ? { names: names.join(' and '), since: this.away?.since ?? performance.now() / 1000 } : null;
  }

  banner(): string | null {
    if (this.lostAt !== null || !this.away || this.matchOver) return super.banner();
    return `Connection trouble: waiting ${this.secondsLeft(this.away.since)}s for ${this.away.names}`;
  }
}
