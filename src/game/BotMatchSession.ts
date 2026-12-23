/**
 * A best-of-3 match against the bot. You are the left player, the bot the right.
 * The round flow (countdown, clock, tie screen...) lives in the simulation (sim/match.ts).
 */
import type { Tuning } from '../config/tuning.ts';
import type { Keybinds } from '../config/keybinds.ts';
import type { InputSource, MenuAction } from '../input/InputSource.ts';
import type { Fighter, PlayerInput } from '../sim/types.ts';
import { createMatchWorld } from '../sim/world.ts';
import { getClass } from '../sim/classes/registry.ts';
import { BOT_DIFFICULTIES, BotBrain, type BotDifficulty } from '../sim/bot.ts';
import type { Renderer } from '../render/Renderer.ts';
import { Session } from './Session.ts';
import { gauntletOrder, type GauntletRun } from './gauntlet.ts';

/** Training-only keys: ignored (and cleared) during a match. */
const TRAINING_KEYS: MenuAction[] = ['resetDummy', 'toggleCooldowns', 'toggleDummyFire', 'nextClass'];

export class BotMatchSession extends Session {
  readonly playerClass: string;
  readonly botClass: string;
  readonly difficulty: BotDifficulty;
  /** Playing the gauntlet: which run this match belongs to. */
  readonly run: GauntletRun | null;
  private brain: BotBrain;

  constructor(tuning: Tuning, keybinds: Keybinds, input: InputSource, renderer: Renderer, playerClass: string, botClass: string, difficulty: BotDifficulty, run: GauntletRun | null = null) {
    super(tuning, keybinds, input, renderer);
    this.playerClass = playerClass;
    this.botClass = botClass;
    this.difficulty = difficulty;
    this.run = run;
    const botName = `Bot (${getClass(botClass)?.name ?? botClass})`;
    this.world = createMatchWorld(tuning, 'bot', [playerClass, botClass], ['You', botName]);
    this.brain = new BotBrain(this.opponent.id, Math.floor(Math.random() * 1e9), difficulty);
    renderer.reset();
  }

  get player(): Fighter {
    return this.world.fighters.find((f) => f.side === 0)!;
  }
  get opponent(): Fighter {
    return this.world.fighters.find((f) => f.side === 1)!;
  }

  protected gatherInputs(local: PlayerInput): Map<number, PlayerInput> {
    return new Map([
      [this.player.id, local],
      [this.opponent.id, this.brain.think(this.world, this.tuning)],
    ]);
  }

  handleMenuKeys(): void {
    for (const k of TRAINING_KEYS) this.input.consumeMenu(k);
  }

  protected threat() {
    return { label: `${this.difficulty} bot`, level: 1 + BOT_DIFFICULTIES.findIndex((d) => d.id === this.difficulty) };
  }

  protected helpLines(): string[] {
    return [this.run ? `GAUNTLET  FIGHT ${Math.min(this.run.stage + 1, gauntletOrder(this.run.classId).length)} / ${gauntletOrder(this.run.classId).length}` : 'BOT MATCH', `${this.key('pause')}  pause`];
  }
}
