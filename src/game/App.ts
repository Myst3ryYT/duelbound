/**
 * The App: which screen is showing, which session is running, and the main loop.
 *
 *   Main menu -> Ranked     -> (log in) -> find a duel (fight bots meanwhile) -> character select -> online match
 *             -> Host Match  -> (friend joins) -> character select -> online match
 *             -> Join Match  -> character select -> online match
 *             -> Play vs Bot -> character select (+ bot class, difficulty) -> bot match
 *             -> Gauntlet    -> who to beat -> a bot match -> back to who's left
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
import { CLASS_ORDER } from '../sim/classes/registry.ts';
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
import { beatenOn, recordWin, type GauntletFight } from './gauntlet.ts';
import { BUILD, OnlineGame, type OnlineUi } from './OnlineGame.ts';
import { RankedGame } from './RankedGame.ts';
import { Matchmaker, type Result } from '../net/matchmaker.ts';
import { profile, refreshProfile, setDp } from '../net/account.ts';
import { rankOf } from '../config/ranks.ts';
import { AccountScreen, QueuePill, RankedScreen } from '../ui/rankedScreens.ts';
import { playSound } from '../audio/sfx.ts';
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
  private matchmaker = new Matchmaker(BUILD);
  private queuePill: QueuePill;
  private rankedScreen: RankedScreen;
  private accountScreen: AccountScreen;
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
    this.queuePill = new QueuePill(uiRoot, { stop: () => this.matchmaker.cancel(), bot: () => this.startBotMatch(this.lastClass, 'random', this.lastBot.difficulty) });
    this.rankedScreen = new RankedScreen(uiRoot, { find: () => this.findDuel(), back: () => this.toMenu() });
    this.accountScreen = new AccountScreen(uiRoot, () => this.toMenu());
    this.matchmaker.onMatch = (m) => this.startRanked(m);
    this.matchmaker.onDenied = (why) => this.showOnly(() => this.accountScreen.open(() => this.openRanked(), why));
    this.mainMenu = new MainMenu(uiRoot, {
      ranked: () => this.openRanked(),
      account: () => this.showOnly(() => this.accountScreen.open(() => this.toMenu())),
      host: () => void this.hostMatch(),
      join: () => this.showOnly(() => this.joinScreen.open()),
      bot: () => this.chooseForBot(),
      gauntlet: () => this.openGauntlet(),
      training: () => this.chooseForTraining(),
    });
    this.gauntlet = new GauntletScreen(uiRoot, { start: (classId, fight) => this.startGauntlet(classId, fight), back: () => this.toMenu() });
    this.hostScreen = new HostScreen(uiRoot, () => this.toMenu());
    this.joinScreen = new JoinScreen(uiRoot, { join: (code) => void this.joinMatch(code), back: () => this.toMenu() });
    this.charSelect = new CharacterSelect(uiRoot, keybinds);
    this.messageScreen = new MessageScreen(uiRoot);
    this.pauseMenu = new PauseMenu(uiRoot, {
      onResume: () => this.setPaused(false),
      onLeave: () => (this.gauntletFight ? this.openGauntlet() : this.toMenu()),
    });
    this.matchOverMenu = new MatchOverMenu(uiRoot, {
      onRematch: () => (this.online ? this.rematch() : void matchBreak().then(() => this.rematch())),
      onLeave: () => void matchBreak().then(() => (this.gauntletFight ? this.openGauntlet() : this.toMenu())),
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
    this.showAccount();
    void refreshProfile().then(() => this.showAccount());

    this.startLoop();
  }

  // --------------------------------------------------------------- screens ----

  /** Hide every menu screen, then run `show` to open one. */
  private showOnly(show?: () => void): void {
    for (const s of [this.mainMenu, this.gauntlet, this.rankedScreen, this.accountScreen, this.hostScreen, this.joinScreen, this.charSelect, this.messageScreen]) s.hide();
    this.matchOverMenu.hide();
    this.pauseMenu.setOpen(false);
    show?.();
  }

  /** Back to the main menu, leaving any online game. */
  private toMenu(): void {
    this.online?.leave();
    this.setOnline(null);
    this.setSession(null);
    this.showAccount();
    this.showOnly(() => this.mainMenu.show());
  }

  private showAccount(): void {
    const me = profile();
    this.mainMenu.setAccount(me ? `${me.name}, ${rankOf(me.dp).name}` : 'Log in');
  }

  private setOnline(g: OnlineGame | null): void {
    if (this.online instanceof RankedGame) this.matchmaker.finish();
    if (g && !(g instanceof RankedGame)) this.matchmaker.cancel();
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
    const forfeit = this.online instanceof RankedGame && !this.session?.matchOver;
    this.pauseMenu.setOpen(p, forfeit ? 'Give up (counts as a loss)' : 'Leave match');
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
    this.showOnly();
    this.setSession(new BotMatchSession(this.tuning, this.keybinds, this.input, this.renderer, playerClass, bot, difficulty));
  }

  private openGauntlet(): void {
    this.setSession(null);
    this.showOnly(() => this.gauntlet.open(this.lastClass, this.lastBot.difficulty));
  }

  private startGauntlet(classId: string, fight: GauntletFight): void {
    this.lastClass = classId;
    this.lastBot = { ...this.lastBot, difficulty: fight.difficulty };
    this.showOnly();
    this.setSession(new BotMatchSession(this.tuning, this.keybinds, this.input, this.renderer, classId, fight.enemy, fight.difficulty, fight));
  }

  /** The gauntlet fight being played, if any. */
  private get gauntletFight(): GauntletFight | null {
    return this.session instanceof BotMatchSession ? this.session.gauntlet : null;
  }

  private rematch(): void {
    if (this.online instanceof RankedGame) {
      // Ranked: on to the next opponent.
      this.online.leave();
      this.setOnline(null);
      this.setSession(null);
      this.openRanked();
      this.findDuel();
      return;
    }
    if (this.online) {
      this.online.rematch();
      return;
    }
    // Back to character select (with the last picks already selected), like online.
    if (this.session instanceof BotMatchSession) {
      const { gauntlet, playerClass } = this.session;
      if (gauntlet) {
        // Won: see who's left. Lost: straight back in.
        if (this.session.world.match?.matchWinner === this.session.player.side) this.openGauntlet();
        else this.startGauntlet(playerClass, gauntlet);
        return;
      }
      this.setSession(null);
      this.chooseForBot();
    }
  }

  // ---------------------------------------------------------------- ranked ----

  private openRanked(): void {
    if (!profile()) return this.showOnly(() => this.accountScreen.open(() => this.openRanked(), 'Ranked needs an account, so your points can be kept.'));
    this.showOnly(() => this.rankedScreen.open());
    void refreshProfile().then(() => (profile() ? this.rankedScreen.refresh() : this.rankedScreen.isOpen && this.openRanked()));
  }

  private findDuel(): void {
    if (!this.matchmaker.queueing) this.matchmaker.queue();
  }

  /** The server found someone. */
  private startRanked(m: Parameters<Matchmaker['onMatch']>[0]): void {
    this.online?.leave();
    this.setOnline(null);
    this.setSession(null);
    playSound('fight_start');
    this.showOnly(() => this.messageScreen.open('Opponent found', `${m.them.name}, ${rankOf(m.them.dp ?? 0).name} (${m.them.dp} DP). Connecting...`, null));
    const me = profile();
    const game = new RankedGame({ ...this.deps(), me: { name: me?.name ?? 'Guest', dp: me?.dp ?? null } }, this.matchmaker, m);
    game.onResult = (r) => this.showResult(r);
    this.setOnline(game);
  }

  private showResult(r: Result): void {
    setDp(r.dp);
    if (!this.matchOverMenu.isOpen) return;
    this.matchOverMenu.setDp(`${r.change ? `${r.change > 0 ? '+' : ''}${r.change} DP` : 'No change'}: ${rankOf(r.dp).name} ${r.dp}`);
    if (r.why) this.matchOverMenu.setStatus(`${r.why}.`);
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
            if (this.online?.phase === 'waiting' && !(this.online instanceof RankedGame)) this.onlineUi().showWaiting(this.online.code);
            else if (this.online instanceof RankedGame) {
              this.setOnline(null);
              this.openRanked();
            } else this.toMenu();
          }),
        );
      },
    };
  }

  private deps() {
    return { tuning: this.tuning, keybinds: this.keybinds, input: this.input, renderer: this.renderer, ui: this.onlineUi(), me: { name: profile()?.name ?? 'Guest', dp: profile()?.dp ?? null } };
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
    const { since, searching } = this.matchmaker;
    this.queuePill.update(since === null ? null : now / 1000 - since, searching, !!s && !this.matchOverMenu.isOpen);
    if (!s || !s.ready) {
      // Menus: also let the dev panel key work here.
      if (this.input.consumeMenu('devPanel')) this.devPanel.toggle();
      this.input.consumeMenu('pause');
      if (this.online && this.charSelect.isOpen) this.charSelect.setNote(`${this.online instanceof RankedGame ? `${this.online.pickLeft} s left. ` : ''}${Math.round(NET_STATS.pingMs)} ms, ${pingWord(NET_STATS.pingMs)}`);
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
      const fight = this.gauntletFight;
      if (fight) {
        const flawless = m.wins[1 - s.player.side] === 0;
        const trophy = won ? recordWin(fight, flawless) : null;
        const left = CLASS_ORDER.length - beatenOn(fight.difficulty).length;
        const name = BOT_DIFFICULTIES.find((d) => d.id === fight.difficulty)!.name;
        const prize = trophy ? { image: TROPHY_FILE(fight.difficulty), text: `${name} trophy${trophy === 'flawless' ? ' ★ flawless' : ''}` } : null;
        const status = `${won && flawless ? '★ No rounds lost. ' : ''}${name}: ${left ? `${left} to go` : 'everyone beaten'}`;
        this.matchOverMenu.show(won, winner?.classId ?? '', this.renderer.juice.stats, status, won ? 'Next fight' : 'Try again', prize, 'Back to the gauntlet');
        return;
      }
      const ranked = this.online instanceof RankedGame ? this.online : null;
      this.matchOverMenu.show(won, winner?.classId ?? '', this.renderer.juice.stats, reason ? `${reason}.` : '', ranked ? 'Next duel' : 'Rematch');
      if (ranked?.result) this.showResult(ranked.result);
      else if (ranked) this.matchOverMenu.setDp('Counting points...');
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
