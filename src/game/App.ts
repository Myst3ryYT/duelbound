/**
 * The App: which screen is showing, which session is running, and the main loop.
 *
 *   Main menu -> Host Match  -> (friend joins) -> character select -> online match
 *             -> Join Match  -> character select -> online match
 *             -> Play vs Bot -> character select (+ bot class, difficulty) -> bot match
 *             -> Gauntlet    -> trophy board -> one bot match after another
 *             -> Training    -> character select -> training
 *
 * The simulation ticks at a fixed rate on a timer (so online matches keep
 * running even if the window is in the background); drawing happens every frame.
 */
import type { Tuning } from '../config/tuning.ts';
import type { Keybinds } from '../config/keybinds.ts';
import type { KeyboardMouseInput } from '../input/KeyboardMouseInput.ts';
import type { Renderer } from '../render/Renderer.ts';
import { setSong } from '../audio/music.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import { PauseMenu } from '../ui/pauseMenu.ts';
import { setupUiFeel } from '../ui/uiFeel.ts';
import { GauntletScreen, TROPHY_FILE } from '../ui/gauntletScreen.ts';
import { DevPanel } from '../ui/devPanel.ts';
import { NetOverlay } from '../ui/netOverlay.ts';
import { MatchOverMenu } from '../ui/matchOverMenu.ts';
import { CharacterSelect, HostScreen, JoinScreen, MainMenu, MessageScreen, type CharSelection } from '../ui/menus.ts';
import { clearRoomFromUrl, copyText, roomFromUrl, shareLink } from '../platform/url.ts';
import type { Session } from './Session.ts';
import { TrainingSession } from './TrainingSession.ts';
import { BotMatchSession } from './BotMatchSession.ts';
import { gauntletOrder, recordFight, startRun } from './gauntlet.ts';
import { OnlineGame, type OnlineUi } from './OnlineGame.ts';
import { NET_STATS } from '../net/netDebug.ts';
import { Chat } from '../ui/chat.ts';
import { matchBreak } from '../platform/breaks.ts';

export class App {
  private session: Session | null = null;
  private online: OnlineGame | null = null;
  private lastClass = CLASS_ORDER[0];
  private lastBot: CharSelection = { classId: CLASS_ORDER[0], botClass: 'random', difficulty: 'normal' };

  readonly devPanel: DevPanel;
  private netOverlay: NetOverlay;
  private chat: Chat;
  private pauseMenu: PauseMenu;
  private matchOverMenu: MatchOverMenu;
  private mainMenu: MainMenu;
  private gauntlet: GauntletScreen;
  private hostScreen: HostScreen;
  private joinScreen: JoinScreen;
  private charSelect: CharacterSelect;
  private messageScreen: MessageScreen;

  private tuning: Tuning;
  private keybinds: Keybinds;
  private input: KeyboardMouseInput;
  private renderer: Renderer;

  constructor(uiRoot: HTMLElement, tuning: Tuning, tuningSource: string, keybinds: Keybinds, input: KeyboardMouseInput, renderer: Renderer) {
    setupUiFeel(uiRoot);
    this.tuning = tuning;
    this.keybinds = keybinds;
    this.input = input;
    this.renderer = renderer;

    this.netOverlay = new NetOverlay(uiRoot);
    this.chat = new Chat(uiRoot, () => this.input.releaseAll());
    this.mainMenu = new MainMenu(uiRoot, {
      host: () => void this.hostMatch(),
      join: () => this.showOnly(() => this.joinScreen.open()),
      bot: () => this.chooseForBot(),
      gauntlet: () => this.openGauntlet(),
      training: () => this.chooseForTraining(),
    });
    this.gauntlet = new GauntletScreen(uiRoot, { start: (classId, difficulty) => this.startGauntlet(classId, difficulty), back: () => this.toMenu() });
    this.hostScreen = new HostScreen(uiRoot, () => this.toMenu());
    this.joinScreen = new JoinScreen(uiRoot, { join: (code) => void this.joinMatch(code), back: () => this.toMenu() });
    this.charSelect = new CharacterSelect(uiRoot, keybinds);
    this.messageScreen = new MessageScreen(uiRoot);
    this.pauseMenu = new PauseMenu(uiRoot, {
      onResume: () => this.setPaused(false),
      onLeave: () => this.toMenu(),
    });
    this.matchOverMenu = new MatchOverMenu(uiRoot, {
      onRematch: () => (this.online ? this.rematch() : void matchBreak().then(() => this.rematch())),
      onLeave: () => void matchBreak().then(() => this.toMenu()),
    });
    this.devPanel = new DevPanel(uiRoot, tuning, tuningSource, {
      damageOpponent: (n) => this.session?.damageOpponent(n),
      damageSelf: (n) => this.session?.damageSelf(n),
      healAll: () => this.session?.healAll(),
    });

    // Opened from a shared link? Go straight to joining that room.
    const code = roomFromUrl();
    clearRoomFromUrl();
    if (code) {
      this.showOnly(() => this.joinScreen.open(code));
      void this.joinMatch(code);
    } else this.showOnly(() => this.mainMenu.show());

    this.startLoop();
  }

  // --------------------------------------------------------------- screens ----

  /** Hide every menu screen, then run `show` to open one. */
  private showOnly(show?: () => void): void {
    for (const s of [this.mainMenu, this.gauntlet, this.hostScreen, this.joinScreen, this.charSelect, this.messageScreen]) s.hide();
    this.matchOverMenu.hide();
    this.pauseMenu.setOpen(false);
    show?.();
  }

  /** Back to the main menu, leaving any online game. */
  private toMenu(): void {
    this.online?.leave();
    this.setOnline(null);
    this.setSession(null);
    this.showOnly(() => this.mainMenu.show());
  }

  private setOnline(g: OnlineGame | null): void {
    this.online = g;
    this.chat.open(g ? (text) => g.chat(text) : null);
  }

  private setSession(s: Session | null): void {
    this.session?.dispose();
    this.session = s;
    this.input.releaseAll();
    this.accumulator = 0;
  }

  private setPaused(p: boolean): void {
    this.pauseMenu.setOpen(p);
    this.input.releaseAll();
  }

  // -------------------------------------------------------- training / bot ----

  private chooseForTraining(): void {
    this.showOnly(() =>
      this.charSelect.open('training', { classId: this.lastClass }, {
        confirm: (sel) => {
          this.lastClass = sel.classId;
          this.showOnly();
          this.setSession(new TrainingSession(this.tuning, this.keybinds, this.input, this.renderer, sel.classId));
        },
        back: () => this.toMenu(),
      }),
    );
  }

  private chooseForBot(): void {
    this.showOnly(() =>
      this.charSelect.open('bot', { ...this.lastBot, classId: this.lastClass }, {
        confirm: (sel) => {
          this.lastClass = sel.classId;
          this.lastBot = sel;
          this.showOnly();
          this.startBotMatch(sel.classId, sel.botClass, sel.difficulty);
        },
        back: () => this.toMenu(),
      }),
    );
  }

  private startBotMatch(playerClass: string, botClass: string, difficulty: BotDifficulty): void {
    const bot = botClass === 'random' ? CLASS_ORDER[Math.floor(Math.random() * CLASS_ORDER.length)] : botClass;
    this.setSession(new BotMatchSession(this.tuning, this.keybinds, this.input, this.renderer, playerClass, bot, difficulty));
  }

  private openGauntlet(): void {
    this.setSession(null);
    this.showOnly(() => this.gauntlet.open(this.lastClass, this.lastBot.difficulty));
  }

  /** Next fight of this gauntlet run (or the first one). */
  private startGauntlet(classId: string, difficulty: BotDifficulty): void {
    this.lastClass = classId;
    this.lastBot = { ...this.lastBot, difficulty };
    const run = startRun(classId, difficulty);
    this.showOnly();
    this.setSession(new BotMatchSession(this.tuning, this.keybinds, this.input, this.renderer, classId, gauntletOrder(classId)[run.stage], difficulty, run));
  }

  private rematch(): void {
    if (this.online) {
      this.online.rematch();
      return;
    }
    // Back to character select (with the last picks already selected), like online.
    if (this.session instanceof BotMatchSession) {
      const { run, playerClass, difficulty } = this.session;
      if (run) {
        if (run.stage >= gauntletOrder(run.classId).length) this.openGauntlet(); // all done
        else this.startGauntlet(playerClass, difficulty);
        return;
      }
      this.setSession(null);
      this.chooseForBot();
    }
  }

  // ---------------------------------------------------------------- online ----

  private onlineUi(): OnlineUi {
    return {
      showWaiting: (code) => {
        this.setSession(null);
        this.showOnly(() => this.hostScreen.showRoom(code, shareLink(code), copyText));
      },
      showLobby: (mine, theirs, them, fresh) => {
        if (fresh || !this.charSelect.isOpen) {
          this.setSession(null);
          this.showOnly(() =>
            this.charSelect.open('online', { classId: this.lastClass }, {
              change: (classId, ready) => {
                this.lastClass = classId;
                this.online?.pick(classId, ready);
              },
              back: () => this.toMenu(),
            }),
          );
          if (mine.classId !== this.lastClass) setTimeout(() => this.online?.pick(this.lastClass, false)); // show them our usual fighter
        }
        this.charSelect.setOpponent(them.name, theirs.classId, theirs.ready);
      },
      startSession: (s) => {
        this.showOnly();
        this.setSession(s);
      },
      afterMatch: (text) => this.matchOverMenu.setStatus(text),
      chat: (from, text) => this.chat.receive(from, text),
      message: (title, text) => {
        this.setSession(null);
        this.showOnly(() =>
          this.messageScreen.open(title, text, () => {
            // A host's room stays open: go back to the code screen. Otherwise, main menu.
            if (this.online?.phase === 'waiting') this.onlineUi().showWaiting(this.online.code);
            else this.toMenu();
          }),
        );
      },
    };
  }

  private deps() {
    return { tuning: this.tuning, keybinds: this.keybinds, input: this.input, renderer: this.renderer, ui: this.onlineUi(), me: { name: 'Guest', dp: null } };
  }

  private async hostMatch(): Promise<void> {
    this.showOnly(() => this.hostScreen.showOpening());
    try {
      const host = await OnlineGame.host(this.deps());
      if (!this.hostScreen.isOpen) host.leave(); // cancelled while opening
      else this.setOnline(host);
    } catch (err) {
      this.hostScreen.showError((err as Error).message);
    }
  }

  private async joinMatch(code: string): Promise<void> {
    this.joinScreen.setBusy(true);
    this.joinScreen.setStatus('Connecting...');
    try {
      const guest = await OnlineGame.join(code, this.deps());
      if (!this.joinScreen.isOpen && !this.charSelect.isOpen) guest.leave(); // backed out meanwhile
      else this.setOnline(guest);
    } catch (err) {
      this.joinScreen.setBusy(false);
      this.joinScreen.setStatus((err as Error).message, true);
    }
  }

  // ------------------------------------------------------------- main loop ----

  private accumulator = 0;
  private lastTick = performance.now();
  private lastFrame = performance.now();

  private startLoop(): void {
    // Simulation: on a timer, so it keeps going while the window is in the background.
    steadyTimer(() => this.tick(), 4);
    // Drawing: every screen refresh.
    const frame = (now: number) => {
      this.draw(now);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  private tick(): void {
    const now = performance.now();
    const s = this.session;
    // Allow catching up after a long pause only when online (offline games just skip the gap).
    const cap = s?.online ? 1 : 0.25;
    const dt = Math.min(cap, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (!s || !s.ready) return;

    if (this.input.consumeMenu('pause')) this.setPaused(!this.pauseMenu.isOpen);
    if (this.input.consumeMenu('devPanel')) this.devPanel.toggle();

    const paused = this.pauseMenu.isOpen && !s.online; // online games never pause
    if (paused) return;
    const juice = this.renderer.juice;
    const v = this.tuning.visuals;
    if (s.online) juice.hitstop = 0;
    // Hit-stop: a heavy hit freezes the game for a split second.
    if (juice.hitstop > 0) {
      juice.hitstop -= dt;
      return;
    }
    s.handleMenuKeys();
    const tickTime = 1 / this.tuning.world.tickRate;
    const slow = s.online ? s.speed : juice.koAge < v.koSlowTime ? v.koSlowSpeed : juice.parryAge < v.parrySlowTime ? v.parrySlowSpeed : 1; // a knock-out or a parry plays in slow motion
    this.accumulator += dt * slow;
    while (this.accumulator >= tickTime) {
      s.step();
      this.accumulator -= tickTime;
    }
  }

  private draw(now: number): void {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const s = this.session;
    this.netOverlay.update(!!s?.online && s.ready);
    if (!s || !s.ready) {
      // Menus: also let the dev panel key work here.
      if (this.input.consumeMenu('devPanel')) this.devPanel.toggle();
      this.input.consumeMenu('pause');
      if (this.online && this.charSelect.isOpen) this.charSelect.setNote(`${Math.round(NET_STATS.pingMs)} ms, ${pingWord(NET_STATS.pingMs)}`);
      this.renderer.drawMenuBackground();
      setSong('menu');
      return;
    }
    const paused = this.pauseMenu.isOpen && !s.online;
    setSong(paused ? 'menu' : 'fight');
    const tickTime = 1 / this.tuning.world.tickRate;
    const rs = s.renderState(paused ? 1 : Math.min(1, this.accumulator / tickTime));
    this.renderer.render(rs.world, s.numbers, rs.prev, rs.alpha, paused ? 0 : dt, s.localView(), s.hud(), this.pauseMenu.isOpen || this.matchOverMenu.isOpen ? null : this.input.crosshair());

    // Match finished: show the end screen (once the K.O. has sunk in).
    if (s.matchOver && this.renderer.juice.koAge > 2 && !this.matchOverMenu.isOpen) {
      const m = rs.world.match!;
      const winner = rs.world.fighters.find((f) => f.side === m.matchWinner);
      const reason = (s as { endReason?: string | null }).endReason;
      const won = m.matchWinner === s.player.side;
      const run = s instanceof BotMatchSession ? s.run : null;
      if (run) {
        const trophy = recordFight(run, won);
        const left = gauntletOrder(run.classId).length - run.stage;
        const name = BOT_DIFFICULTIES.find((d) => d.id === run.difficulty)!.name;
        const prize = trophy ? { image: TROPHY_FILE(run.difficulty), text: `${getClass(run.classId)?.name} ${name} trophy${trophy === 'flawless' ? ' ★ flawless' : ''}` } : null;
        this.matchOverMenu.show(won, winner?.classId ?? '', this.renderer.juice.stats, trophy ? 'Gauntlet cleared!' : `${left} to go`, trophy ? 'See trophies' : won ? 'Next fight' : 'Try again', prize);
        return;
      }
      this.matchOverMenu.show(won, winner?.classId ?? '', this.renderer.juice.stats, reason ? `${reason}.` : '');
    }
  }
}

/** What a ping means in plain words. */
function pingWord(ms: number): string {
  return ms < 50 ? 'great connection' : ms < 100 ? 'good connection' : ms < 160 ? 'okay connection' : 'far away';
}

/** Like setInterval, but it keeps its pace while the window is in the background (browsers slow normal timers down there). */
function steadyTimer(fn: () => void, ms: number): void {
  try {
    const worker = new Worker(URL.createObjectURL(new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' })));
    worker.onmessage = fn;
  } catch {
    window.setInterval(fn, ms);
  }
}
