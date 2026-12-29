/**
 * The App: which screen is showing, which session is running, and the main loop.
 *
 *   Main menu -> Ranked     -> (log in) -> find a duel (fight bots meanwhile) -> character select -> online match
 *             -> Friendly match -> 1v1 or 2v2 -> friends (invited, or with a code) and bots -> character select -> match
 *             -> Gauntlet    -> who to beat -> a bot match -> back to who's left
 *             -> Training    -> character select -> training
 *             -> Shop <-> Locker, Achievements (and how to earn coins), Settings, How to play
 *   Top right: the player icon, with the friends panel behind it (Account, invites)
 *             -> Test lab, Admin panel (admins only) -> any rules you like, in a friendly match or against the dummy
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
import { BOT_DIFFICULTIES, type BotDifficulty, type BotSetup } from '../sim/bot.ts';
import { PauseMenu } from '../ui/pauseMenu.ts';
import { setupUiFeel } from '../ui/uiFeel.ts';
import { GauntletScreen, TROPHY_FILE } from '../ui/gauntletScreen.ts';
import { DevPanel } from '../ui/devPanel.ts';
import { NetOverlay } from '../ui/netOverlay.ts';
import { MatchOverMenu } from '../ui/matchOverMenu.ts';
import type { CardInfo } from '../render/card.ts';
import { MainMenu, MessageScreen } from '../ui/menus.ts';
import { CharacterSelect } from '../ui/characterSelect.ts';
import { FriendsPanel } from '../ui/friendsPanel.ts';
import { FriendlyScreen } from '../ui/friendlyScreen.ts';
import { RulesScreen } from '../ui/rulesScreen.ts';
import { AdminScreen } from '../ui/adminScreen.ts';
import { LockerScreen, ShopScreen } from '../ui/shopScreen.ts';
import { SettingsScreen } from '../ui/settingsScreen.ts';
import { HelpScreen } from '../ui/helpScreen.ts';
import { Toasts } from '../ui/toasts.ts';
import { MenuFx } from '../ui/menuFx.ts';
import type { Screen } from '../ui/screen.ts';
import { applyRules, cleanRules, ruleWords, type Rules } from '../config/rules.ts';
import { deepAssignNumbers } from '../dev/tuningFile.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';
import { clearRoomFromUrl, copyText, roomFromUrl, shareLink } from '../platform/url.ts';
import type { Session } from './Session.ts';
import { TrainingSession } from './TrainingSession.ts';
import { BotMatchSession } from './BotMatchSession.ts';
import { Feats } from './feats.ts';
import { ACHIEVEMENTS } from '../config/achievements.ts';
import type { News } from '../config/coins.ts';
import { AchievementsScreen, doneIds } from '../ui/achievementsScreen.ts';
import { addStats, beatenOn, onProgress, recordWin, winCount, type GauntletFight } from './gauntlet.ts';
import { HostRoom } from '../platform/peer.ts';
import { BUILD, OnlineGame, type OnlineUi } from './OnlineGame.ts';
import { TeamGame, type TeamUi } from './TeamGame.ts';
import { joinRoom } from './joinRoom.ts';
import { RankedGame } from './RankedGame.ts';
import { Matchmaker, type Result } from '../net/matchmaker.ts';
import { changeFriend, friends, isAdmin, onProfile, profile, refreshProfile } from '../net/account.ts';
import { tierOf } from '../config/ranks.ts';
import { AccountScreen, QueuePill, RankedScreen } from '../ui/rankedScreens.ts';
import { playSound } from '../audio/sfx.ts';
import { NET_STATS } from '../net/netDebug.ts';
import { Chat } from '../ui/chat.ts';
import { LessonBox } from '../ui/lessonBox.ts';
import { Meter } from '../ui/meter.ts';
import { RoundPick } from '../ui/roundPick.ts';
import { OnlineSession } from './OnlineSession.ts';
import { NewsScreen } from '../ui/newsScreen.ts';
import { ReportBox } from '../ui/reportBox.ts';
import { TutorialSession } from './TutorialSession.ts';
import { warnTouchDevice } from '../platform/device.ts';
import { isOutdated, watchForUpdates } from '../platform/update.ts';
import { matchBreak } from '../platform/breaks.ts';
import { COMFORT, onEscapedFullscreen, setComfort } from '../platform/comfort.ts';

export class App {
  private session: Session | null = null;
  private online: OnlineGame | TeamGame | null = null;
  private teams = false; // friendly matches: 2v2
  private lastClass = CLASS_ORDER[0];
  private rival: BotSetup | null = null; // friendly 1v1: the bot we're up against
  private gauntletSkill: BotDifficulty = 'normal';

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
  private friendly: FriendlyScreen;
  private rulesScreen: RulesScreen;
  private adminScreen: AdminScreen;
  private shopScreen: ShopScreen;
  private lockerScreen: LockerScreen;
  private achievements: AchievementsScreen;
  private friendsPanel: FriendsPanel;
  private settingsScreen: SettingsScreen;
  private helpScreen: HelpScreen;
  private charSelect: CharacterSelect;
  private messageScreen: MessageScreen;
  private screens: Screen[];
  private toasts: Toasts;
  private newsScreen: NewsScreen;
  private reportBox: ReportBox;
  private lessonBox: LessonBox;
  private meter: Meter;
  private roundPick: RoundPick;

  /** The rules for friendly matches (always normal when a room opens) and the test lab (which remembers its own). See config/rules.ts. */
  private rules: Rules = {};
  /** In the test lab: training uses those rules too. */
  private lab = false;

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
    this.queuePill = new QueuePill(uiRoot, { stop: () => this.matchmaker.cancel(), bot: () => this.quickBot(this.lastClass, 'normal') });
    this.rankedScreen = new RankedScreen(uiRoot, { find: () => this.findDuel(), back: () => this.toMenu(), report: (name) => this.reportBox.player(name, []) });
    this.accountScreen = new AccountScreen(uiRoot, () => this.toMenu());
    this.matchmaker.onMatch = (m) => {
      if (document.hidden) document.title = '(!) Opponent found';
      this.startRanked(m);
    };
    document.addEventListener('visibilitychange', () => !document.hidden && (document.title = 'Duelbound'));
    // Closing the window in the middle of a ranked match: ask first.
    window.addEventListener('beforeunload', (e) => this.online instanceof RankedGame && !this.session?.matchOver && e.preventDefault());
    this.toasts = new Toasts(uiRoot);
    this.matchmaker.onDenied = (why, lost) => {
      if (lost) this.showOnly(() => this.accountScreen.open(() => this.openRanked(), why));
      else this.toasts.show('denied', 'Offline', `${why}. Friends can't see you here.`, [{ label: 'Play here', go: () => this.matchmaker.online(!!profile()) }], 12);
    };
    this.matchmaker.onFriends = () => this.friendsChanged();
    this.matchmaker.onProfile = () => void refreshProfile();
    this.matchmaker.onLocked = (s) => {
      this.toasts.show('locked', 'Not yet', `You left too many matches. Ranked is open to you again in ${Math.ceil(s / 60)} min.`);
      void refreshProfile().then(() => this.rankedScreen.isOpen && this.rankedScreen.refresh());
    };
    this.matchmaker.onNotice = (text) => this.toasts.show('notice', 'Message from Duelbound', text, [], 15);
    this.matchmaker.onInvite = (i) => {
      if (this.online && this.online.phase !== 'waiting') return; // (they're playing someone else)
      playSound('fight_start');
      this.toasts.show(`invite ${i.from.name}`, i.team ? `${i.from.name} wants you for a 2v2` : `${i.from.name} wants to duel`, `${tierOf(i.from.dp ?? 0).name}, friendly ${i.team ? '2v2' : 'match'}`, [{ label: 'Join', go: () => void this.joinMatch(i.code) }, { label: 'Not now', go: () => {} }], 45);
    };
    this.matchmaker.onUninvite = (name) => this.toasts.hide(`invite ${name}`);
    this.mainMenu = new MainMenu(uiRoot, {
      ranked: () => this.openRanked(),
      friendly: () => void this.openFriendly(),
      shop: () => this.openShop(),
      locker: () => this.openLocker(),
      achievements: () => this.openAchievements(),
      settings: () => this.showOnly(() => this.settingsScreen.show()),
      help: () => this.showOnly(() => this.helpScreen.show()),
      purse: () => (profile() ? this.openAchievements() : this.showOnly(() => this.accountScreen.open(() => this.toMenu()))),
      news: () => this.showOnly(() => this.newsScreen.show()),
      bug: () => this.reportBox.bug(),
      admin: () => this.showOnly(() => this.adminScreen.open()),
      lab: () => this.openLab(),
      gauntlet: () => this.openGauntlet(),
      training: () => this.chooseForTraining(),
    });
    this.gauntlet = new GauntletScreen(uiRoot, { start: (classId, fight) => this.startGauntlet(classId, fight), back: () => this.toMenu() });
    this.friendly = new FriendlyScreen(uiRoot, {
      friends: () => this.friendsPanel.open(true),
      join: (code) => void this.joinMatch(code),
      rules: () => this.editRules(() => this.friendly.show()),
      normalRules: () => this.setRules({}),
      back: () => this.toMenu(),
      copy: copyText,
      mode: (teams) => this.setTeams(teams),
      sit: (seat) => this.team?.sit(seat),
      bot: (seat, bot) => (this.teams ? this.team?.setBot(seat, bot) : this.setRival(bot)),
      remove: (seat) => (this.teams ? this.team?.remove(seat) : this.setRival(null)),
      mix: () => this.team?.mix(),
      start: () => (this.teams ? this.team?.toPick() : this.chooseForBot()),
    });
    this.rulesScreen = new RulesScreen(uiRoot, () => this.devPanel.toggle());
    this.adminScreen = new AdminScreen(uiRoot, { lab: () => this.openLab(), numbers: () => this.devPanel.toggle(), back: () => this.toMenu() });
    this.shopScreen = new ShopScreen(uiRoot, { login: () => this.showOnly(() => this.accountScreen.open(() => this.openShop())), back: () => this.toMenu(), other: () => this.openLocker(), earn: () => this.openAchievements() });
    this.lockerScreen = new LockerScreen(uiRoot, { login: () => this.showOnly(() => this.accountScreen.open(() => this.openLocker())), back: () => this.toMenu(), other: () => this.openShop(), earn: () => this.openAchievements() });
    this.achievements = new AchievementsScreen(uiRoot, { back: () => this.toMenu(), shop: () => this.openShop(), login: () => this.showOnly(() => this.accountScreen.open(() => this.openAchievements())) });
    this.friendsPanel = new FriendsPanel(uiRoot, {
      invite: (name) => void this.inviteFriend(name),
      account: () => this.leaveRoom(() => this.accountScreen.open(() => this.toMenu())),
      locker: () => this.leaveRoom(() => this.lockerScreen.open(this.lastClass)),
    });
    this.settingsScreen = new SettingsScreen(uiRoot, keybinds, () => {
      if (!this.session) return this.toMenu();
      this.settingsScreen.hide(); // back to the pause menu underneath
    });
    this.helpScreen = new HelpScreen(uiRoot, keybinds, { back: () => this.toMenu(), tutorial: () => this.startTutorial() });
    this.newsScreen = new NewsScreen(uiRoot, () => this.toMenu());
    this.lessonBox = new LessonBox(uiRoot, { skip: () => this.tutorial?.skip(), stop: () => this.toMenu() });
    this.meter = new Meter(uiRoot);
    this.roundPick = new RoundPick(uiRoot);
    this.charSelect = new CharacterSelect(uiRoot, keybinds);
    this.messageScreen = new MessageScreen(uiRoot);
    this.pauseMenu = new PauseMenu(uiRoot, keybinds, {
      onResume: () => this.setPaused(false),
      onRestart: () => this.restart(),
      onSettings: () => this.settingsScreen.show(true),
      onLeave: () => (this.gauntletFight ? this.openGauntlet() : this.toMenu()),
    });
    this.matchOverMenu = new MatchOverMenu(uiRoot, {
      onRematch: () => (this.online ? this.rematch() : void matchBreak().then(() => this.rematch())),
      onLeave: () => void matchBreak().then(() => (this.gauntletFight ? this.openGauntlet() : this.toMenu())),
      onFriend: () => void this.befriend(this.duel?.rival.name ?? ''),
      onReport: () => this.reportBox.player(this.duel?.rival.name ?? '', this.chat.heard),
    });
    this.reportBox = new ReportBox(uiRoot, BUILD);
    this.devPanel = new DevPanel(uiRoot, tuning, tuningSource, {
      damageOpponent: (n) => this.session?.damageOpponent(n),
      damageSelf: (n) => this.session?.damageSelf(n),
      healAll: () => this.session?.healAll(),
    });

    this.screens = [this.mainMenu, this.gauntlet, this.rankedScreen, this.accountScreen, this.friendly, this.rulesScreen, this.adminScreen, this.shopScreen, this.lockerScreen, this.achievements, this.settingsScreen, this.helpScreen, this.charSelect, this.messageScreen, this.newsScreen];
    new MenuFx(uiRoot);
    if (COMFORT.calm) setComfort({});

    onProfile(() => this.profileChanged());
    onProgress(() => this.newAchievements());
    this.profileChanged();

    // Opened from a shared link? Go straight to joining that room.
    const code = roomFromUrl();
    clearRoomFromUrl();
    if (code) void this.joinMatch(code);
    else {
      this.showOnly(() => this.mainMenu.show());
      this.welcome();
    }
    void refreshProfile();
    warnTouchDevice(uiRoot);
    watchForUpdates(() => this.outdated());

    this.startLoop();
  }

  // --------------------------------------------------------------- screens ----

  /** Hide every menu screen, then run `show` to open one. */
  private showOnly(show?: () => void): void {
    for (const s of this.screens) s.hide();
    this.matchOverMenu.hide();
    this.pauseMenu.close();
    this.friendsPanel.open(false);
    show?.();
  }

  // ------------------------------------------------- tutorial, new versions ----

  /** The very first time: offer the tutorial. (Not to people who have played before there was one.) */
  private welcome(): void {
    if (loadSetting('welcomed', false)) return;
    saveSetting('welcomed', true);
    if (loadSetting('token', '') || winCount() || Object.keys(loadSetting<object>('stats', {})).length) return;
    this.showOnly(() =>
      this.messageScreen.open('Welcome to Duelbound', `One on one, best of three. Want to learn the buttons first? It's quick, and you can stop whenever you like.`, () => this.startTutorial(), 'Play the tutorial', { label: "I'll figure it out", go: () => this.toMenu() }),
    );
  }

  private get tutorial(): TutorialSession | null {
    return this.session instanceof TutorialSession ? this.session : null;
  }

  private startTutorial(): void {
    this.lab = false;
    this.showOnly();
    const s = new TutorialSession(this.tuning, this.keybinds, this.input, this.renderer);
    s.onDone = () => {
      if (!s.skipped) addStats({ lesson: 1 });
      this.setSession(null);
      this.showOnly(() =>
        this.messageScreen.open("That's everything", 'Every fighter has their own five moves, and everyone can kick. Try one out against an easy bot, or look at who else there is.', () => this.quickBot('sheriff', 'easy'), 'Fight an easy bot', { label: 'Main menu', go: () => this.toMenu() }),
      );
    };
    this.setSession(s);
  }

  /** There's a newer version on the site: say so, and don't look for opponents with this one. */
  private outdated(): void {
    this.matchmaker.cancel();
    this.toasts.show('update', 'New version', 'Duelbound was updated. Reload to keep playing with everyone else.', [{ label: 'Reload', go: () => window.location.reload() }, { label: 'Later', go: () => {} }], 60);
  }

  private async befriend(name: string): Promise<void> {
    this.matchOverMenu.setThem(false, this.online instanceof RankedGame);
    try {
      const l = await changeFriend({ add: name });
      this.friendsPanel.setList(l);
      this.toasts.show('friend', 'Friends', l.friends.some((f) => f.name === name) ? `You and ${name} are friends.` : `Asked ${name}.`);
    } catch (err) {
      this.toasts.show('friend', 'Friends', (err as Error).message);
    }
  }

  // --------------------------------------------------------------- shop etc. ----

  private openShop(): void {
    this.showOnly(() => this.shopScreen.open(this.lastClass));
  }
  private openLocker(): void {
    this.showOnly(() => this.lockerScreen.open(this.lastClass));
  }

  private openAchievements(): void {
    this.showOnly(() => this.achievements.open());
  }

  /** Back to the main menu, leaving any online game. */
  private toMenu(): void {
    this.online?.leave();
    this.setOnline(null);
    this.setSession(null);
    this.lab = false;
    this.showOnly(() => this.mainMenu.show());
  }

  private news: News[] = []; // waiting to be shown
  private nextNews = 0;
  /** Coins and achievements: one after the other, and never in the middle of a fight. */
  private showNews(now: number): void {
    if (!this.news.length || now < this.nextNews || (this.session && !this.session.matchOver && !(this.session instanceof TrainingSession))) return;
    this.nextNews = now + 700;
    if (this.news.length > 5) {
      // Lots at once (the first time someone logs in): just the sum.
      const coins = this.news.reduce((n, x) => n + x.coins, 0);
      this.news = [{ kind: 'coins', title: `${this.news.length} rewards`, text: 'For everything you had already done. See Achievements.', coins }];
    }
    this.toasts.earned(this.news.shift()!);
  }

  /** Not logged in: nobody pays, but say so when one is done. (Logged in, the server's news has it.) */
  private newAchievements(): void {
    const seen = new Set(loadSetting<string[]>('achievements', []));
    const done = doneIds();
    if (!profile()) for (const a of ACHIEVEMENTS) if (done.has(a.id) && !seen.has(a.id)) this.news.push({ kind: 'achievement', title: a.name, text: `${a.about} Log in to collect ${a.coins} coins.`, coins: 0 });
    saveSetting('achievements', [...done]);
  }

  /** Someone logged in or out, or has more coins, or became admin. */
  private profileChanged(): void {
    const me = profile();
    if (me) this.news.push(...me.news.splice(0));
    if (this.achievements.isOpen) this.achievements.refresh();
    this.matchmaker.online(!!me);
    this.mainMenu.refresh();
    this.friendsPanel.refresh(this.lastClass);
    this.friendsChanged();
    if (me && me.season > loadSetting('season', me.season)) this.toasts.show('season', `Season ${me.season}`, 'A new ranked season has begun. Everyone does their placements again.', [], 15);
    if (me) saveSetting('season', me.season);
    if (!this.mayTune && this.devPanel) this.devPanel.lock();
  }

  private friendsChanged(): void {
    if (this.matchmaker.connected) this.toasts.hide('denied');
    if (!profile()) return;
    void friends()
      .then((l) => this.friendsPanel.setList(l))
      .catch(() => {});
  }

  /** The panel with every number in the game: for admins (and while developing). */
  private get mayTune(): boolean {
    return import.meta.env.DEV || isAdmin();
  }
  private devPanelKey(): void {
    if (this.input.consumeMenu('devPanel') && this.mayTune) this.devPanel.toggle();
  }

  /** The online game, if it's a 2v2... */
  private get team(): TeamGame | null {
    return this.online instanceof TeamGame ? this.online : null;
  }
  /** ...or one against one. */
  private get duel(): OnlineGame | null {
    return this.online instanceof OnlineGame ? this.online : null;
  }

  private setOnline(g: OnlineGame | TeamGame | null): void {
    if (this.online instanceof RankedGame) this.matchmaker.finish();
    if (!g && this.online) {
      this.matchmaker.uninvite();
      this.friendsPanel.forgetInvites();
    }
    this.online = g;
    if (!g) this.chat.open(null);
  }

  private setSession(s: Session | null): void {
    this.session?.dispose();
    this.session = s;
    if (s && !this.lab && s.numbers === this.tuning && (s instanceof BotMatchSession || this.online instanceof RankedGame)) s.feats = new Feats(s.numbers, s instanceof BotMatchSession && s.difficulty === 'insane');
    const mine = profile()?.look ?? {};
    const theirs = this.duel?.rival.look ?? {};
    const looks = this.team?.looks;
    this.renderer.looks = Object.fromEntries((s?.world.fighters ?? []).map((f, i) => [f.id, looks ? looks[i] : f.id === s!.player.id ? mine : theirs]));
    this.renderer.intro = s && this.online instanceof RankedGame ? { me: this.cardOf(true), them: this.cardOf(false), stakes: this.online.stakes } : null;
    if (!s) this.labRules(false);
    this.input.releaseAll();
    this.accumulator = 0;
  }

  /** Our card, or our opponent's. Without a favourite of their own it shows the fighter they're playing. */
  private cardOf(mine: boolean): CardInfo {
    const s = this.session!;
    const me = profile();
    if (mine) return { name: me?.name ?? 'You', dp: me?.dp ?? null, look: me?.look, face: s.player.classId };
    const foe = s.world.fighters.find((f) => f.side !== s.player.side)!;
    const rival = this.duel?.rival;
    return { name: rival?.name ?? getClass(foe.classId)?.name ?? '', dp: rival?.dp ?? null, look: rival?.look, face: foe.classId };
  }
  /** The winning side's cards. */
  private winners(won: boolean): CardInfo[] {
    const { fighters } = this.session!.world;
    const side = won ? this.session!.player.side : 1 - this.session!.player.side;
    if (fighters.length <= 2) return [this.cardOf(won)];
    return fighters.flatMap((f, i) => (f.side === side ? [{ name: f.name, dp: null, look: this.team?.looks[i], face: f.classId }] : []));
  }

  private setPaused(p: boolean): void {
    const forfeit = this.online instanceof RankedGame && !this.session?.matchOver;
    const s = this.session;
    if (!p || !s) this.pauseMenu.close();
    else
      this.pauseMenu.open(s.player.classId, {
        leave: forfeit ? 'Give up (counts as a loss)' : this.tutorial ? 'End the tutorial' : s instanceof TrainingSession ? 'Leave training' : this.gauntletFight ? 'Back to the gauntlet' : 'Leave match',
        restart: s instanceof BotMatchSession,
        online: s.online,
        form: s.player.vars.animal,
      });
    this.input.releaseAll();
  }

  /** From the pause menu: the same bot match again, from the start. */
  private restart(): void {
    const s = this.session;
    if (!(s instanceof BotMatchSession)) return;
    if (s.gauntlet) this.startGauntlet(s.playerClass, s.gauntlet);
    else this.startBotMatch(s.playerClass, { skill: s.difficulty, plays: s.botClass }, s.numbers);
  }

  // ---------------------------------------------------- rules and test lab ----

  private setRules(rules: Rules): void {
    this.rules = rules;
    if (this.lab) saveSetting('rules', rules);
    if (this.online?.hosting) this.online.setRules(rules);
    this.friendly.setRules(ruleWords(rules)); // (or our own room would still say "Normal")
  }

  /** Change the rules, then go back to where we were. (A guest can only look.) */
  private editRules(back: () => void): void {
    const guest = !!this.online && !this.online.hosting;
    this.showOnly(() => this.rulesScreen.open('Match rules', guest ? this.online!.rules : this.rules, guest ? null : (r) => this.setRules(r), [{ label: 'Done', go: () => this.showOnly(back) }], this.mayTune, () => this.showOnly(back)));
    this.friendly.setRules(ruleWords(guest ? this.online!.rules : this.rules), !guest);
  }

  /** Admins: try any rules, against the dummy or in a friendly match. */
  private openLab(): void {
    if (!this.lab) this.rules = cleanRules(loadSetting('rules', {}));
    this.lab = true;
    this.showOnly(() =>
      this.rulesScreen.open('Test lab', this.rules, (r) => this.setRules(r), [
        { label: 'Friendly match', go: () => void this.openFriendly() },
        { label: 'Training', go: () => this.chooseForTraining() },
      ], true, () => this.toMenu()),
    );
  }

  /** Test lab: put the rules into the game's own numbers, or take them out again. */
  private labRules(on: boolean): void {
    deepAssignNumbers(this.tuning, nest(this.devPanel.held));
    this.devPanel.held = on && this.lab ? applyRules(this.tuning, this.rules) : {};
    if (this.devPanel.isOpen) this.devPanel.refresh();
  }

  // -------------------------------------------------------- training / bot ----

  /** Choosing a fighter for a game on this computer. `rules` = click on the rules, if they matter here. */
  private chooseFighter(start: (classId: string) => void, back: () => void, rules?: () => void): void {
    this.charSelect.open(this.lastClass, {
      confirm: (classId) => {
        this.lastClass = classId;
        this.showOnly();
        start(classId);
      },
      back,
      rules,
    });
    if (rules) this.charSelect.setRules(this.rules, ruleWords(this.rules), true);
  }

  private chooseForTraining(): void {
    const start = (classId: string) => {
      this.labRules(true);
      this.setSession(new TrainingSession(this.tuning, this.keybinds, this.input, this.renderer, classId));
    };
    this.showOnly(() => (this.lab ? this.chooseFighter(start, () => this.openLab(), () => this.openLab()) : this.chooseFighter(start, () => this.toMenu())));
  }

  /** A friendly match against a bot. Nobody can join any more: the room closes. */
  private chooseForBot(): void {
    const start = (classId: string) => {
      const numbers = structuredClone(this.tuning);
      applyRules(numbers, this.rules);
      this.startBotMatch(classId, this.rival ?? { skill: 'normal', plays: 'random' }, ruleWords(this.rules).length ? numbers : this.tuning);
    };
    const choose = () => this.chooseFighter(start, () => void this.openFriendly(true), () => this.editRules(choose));
    this.leaveRoom(choose);
  }

  /** Straight into a fight against anyone, with the normal rules. */
  private quickBot(classId: string, skill: BotDifficulty): void {
    this.rules = {};
    this.rival = { skill, plays: 'random' };
    this.startBotMatch(classId, this.rival);
  }

  private startBotMatch(classId: string, bot: BotSetup, numbers: Tuning = this.tuning): void {
    const plays = bot.plays === 'random' ? CLASS_ORDER[Math.floor(Math.random() * CLASS_ORDER.length)] : bot.plays;
    this.showOnly();
    this.setSession(new BotMatchSession(numbers, this.keybinds, this.input, this.renderer, classId, plays, bot.skill));
  }

  private openGauntlet(): void {
    this.setSession(null);
    this.showOnly(() => this.gauntlet.open(this.lastClass, this.gauntletSkill));
  }

  private startGauntlet(classId: string, fight: GauntletFight): void {
    this.lastClass = classId;
    this.gauntletSkill = fight.difficulty;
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
    if (this.matchmaker.queueing) return;
    this.matchmaker.queue();
    void isOutdated().then((yes) => yes && this.outdated());
  }

  /** The server found someone. */
  private startRanked(m: Parameters<Matchmaker['onMatch']>[0]): void {
    this.online?.leave();
    this.setOnline(null);
    this.setSession(null);
    playSound('fight_start');
    this.showOnly(() => this.messageScreen.open('Opponent found', `${m.them.name}, ${tierOf(m.them.dp ?? 0).name}. Connecting...`, null));
    const me = profile();
    const game = new RankedGame({ ...this.deps(), me: { name: me?.name ?? 'Guest', dp: me?.dp ?? null, look: me?.look } }, this.matchmaker, m);
    game.onResult = (r) => this.showResult(r);
    this.setOnline(game);
  }

  private showResult(r: Result): void {
    void refreshProfile(); // (points, coins)
    if (this.matchOverMenu.isOpen) this.matchOverMenu.setResult(r);
  }

  // ---------------------------------------------------------------- online ----

  private onlineUi(): OnlineUi {
    return {
      showWaiting: (code) => {
        this.setSession(null);
        this.chat.open(null);
        if (!this.friendly.isOpen) this.showOnly(() => this.friendly.open(ruleWords(this.rules), false, this.rival));
        this.friendly.setRoom({ code, link: shareLink(code) });
      },
      showLobby: (game, mine, theirs, fresh) => {
        const ranked = game instanceof RankedGame;
        if (fresh || !(this.charSelect.isOpen || this.rulesScreen.isOpen)) {
          this.setSession(null);
          if (!ranked) this.matchmaker.cancel(); // (they found their duel)
          this.rival = null; // (people go before bots)
          if (game.side === 0) this.matchmaker.uninvite();
          if (!this.chat.isOpen) this.chat.open((text) => game.chat(text));
          this.showOnly(() =>
            this.charSelect.open(this.lastClass, {
              change: (classId, ready) => {
                this.lastClass = classId;
                this.online?.pick(classId, ready);
              },
              back: () => this.toMenu(),
              rules: ranked ? undefined : () => this.editRules(() => this.charSelect.show()),
            }),
          );
          if (mine.classId !== this.lastClass) setTimeout(() => this.online?.pick(this.lastClass, false)); // show them our usual fighter
        }
        this.charSelect.setReady(mine.ready);
        this.charSelect.setOpponent(game.rival.name, theirs.classId, theirs.ready);
        if (!ranked) this.charSelect.setRules(game.rules, [...ruleWords(game.rules), ...(game.tweaked ? ["the host's own numbers"] : [])], game.side === 0);
        if (this.rulesScreen.isOpen && game.side === 1) this.editRules(() => this.charSelect.show()); // the host just changed something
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

  private teamUi(): TeamUi {
    return {
      showRoom: (game) => {
        // (someone may be looking at the rules: leave them to it)
        if (!this.friendly.isOpen && !this.rulesScreen.isOpen) {
          this.setSession(null);
          this.showOnly(() => this.friendly.open(ruleWords(game.rules), true));
        }
        if (game.phase !== 'waiting') this.matchmaker.cancel(); // (they found their match)
        if (game.phase === 'waiting') this.chat.open(null);
        else if (!this.chat.isOpen) this.chat.open((text) => game.chat(text));
        this.friendly.setRoom({ code: game.code, link: shareLink(game.code) });
        this.friendly.setSeats(game.room, game.mySeat, game.hosting);
        this.friendly.setRules([...ruleWords(game.rules), ...(game.tweaked ? ["the host's own numbers"] : [])], game.hosting);
      },
      showPick: (game, fresh) => {
        if (fresh || !(this.charSelect.isOpen || this.rulesScreen.isOpen)) {
          this.setSession(null);
          if (game.hosting) this.matchmaker.uninvite();
          this.friendsPanel.forgetInvites();
          this.showOnly(() =>
            this.charSelect.open(this.lastClass, {
              change: (classId, ready) => {
                this.lastClass = classId;
                game.pick(classId, ready);
              },
              back: () => (game.hosting ? game.toRoom() : this.toMenu()),
              rules: () => this.editRules(() => this.charSelect.show()),
            }),
          );
          setTimeout(() => game.pick(this.lastClass, false)); // show them our usual fighter
        }
        const { seats } = game.room;
        const side = (i: number) => i >> 1;
        this.charSelect.setReady(seats[game.mySeat]!.ready);
        this.charSelect.setOthers(seats.flatMap((s, i) => (s && i !== game.mySeat ? [{ ...s, mate: side(i) === side(game.mySeat) }] : [])));
        this.charSelect.setRules(game.rules, [...ruleWords(game.rules), ...(game.tweaked ? ["the host's own numbers"] : [])], game.hosting);
        if (this.rulesScreen.isOpen && !game.hosting) this.editRules(() => this.charSelect.show()); // the host just changed something
      },
      startSession: (s) => {
        this.showOnly();
        this.setSession(s);
      },
      afterMatch: (text) => this.matchOverMenu.setStatus(text),
      chat: (from, text) => this.chat.receive(from, text),
      message: (title, text) => {
        this.setSession(null);
        this.setOnline(null);
        this.showOnly(() => this.messageScreen.open(title, text, () => this.toMenu()));
      },
    };
  }

  private teamDeps() {
    return { ...this.deps(), ui: this.teamUi() };
  }

  /** Friendly screen: 1v1 or 2v2. The room (and its code) stays, unless there's someone in it already. */
  private setTeams(teams: boolean): void {
    if (teams === this.teams) return;
    this.teams = teams;
    const g = this.online;
    const room = g?.phase === 'waiting' ? g.giveRoom() : null;
    if (room) return this.useRoom(room);
    this.leaveRoom(() => this.friendly.open(ruleWords(this.rules), teams, this.rival));
    this.friendly.setRoom(null);
    void this.openRoom();
  }

  /** We're the host of this room now. */
  private useRoom(room: HostRoom): void {
    if (this.teams) {
      const g = new TeamGame(this.teamDeps(), { room });
      this.setOnline(g);
      g.setRules(this.rules);
    } else {
      this.setOnline(OnlineGame.host(this.deps(), this.rules, room));
      if (this.friendly.isOpen) this.friendly.open(ruleWords(this.rules), false, this.rival);
      this.friendly.setRoom({ code: room.code, link: shareLink(room.code) });
    }
  }

  private deps() {
    return { tuning: this.tuning, keybinds: this.keybinds, input: this.input, renderer: this.renderer, ui: this.onlineUi(), me: { name: profile()?.name ?? 'Guest', dp: profile()?.dp ?? null, look: profile()?.look } };
  }

  /** The friendly match screen, with a room of our own. `again` = with the same rules and bot as before. */
  private async openFriendly(again = false): Promise<void> {
    if (!again && !this.lab) this.rules = {}; // (from the test lab: with its rules)
    if (!again) this.rival = null;
    this.lab = false;
    this.teams = false;
    this.setSession(null);
    this.leaveRoom(() => this.friendly.open(ruleWords(this.rules), false, this.rival));
    this.friendly.setRoom(null);
    await this.openRoom();
  }

  /** Friendly 1v1: fight this bot (null = wait for a friend after all). */
  private setRival(bot: BotSetup | null): void {
    this.rival = bot;
    this.friendly.setRival(bot);
  }

  /** From the panel: ask a friend into our room, opening one if there isn't any. */
  private async inviteFriend(name: string): Promise<void> {
    const room = () => (this.friendly.isOpen && (this.online?.hosting || this.team) ? this.online : null); // (a 2v2 guest can ask people in too)
    if (!room()) await this.openFriendly();
    const at = room();
    if (!at) return;
    this.matchmaker.invite(name, at.code, !!this.team);
    this.friendly.setStatus(`Invited ${name}. Waiting for them...`);
  }

  private roomNo = 0; // (so a room that took too long to open can't come back to haunt us)
  private async openRoom(): Promise<void> {
    const no = ++this.roomNo;
    try {
      const room = await HostRoom.create();
      if (no !== this.roomNo || !(this.friendly.isOpen || this.rulesScreen.isOpen)) return room.close(); // (nobody wants to see it any more)
      this.useRoom(room);
    } catch (err) {
      if (no === this.roomNo) this.friendly.setStatus((err as Error).message, true);
    }
  }

  /** Close our room (if any), then show something else. */
  private leaveRoom(show: () => void): void {
    this.roomNo++;
    this.online?.leave();
    this.setOnline(null);
    this.showOnly(show);
  }

  private async joinMatch(code: string): Promise<void> {
    const { teams } = this;
    this.teams = false;
    this.rules = {};
    this.leaveRoom(() => this.friendly.open(ruleWords(this.rules)));
    this.setSession(null);
    this.lab = false;
    this.friendly.setRoom(null);
    this.friendly.setStatus(`Joining ${code.toUpperCase()}...`);
    const no = this.roomNo;
    try {
      const guest = await joinRoom(code, this.deps(), this.teamDeps());
      if (no !== this.roomNo || !(this.friendly.isOpen || this.charSelect.isOpen)) guest.leave(); // backed out meanwhile
      else {
        if (guest.phase === 'closed') return; // (it's over already, and it said why)
        this.setOnline(guest);
        if (guest instanceof TeamGame) this.teamUi().showRoom(guest);
      }
    } catch (err) {
      if (no !== this.roomNo || !this.friendly.isOpen) return;
      this.toasts.show('join', "Couldn't join", (err as Error).message);
      this.teams = teams;
      await this.openRoom(); // back to waiting in our own
    }
  }

  // ------------------------------------------------------------- main loop ----

  private accumulator = 0;
  private lastTick = performance.now();
  private lastFrame = performance.now();

  private startLoop(): void {
    // Esc out of full screen, in a fight: they wanted the menu.
    onEscapedFullscreen(() => {
      const s = this.session;
      if (!s?.ready || s.matchOver || this.settingsScreen.isOpen) return;
      this.input.consumeMenu('pause'); // (in case the game heard the key as well)
      if (!this.pauseMenu.isOpen) this.setPaused(true);
    });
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

    if (this.input.consumeMenu('pause') && !s.matchOver && !this.settingsScreen.isOpen) this.setPaused(!this.pauseMenu.isOpen);
    this.devPanelKey();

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
    const slow = s.online ? s.speed : juice.koAge < v.koSlowTime ? v.koSlowSpeed : juice.counterAge < v.counterSlowTime ? v.counterSlowSpeed : 1; // a knock-out or a kick that stopped something plays in slow motion
    this.accumulator += dt * slow;
    while (this.accumulator >= tickTime) {
      s.step();
      s.feats?.tick(s.world, s.player);
      this.accumulator -= tickTime;
    }
  }

  private draw(now: number): void {
    const dt = Math.min(0.1, (now - this.lastFrame) / 1000);
    this.lastFrame = now;
    const s = this.session;
    this.showNews(now);
    this.netOverlay.update(!!s?.online && s.ready);
    this.lessonBox.update(this.tutorial);
    this.roundPick.update(s instanceof OnlineSession ? s : null);
    this.meter.update(!!s?.ready, !!s?.online);
    this.friendsPanel.visible = this.mainMenu.isOpen || this.friendly.isOpen;
    this.matchmaker.busy(!!this.online && this.online.phase !== 'waiting');
    const { since, searching } = this.matchmaker;
    this.matchOverMenu.draw(now / 1000);
    this.queuePill.update(since === null ? null : now / 1000 - since, searching, !!s && !this.matchOverMenu.isOpen);
    if (!s || !s.ready) {
      // Menus: also let the dev panel key work here.
      this.devPanelKey();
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
    this.renderer.render(rs.world, s.numbers, rs.prev, rs.alpha, paused ? 0 : dt, s.localView(), s.hud(), this.pauseMenu.isOpen || this.matchOverMenu.isOpen || rs.world.match?.phase === 'pick' ? null : this.input.crosshair());

    // Match finished: show the end screen (once the K.O. has sunk in).
    if (s.matchOver && this.renderer.juice.koAge > 3 && !this.matchOverMenu.isOpen) {
      const m = rs.world.match!;
      const reason = (s as { endReason?: string | null }).endReason;
      const won = m.matchWinner === s.player.side;
      const show = { won, cards: this.winners(won), stats: this.renderer.juice.stats, seat: rs.world.fighters.indexOf(s.player), side: s.player.side };
      const fight = this.gauntletFight;
      if (fight) {
        const flawless = m.wins[1 - s.player.side] === 0;
        const trophy = won ? recordWin(fight, flawless) : null;
        const left = CLASS_ORDER.length - beatenOn(fight.difficulty).length;
        const name = BOT_DIFFICULTIES.find((d) => d.id === fight.difficulty)!.name;
        const prize = trophy ? { image: TROPHY_FILE(fight.difficulty), text: `${name} trophy${trophy === 'flawless' ? ' ★ flawless' : ''}` } : null;
        const status = `${won && flawless ? '★ No rounds lost. ' : ''}${name}: ${left ? `${left} to go` : 'everyone beaten'}`;
        this.matchOverMenu.show({ ...show, status, again: won ? 'Next fight' : 'Try again', prize, leave: 'Back to the gauntlet' });
        return;
      }
      const ranked = this.online instanceof RankedGame ? this.online : null;
      this.matchOverMenu.show({ ...show, status: reason ? `${reason}.` : '', again: ranked ? 'Next duel' : 'Rematch' });
      if (this.duel) this.matchOverMenu.setThem(!!profile() && this.duel.rival.dp !== null, !!ranked);
      if (ranked?.result) this.showResult(ranked.result);
      else if (ranked) this.matchOverMenu.setDp('Counting points...');
    }
  }
}

/** { 'player.maxHp': 500 } -> { player: { maxHp: 500 } } */
function nest(flat: Record<string, number>): object {
  const out: Record<string, unknown> = {};
  for (const [path, v] of Object.entries(flat)) {
    const keys = path.split('.');
    let o = out;
    for (const k of keys.slice(0, -1)) o = (o[k] ??= {}) as Record<string, unknown>;
    o[keys[keys.length - 1]] = v;
  }
  return out;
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
