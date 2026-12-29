/**
 * Friendly match: your room, for a 1v1 or a 2v2. Big slots with everybody's card in them, your team on the left;
 * an empty one says how to fill it: with a friend or a bot. Every bot has its own settings (botMenu.ts), one click on
 * it away. The code to share is at the bottom, and everything you rarely need (rules, mixing the teams) is behind
 * "Options". The room opens by itself; anyone with the code or the link can come in, also without an account.
 */
import { playSound } from '../audio/sfx.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';
import { profile } from '../net/account.ts';
import type { RoomSeat, RoomState } from '../net/protocol.ts';
import { CARD_H, CARD_W, drawCard, type CardInfo } from '../render/card.ts';
import { BOT_DIFFICULTIES, type BotSetup } from '../sim/bot.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { BotMenu } from './botMenu.ts';
import { BACK, Screen } from './screen.ts';
import { textButton } from './uiFeel.ts';

/** A new bot is like the last one you set up. */
const lastBot = (): BotSetup => loadSetting('bot', { skill: 'normal', plays: 'random' });

export interface FriendlyActions {
  /** Open the friends panel. */
  friends: () => void;
  join: (code: string) => void;
  rules: () => void;
  normalRules: () => void;
  back: () => void;
  copy: (text: string) => Promise<boolean>;
  /** 1v1 or 2v2? */
  mode: (teams: boolean) => void;
  /** Put a bot on this seat, or change the one that's there. */
  bot: (seat: number, bot: BotSetup) => void;
  remove: (seat: number) => void;
  start: () => void;
  // 2v2:
  sit: (seat: number) => void;
  mix: () => void;
}

export class FriendlyScreen extends Screen {
  private room: { code: string; link: string } | null = null;
  private teams = false;
  private host = true; // it's our room
  private shown = ''; // what the slots look like now (they're only rebuilt when something changed)
  private cards: { canvas: HTMLCanvasElement; card: CardInfo }[] = [];
  private timer = 0;
  private botMenu: BotMenu;

  constructor(parent: HTMLElement, private actions: FriendlyActions) {
    super(
      parent,
      `<header>
        ${BACK}<h1>Friendly</h1>
        <div class="tabs" data-id="modes"><button data-id="one">1v1</button><button data-id="teams">2v2</button></div>
        <span class="note"></span>
        <form data-id="join"><span>Got a code?</span><input data-id="joinCode" maxlength="5" placeholder="ABCDE" autocomplete="off" spellcheck="false"><button>Join</button></form>
      </header>
      <div class="odd-rules" data-id="odd" hidden><b>Not the normal rules</b><span></span><button data-id="oddLook"></button><button data-id="oddReset">Back to normal</button></div>
      <main>
        <section class="ours"><h2 data-id="oursName"></h2><div data-id="ours"></div></section>
        <b class="versus">VS</b>
        <section class="theirs"><h2 data-id="theirsName"></h2><div data-id="theirs"></div></section>
      </main>
      <div class="options" data-id="options" hidden>
        <button class="rules-strip" data-id="rules"></button>
        <button data-id="mix">Mix the teams</button>
      </div>
      <footer>
        <div class="share-code"><span data-id="whose"></span><b data-id="code"></b></div>
        <button data-id="copyLink">Copy link</button><button data-id="copyCode">Copy code</button><button data-id="more">Options</button>
        <div class="status" data-id="status"></div>
        <button class="start" data-id="start">Choose fighters</button>
      </footer>`,
      'full-screen friendly',
    );
    this.botMenu = new BotMenu(parent);
    this.onClick('back', actions.back);
    this.onClick('one', () => actions.mode(false));
    this.onClick('teams', () => actions.mode(true));
    this.onClick('mix', actions.mix);
    this.onClick('start', actions.start);
    this.onClick('rules', actions.rules);
    this.onClick('oddLook', actions.rules);
    this.onClick('oddReset', actions.normalRules);
    this.onClick('more', () => this.showOptions(!!this.el('options').hidden));
    this.onClick('copyLink', () => this.copy('link', this.el('copyLink')));
    this.onClick('copyCode', () => this.copy('code', this.el('copyCode')));
    const code = this.el<HTMLInputElement>('joinCode');
    code.addEventListener('input', () => (code.value = code.value.toUpperCase()));
    this.el('join').addEventListener('submit', (e) => {
      e.preventDefault();
      playSound('ui_click');
      if (code.value.trim()) actions.join(code.value.trim());
    });
  }

  private copy(what: 'link' | 'code', button: HTMLElement): void {
    if (!this.room) return;
    void this.actions.copy(this.room[what]).then((ok) => {
      this.setStatus(ok ? `Copied the ${what}. Send it to a friend!` : 'The browser blocked copying: write the code down.');
      if (!ok) return;
      button.textContent = 'Copied!';
      setTimeout(() => (button.textContent = `Copy ${what}`), 1500);
    });
  }

  private showOptions(on: boolean): void {
    this.el('options').hidden = !on;
    this.el('more').classList.toggle('selected', on);
  }

  /** `rival` = the bot we're about to fight, one against one. */
  open(rules: string[], teams = false, rival: BotSetup | null = null): void {
    this.setRules(rules);
    this.showOptions(false);
    this.el<HTMLInputElement>('joinCode').value = '';
    this.setMode(teams);
    this.setRival(rival);
    this.show();
  }

  /** Until there's a room with seats in it: just us, and maybe a bot. */
  setRival(bot: BotSetup | null): void {
    const me = profile();
    this.fill([{ name: me?.name ?? 'You', dp: me?.dp ?? null, look: me?.look, classId: '' }, ...(this.teams ? [null] : [])], this.teams ? [null, null] : [bot && { name: 'Bot', bot }], 0, null);
    if (this.teams) return;
    this.el<HTMLButtonElement>('start').disabled = !bot;
    this.showWaiting();
  }

  /** One against one: what are we waiting for? */
  private showWaiting(): void {
    const { disabled } = this.el<HTMLButtonElement>('start');
    this.setStatus(!disabled ? 'Ready when you are.' : this.room ? 'Invite someone, or add a bot.' : 'Opening your room...');
  }

  hide(): void {
    this.botMenu.hide();
    super.hide();
  }

  show(): void {
    super.show();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => (this.isOpen ? this.draw() : clearInterval(this.timer)), 60);
  }

  private draw(): void {
    const now = performance.now() / 1000;
    for (const { canvas, card } of this.cards) {
      const g = canvas.getContext('2d')!;
      g.clearRect(0, 0, canvas.width, canvas.height);
      drawCard(g, card, 0, 0, 1, now);
    }
  }

  /** `host` = it's our room. */
  private setMode(teams: boolean, host = true): void {
    this.teams = teams;
    this.host = host;
    this.root.classList.toggle('teams', teams);
    this.el('one').classList.toggle('selected', !teams);
    this.el('teams').classList.toggle('selected', teams);
    this.el('modes').hidden = this.el('join').hidden = !host;
    this.el('mix').hidden = !teams || !host;
    this.el('start').hidden = !host;
    this.el<HTMLButtonElement>('start').disabled = true;
    this.el('whose').textContent = host ? 'Your room' : "Your friend's room";
    this.el('oursName').textContent = teams ? 'Your team' : 'You';
    this.el('theirsName').textContent = teams ? 'Their team' : 'Your rival';
  }

  /** 2v2: who sits where. */
  setSeats(room: RoomState, mySeat: number, host: boolean): void {
    this.setMode(true, host);
    const mine = mySeat < 2 ? 0 : 2;
    this.fill(room.seats.slice(mine, mine + 2), room.seats.slice(2 - mine, 4 - mine), mySeat, room);
    const free = room.seats.filter((s) => !s).length;
    this.el<HTMLButtonElement>('start').disabled = free > 0;
    this.setStatus(free ? `${4 - free} of 4 here` : host ? 'Everyone is here!' : 'Everyone is here. The host can start.');
  }

  /** Both teams' slots, ours first. `room` = null: nobody but us yet. */
  private fill(ours: Partial<RoomSeat | null>[], theirs: Partial<RoomSeat | null>[], mySeat: number, room: RoomState | null): void {
    const now = JSON.stringify([ours, theirs, mySeat, this.host, this.teams]);
    if (now === this.shown) return;
    this.shown = now;
    this.cards = [];
    const first = mySeat < 2 ? 0 : 2;
    this.el('ours').replaceChildren(...ours.map((s, i) => this.slot(s, first + i, mySeat, room, true)));
    this.el('theirs').replaceChildren(...theirs.map((s, i) => this.slot(s, 2 - first + i, mySeat, room, false)));
    this.draw();
  }

  private slot(s: Partial<RoomSeat> | null, at: number, mySeat: number, room: RoomState | null, ours: boolean): HTMLElement {
    const box = document.createElement('div');
    box.className = `slot ${s ? '' : 'free'} ${s?.away ? 'away' : ''}`;
    if (!s) {
      box.append(Object.assign(document.createElement('i'), { textContent: '+' }), textButton('Invite friend', 'main', () => this.actions.friends()));
      const copies = document.createElement('div');
      for (const what of ['link', 'code'] as const) {
        const b = textButton(`Copy ${what}`, '', () => this.copy(what, b));
        b.disabled = !this.room;
        copies.append(b);
      }
      box.append(copies);
      if (this.host && (room || !this.teams)) box.append(textButton('Add bot', '', () => this.actions.bot(at, lastBot())));
      if (room && !ours) box.append(textButton('Switch to here', '', () => this.actions.sit(at)));
      return box;
    }
    const canvas = Object.assign(document.createElement('canvas'), { width: CARD_W + 8, height: CARD_H + 8 });
    this.cards.push({ canvas, card: { name: s.name ?? '', dp: s.dp ?? null, look: s.look, face: !s.bot ? s.classId || undefined : s.bot.plays === 'random' ? CLASS_ORDER[(at * 3 + 1) % CLASS_ORDER.length] : s.bot.plays } });
    box.append(canvas);
    if (s.bot) {
      const bot = s.bot;
      const about = `${BOT_DIFFICULTIES.find((d) => d.id === bot.skill)!.name} bot`;
      if (this.host) box.append(textButton(`${about}: change`, 'settings', () => this.botMenu.open(bot, (b) => this.changeBot(at, b))));
      else box.append(Object.assign(document.createElement('span'), { textContent: about }));
    } else box.append(Object.assign(document.createElement('span'), { textContent: at === mySeat && ours ? 'You' : s.away ? 'Connection lost...' : '' }));
    if (this.host && at !== mySeat) box.append(textButton('Remove', 'remove', () => this.actions.remove(at)));
    return box;
  }

  private changeBot(seat: number, bot: BotSetup): void {
    saveSetting('bot', bot);
    this.actions.bot(seat, bot);
  }

  /** Null = still opening. */
  setRoom(room: { code: string; link: string } | null): void {
    this.room = room;
    this.el('code').textContent = room?.code ?? '.....';
    this.root.querySelectorAll<HTMLButtonElement>('[data-id^="copy"], .slot.free > div button').forEach((b) => (b.disabled = !room));
    if (!this.teams) this.showWaiting();
    else if (!room) this.setStatus('Opening your room...');
  }

  setStatus(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  /** `words` = what's different from the normal game. Anything at all: a warning right across the room. */
  setRules(words: string[], editable = true): void {
    this.el('odd').hidden = !words.length;
    this.el('odd').querySelector('span')!.textContent = words.join(', ');
    this.el('oddLook').textContent = editable ? 'Change' : 'Look';
    this.el('oddReset').hidden = !editable;
    this.el('rules').innerHTML = `<b>Rules</b><span></span><i>${editable ? 'Change' : 'Look'}</i>`;
    this.el('rules').querySelector('span')!.textContent = words.join(', ') || 'Normal';
  }
}
