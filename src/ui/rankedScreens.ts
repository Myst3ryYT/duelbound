/**
 * Screens for accounts and ranked play:
 *  - AccountScreen  log in / sign up, or who you are (and: change the password, delete the account)
 *  - RankedScreen   your rank, what it earns you, the leaderboard, your last matches, and the button to find a duel
 *  - RankChange     after a ranked match: the bar filling up (or not)
 *  - QueuePill      the little "searching" tab that stays on screen while you do something else
 */
import { COINS } from '../config/coins.ts';
import { ITEMS, SLOTS } from '../config/cosmetics.ts';
import { LEAVE_COST, LEAVE_LOCK, PLACEMENTS, rankOf, RANKS, tierOf, TIERS } from '../config/ranks.ts';
import { NAME_HELP } from '../config/names.ts';
import { changePassword, deleteAccount, leaderboard, login, logout, pastMatches, profile, signup } from '../net/account.ts';
import type { Result } from '../net/matchmaker.ts';
import { drawEmblem } from '../render/emblem.ts';
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { BACK, Screen } from './screen.ts';
import { thumbnail, type Stage } from './stage.ts';

const make = (tag: string, text = '', className = ''): HTMLElement => Object.assign(document.createElement(tag), { textContent: text, className });

export class AccountScreen extends Screen {
  private done: () => void = () => {};

  constructor(parent: HTMLElement, back: () => void) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1>${BACK}<span>Account</span></h1>
        <form data-id="form">
          <div class="label">Name (${NAME_HELP})</div>
          <input class="link" data-id="name" type="text" maxlength="14" autocomplete="username" spellcheck="false">
          <div class="label">Password (6 or more characters)</div>
          <input class="link" data-id="password" type="password" maxlength="100" autocomplete="current-password">
          <div class="row"><button class="primary" type="submit">Log in</button><button data-id="signup" type="button">New account</button></div>
          <label class="agree"><input data-id="agree" type="checkbox"><span>New accounts: I'm 13 or older, and I agree to the <a href="./terms.html" target="_blank">terms</a> and the <a href="./privacy.html" target="_blank">privacy page</a>.</span></label>
          <div class="label">No email needed, so please don't use your real name. It also means a forgotten password can't be reset: write it down.</div>
        </form>
        <div data-id="in" hidden>
          <h2 data-id="who"></h2>
          <div data-id="record"></div>
          <div class="label">Your points, coins and gauntlet trophies are saved with this account.</div>
          <button data-id="logout">Log out</button>
          <details><summary>Change password</summary><form data-id="change">
            <input class="link" data-id="old" type="password" maxlength="100" placeholder="The one you have now" autocomplete="current-password">
            <input class="link" data-id="next" type="password" maxlength="100" placeholder="The new one" autocomplete="new-password"><button>Change</button></form></details>
          <details><summary>Delete account</summary><p>Everything goes: name, points, coins, cosmetics, friends. This can't be undone.</p><form data-id="delete">
            <input class="link" data-id="sure" type="password" maxlength="100" placeholder="Your password" autocomplete="current-password"><button>Delete for good</button></form></details>
        </div>
        <div class="status" data-id="status"></div>
      </div>`,
    );
    this.onClick('back', back);
    this.onClick('signup', () => {
      if (!this.el<HTMLInputElement>('agree').checked) return this.say('Tick the box about your age and the terms first.', true);
      void this.go(() => signup(this.name, this.take('password')), () => this.done());
    });
    this.onClick('logout', () => void logout().then(() => this.refresh()));
    const onSubmit = (id: string, fn: () => void) =>
      this.el(id).addEventListener('submit', (e) => {
        e.preventDefault();
        playSound('ui_click');
        fn();
      });
    onSubmit('form', () => void this.go(() => login(this.name, this.take('password')), () => this.done()));
    onSubmit('change', () => void this.go(() => changePassword(this.take('old'), this.take('next')), () => this.say('Changed. Your other computers have to log in again.')));
    onSubmit('delete', () => void this.go(() => deleteAccount(this.take('sure')), () => {
      this.refresh();
      this.say('Your account is gone.');
    }));
  }

  private get name(): string {
    return this.el<HTMLInputElement>('name').value.trim();
  }
  private take(id: string): string {
    return this.el<HTMLInputElement>(id).value;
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
    this.root.querySelectorAll('details').forEach((d) => (d.open = false));
    this.say('');
    if (!me) return;
    this.el('who').textContent = me.name;
    this.el('record').textContent = `${tierOf(me.dp).name}, ${me.dp} DP. ${me.wins} won, ${me.losses} lost.`;
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async go(what: () => Promise<void>, then: () => void): Promise<void> {
    const buttons = this.root.querySelectorAll<HTMLButtonElement>('form button');
    buttons.forEach((b) => (b.disabled = true));
    this.say('One moment...');
    try {
      await what();
      this.root.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach((i) => (i.value = ''));
      if (this.isOpen) then();
    } catch (err) {
      this.say((err as Error).message, true);
    }
    buttons.forEach((b) => (b.disabled = false));
  }
}

const RULES = [
  ['Winning and losing', 'A win is worth about 22 DP and a loss costs about 16. Beating someone better pays more, losing to someone better costs less.'],
  ['Placements', `Your first ${PLACEMENTS} matches every season: wins count double and losses cost nothing.`],
  ['Win streaks', 'From the third win in a row you get a little extra, up to 6 DP a match.'],
  ['Safety net', 'A loss can take you down to the bottom of your rank, but not through it. Only losing again from right there does. In Bronze, losses cost half.'],
  ['Your opponents', "You're matched by a hidden skill rating and by ping, not by DP. Your DP move faster until they fit your skill."],
  ['Leaving', `Walking out is a loss, ${LEAVE_COST} more DP, and ${LEAVE_LOCK[0]} minutes without ranked. It gets longer every time that day. If your connection drops you have 12 seconds to come back.`],
  ['Three fighters', 'First to two rounds. After every round you both pick a new fighter, and nobody can play the same one twice in a match.'],
  ['Coins', `${COINS.rankedWin} for every win, and ${COINS.rankUp} the first time you reach each division.`],
  ['Seasons', 'When a season ends you get coins for your rank, everyone moves part of the way back down, and placements start again. Rank rewards stay yours.'],
];

export class RankedScreen extends Screen {
  private timer = 0;
  private stages: Stage[] = [];
  private tab: 'board' | 'past' | 'rules' = 'board';

  constructor(parent: HTMLElement, private actions: { find: () => void; back: () => void; report: (name: string) => void }) {
    super(
      parent,
      `<header><button data-id="back">Back</button><h1>Ranked</h1><span class="note" data-id="season"></span></header>
      <aside>
        <canvas class="emblem" data-id="emblem" width="64" height="64"></canvas>
        <h2 data-id="rank"></h2>
        <div class="points"><b data-id="dp"></b><span data-id="next"></span></div>
        <div class="to-next"><i data-id="bar"></i></div>
        <div class="figures" data-id="figures"></div>
      </aside>
      <main>
        <div class="tabs" data-id="tabs"></div>
        <div class="list" data-id="list"></div>
      </main>
      <section class="track" data-id="track"></section>
      <footer><span data-id="say"></span><button class="fight" data-id="find"><b>Find a duel</b><span data-id="stake"></span></button></footer>`,
      'full-screen ranked-screen',
    );
    this.onClick('back', actions.back);
    this.onClick('find', actions.find);
  }

  open(): void {
    this.refresh();
    this.show();
    clearInterval(this.timer);
    this.timer = window.setInterval(() => (this.isOpen ? this.animate() : clearInterval(this.timer)), 60);
  }

  private animate(): void {
    const now = performance.now() / 1000;
    drawEmblem(this.el('emblem'), profile()?.dp ?? 0, now);
    for (const s of this.stages) s.draw(now);
  }

  refresh(): void {
    const me = profile();
    if (!me) return;
    const tier = tierOf(me.dp);
    const next = TIERS[TIERS.indexOf(tier) + 1];
    const placing = me.games < PLACEMENTS;
    this.root.style.setProperty('--rank', tier.rank.color);
    this.el('season').textContent = `Season ${me.season}`;
    this.el('rank').textContent = tier.name;
    this.el('dp').textContent = `${me.dp} DP`;
    this.el('next').textContent = next ? `${next.from - me.dp} to ${next.name}` : 'The top. Stay there.';
    this.el('bar').style.width = `${next ? ((me.dp - tier.from) / (tier.to - tier.from)) * 100 : 100}%`;
    const lost = me.games - me.seasonWins;
    const figures: [string, string][] = [
      ['Record', `${me.seasonWins} : ${lost}`],
      ['Wins', me.games ? `${Math.round((me.seasonWins / me.games) * 100)}%` : '-'],
      ['Place', me.games ? `${me.place}` : '-'],
      ['Streak', `${me.streak}`],
    ];
    this.el('figures').replaceChildren(...figures.map(([k, v]) => {
      const d = make('div');
      d.append(make('b', v), make('span', k));
      return d;
    }));
    this.el('say').textContent = me.locked ? `You left too many matches. Back in ${Math.ceil(me.locked / 60)} min.` : placing ? `Placement ${me.games + 1} of ${PLACEMENTS}: wins count double, losses cost nothing.` : me.streak >= 2 ? `${me.streak} wins in a row. The next one pays extra.` : 'Matched by skill and ping.';
    this.el('stake').textContent = 'New fighter every round';
    this.el<HTMLButtonElement>('find').disabled = me.locked > 0;
    this.showTrack(me.best);
    this.showTab();
  }

  /** What every rank gives. */
  private showTrack(best: number): void {
    this.stages = [];
    this.el('track').replaceChildren(...RANKS.map((r) => {
      const reached = best >= r.from;
      const box = make('div', '', reached ? 'reached' : '');
      box.style.setProperty('--rank', r.color);
      const head = make('header');
      head.append(make('b', r.name), make('span', reached ? 'Yours' : `${r.from} DP`));
      const things = make('div');
      for (const i of ITEMS.filter((x) => x.rank === r.name)) {
        const it = make('div', '', i.slot);
        it.title = `${SLOTS.find((s) => s.id === i.slot)!.name}: ${i.name}`;
        if (i.slot === 'title') it.append(make('q', i.name));
        else {
          const s = thumbnail(i, CLASS_ORDER[0], '#24242c');
          this.stages.push(s);
          it.append(s.canvas);
        }
        things.append(it);
      }
      box.append(head, things, make('span', `+${r.season} coins/season`));
      return box;
    }));
  }

  private showTab(): void {
    this.el('tabs').replaceChildren(...([['board', 'Leaderboard'], ['past', 'Your matches'], ['rules', 'How it works']] as const).map(([id, label]) => {
      const b = make('button', label, id === this.tab ? 'selected' : '');
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.tab = id;
        this.showTab();
      });
      return b;
    }));
    const list = this.el('list');
    const tab = this.tab;
    const fill = (rows: HTMLElement[], empty: string) => {
      if (tab === this.tab) list.replaceChildren(...(rows.length ? rows : [make('p', empty)]));
    };
    if (tab === 'rules')
      return fill(RULES.map(([title, text]) => {
        const d = make('div', '', 'rule');
        d.append(make('b', title), make('p', text));
        return d;
      }), '');
    const failed = (err: Error) => fill([], err.message);
    if (tab === 'board')
      void leaderboard().then((top) => fill(top.map((row, i) => {
        const line = make('div', '', `line ${row.name === profile()?.name ? 'me' : ''}`);
        line.style.setProperty('--rank', rankOf(row.dp).color);
        line.append(make('i', `${i + 1}`), make('b', row.name), make('span', row.streak >= 3 ? `${row.streak} in a row` : ''), make('em', `${row.dp}`));
        return line;
      }), 'Nobody has played this season yet. Be the first!'), failed);
    else
      void pastMatches().then((past) => fill(past.map((m) => {
        const line = make('div', '', `line ${m.won ? 'won' : 'lost'}`);
        line.append(make('i', m.won ? 'Won' : 'Lost'), make('b', m.foe), make('span', ago(m.at)), make('em', `${m.change > 0 ? '+' : ''}${m.change}`));
        if (Date.now() - m.at < 6 * 86_400_000) {
          const b = make('button', 'Report');
          b.addEventListener('click', () => {
            playSound('ui_click');
            this.actions.report(m.foe);
          });
          line.append(b);
        }
        return line;
      }), `No matches yet. A win is worth ${COINS.rankedWin} coins.`), failed);
  }
}

function ago(at: number): string {
  const min = Math.floor((Date.now() - at) / 60_000);
  return min < 1 ? 'just now' : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.floor(min / 60)} h ago` : `${Math.floor(min / 1440)} d ago`;
}

/** After a ranked match: emblem, points and the bar moving from what you had to what you have. */
export class RankChange {
  readonly root = make('div', '', 'rank-change');
  private timer = 0;

  show(r: Result): void {
    clearInterval(this.timer);
    const emblem = document.createElement('canvas');
    const [head, words, bar, fill, notes] = [make('b'), make('span'), make('div', '', 'to-next'), make('i'), make('p', [r.why && `${r.why}.`, ...r.notes.map((n) => `${n}.`)].filter(Boolean).join(' '))];
    bar.append(fill);
    const side = make('div');
    side.append(head, words, bar, notes);
    this.root.replaceChildren(emblem, side);
    const from = r.dp - r.change;
    const began = performance.now();
    let shown = tierOf(from);
    let counted = from;
    const draw = () => {
      const s = (performance.now() - began) / 1000;
      const k = Math.max(0, Math.min(1, (s - 0.5) / 1.3));
      const dp = Math.round(from + r.change * (1 - (1 - k) ** 3));
      const tier = tierOf(dp);
      if (dp !== counted) playSound('count_tick', { pitch: r.change > 0 ? 1 + k * 0.6 : 0.9 - k * 0.4 });
      counted = dp;
      if (tier !== shown) {
        playSound(r.change > 0 ? 'match_win' : 'ui_click');
        shown = tier;
        this.root.classList.remove('jump');
        void this.root.offsetWidth; // (start the little jump again)
        this.root.classList.add('jump');
      }
      this.root.style.setProperty('--rank', tier.rank.color);
      drawEmblem(emblem, dp, s + 0.01);
      const moved = TIERS.indexOf(tier) - TIERS.indexOf(tierOf(from));
      head.textContent = moved > 0 ? `Up to ${tier.name}` : moved < 0 ? `Down to ${tier.name}` : tier.name;
      words.textContent = `${dp} DP  ${r.change > 0 ? '+' : ''}${r.change || 'no change'}${r.coins ? `   +${r.coins} coins` : ''}`;
      fill.style.width = `${tier.to === Infinity ? 100 : ((dp - tier.from) / (tier.to - tier.from)) * 100}%`;
      if (!this.root.isConnected || !this.root.offsetParent) clearInterval(this.timer);
    };
    draw();
    this.timer = window.setInterval(draw, 50);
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
