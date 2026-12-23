/**
 * Screens for accounts and ranked play:
 *  - AccountScreen  log in / sign up, or who you are
 *  - RankedScreen   your rank, the leaderboard, and the button to find a duel
 *  - QueuePill      the little "searching" tab that stays on screen while you do something else
 */
import { rankOf, RANKS } from '../config/ranks.ts';
import { NAME_HELP } from '../config/names.ts';
import { leaderboard, login, logout, profile, signup } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { Screen } from './screen.ts';

export class AccountScreen extends Screen {
  private done: () => void = () => {};

  constructor(parent: HTMLElement, back: () => void) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1 data-id="title">Account</h1>
        <form data-id="form">
          <div class="label">Name (${NAME_HELP})</div>
          <input class="link" data-id="name" type="text" maxlength="14" autocomplete="username" spellcheck="false">
          <div class="label">Password (6 or more characters)</div>
          <input class="link" data-id="password" type="password" maxlength="100" autocomplete="current-password">
          <div class="row"><button class="primary" type="submit">Log in</button><button data-id="signup" type="button">New account</button></div>
          <div class="label">No email needed. That also means a forgotten password can't be reset, so write it down.</div>
        </form>
        <div data-id="in" hidden>
          <h2 data-id="who"></h2>
          <div data-id="record"></div>
          <div class="label">Your points and gauntlet trophies are saved with this account.</div>
          <button data-id="logout">Log out</button>
        </div>
        <div class="status" data-id="status"></div>
        <button data-id="back">Back</button>
      </div>`,
    );
    this.onClick('back', back);
    this.onClick('signup', () => void this.go(signup));
    this.onClick('logout', () => void logout().then(() => this.refresh()));
    this.el('form').addEventListener('submit', (e) => {
      e.preventDefault();
      playSound('ui_click');
      void this.go(login);
    });
  }

  /** `done` = where to go once logged in. */
  open(done: () => void, note = ''): void {
    this.done = done;
    this.refresh();
    this.say(note);
    this.show();
    if (!profile()) this.el('name').focus();
  }

  private refresh(): void {
    const me = profile();
    this.el('form').hidden = !!me;
    this.el('in').hidden = !me;
    this.say('');
    if (!me) return;
    this.el('who').textContent = me.name;
    this.el('record').textContent = `${rankOf(me.dp).name}, ${me.dp} DP. ${me.wins} won, ${me.losses} lost.`;
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async go(how: typeof login): Promise<void> {
    const password = this.el<HTMLInputElement>('password');
    const buttons = this.root.querySelectorAll<HTMLButtonElement>('form button');
    buttons.forEach((b) => (b.disabled = true));
    this.say('One moment...');
    try {
      await how(this.el<HTMLInputElement>('name').value.trim(), password.value);
      password.value = '';
      if (this.isOpen) this.done();
    } catch (err) {
      this.say((err as Error).message, true);
    }
    buttons.forEach((b) => (b.disabled = false));
  }
}

export class RankedScreen extends Screen {
  constructor(parent: HTMLElement, actions: { find: () => void; back: () => void }) {
    super(
      parent,
      `<div class="menu-box ranked">
        <h1>Ranked</h1>
        <div class="ranked-main">
          <div class="mine">
            <div class="rank" data-id="rank"></div>
            <div data-id="dp"></div>
            <div class="to-next"><i data-id="bar"></i></div>
            <div class="label" data-id="next"></div>
            <div class="label" data-id="record"></div>
            <p>Win to gain Duel Points, lose and you drop some. Leaving in the middle of a fight counts as a loss.</p>
          </div>
          <ol class="board-list" data-id="board"></ol>
        </div>
        <div class="row"><button data-id="back">Back</button><button class="primary" data-id="find">Find a duel</button></div>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('find', actions.find);
  }

  open(): void {
    this.refresh();
    this.el('board').textContent = 'Loading...';
    void leaderboard()
      .then((top) => {
        const board = this.el('board');
        board.innerHTML = '';
        if (!top.length) board.textContent = 'Nobody has played yet. Be the first!';
        for (const [i, row] of top.entries()) {
          const li = document.createElement('li');
          li.className = row.name === profile()?.name ? 'me' : '';
          li.style.setProperty('--rank', rankOf(row.dp).color);
          const name = document.createElement('span');
          name.textContent = `${i + 1}. ${row.name}`;
          const dp = document.createElement('b');
          dp.textContent = String(row.dp);
          li.append(name, dp);
          board.append(li);
        }
      })
      .catch((err: Error) => (this.el('board').textContent = err.message));
    this.show();
  }

  refresh(): void {
    const me = profile();
    if (!me) return;
    const rank = rankOf(me.dp);
    const next = RANKS[RANKS.indexOf(rank) + 1];
    this.el('rank').textContent = rank.name;
    this.el('rank').style.background = rank.color;
    this.el('dp').textContent = `${me.dp} DP`;
    this.el('bar').style.width = `${next ? ((me.dp - rank.from) / (next.from - rank.from)) * 100 : 100}%`;
    this.el('next').textContent = next ? `${next.from - me.dp} DP to ${next.name}` : 'The highest rank there is';
    this.el('record').textContent = me.wins + me.losses ? `${me.wins} won, ${me.losses} lost. Number ${me.place} overall.` : 'No ranked matches yet';
  }
}

export class QueuePill {
  private root: HTMLDivElement;
  private words: HTMLElement;

  constructor(parent: HTMLElement, actions: { stop: () => void; bot: () => void }) {
    this.root = document.createElement('div');
    this.root.className = 'queue-pill';
    this.root.hidden = true;
    this.root.innerHTML = `<span></span><button data-id="bot">Fight a bot meanwhile</button><button data-id="stop">Stop</button>`;
    parent.appendChild(this.root);
    this.words = this.root.querySelector('span')!;
    for (const id of ['stop', 'bot'] as const)
      this.root.querySelector(`[data-id="${id}"]`)!.addEventListener('click', () => {
        playSound('ui_click');
        actions[id]();
      });
  }

  /** Call every frame. seconds = null: not searching. */
  update(seconds: number | null, searching: number, playing: boolean): void {
    this.root.hidden = seconds === null;
    if (seconds === null) return;
    const s = Math.floor(seconds);
    const others = searching > 1 ? `${searching} searching` : 'waiting for players';
    this.words.textContent = `Finding a duel ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} (${others})`;
    (this.root.querySelector('[data-id="bot"]') as HTMLElement).hidden = playing;
  }
}
