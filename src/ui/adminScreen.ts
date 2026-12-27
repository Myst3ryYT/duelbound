/**
 * The admin panel. Four tabs: players (pick one on the left, do things to them on the right), ranked (season,
 * suspicious matches, taking a match back), reports, and tools. It's only a window onto the server, which
 * checks every single request itself and writes down who did what.
 */
import { rankOf, tierOf } from '../config/ranks.ts';
import type { AdminPlayer, AdminView } from '../net/serverProtocol.ts';
import { adminDo, adminView, profile } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { Screen } from './screen.ts';

const TABS = [['players', 'Players'], ['ranked', 'Ranked'], ['reports', 'Reports'], ['tools', 'Tools']] as const;
type Tab = (typeof TABS)[number][0];

const el = (tag: string, text = '', className = ''): HTMLElement => Object.assign(document.createElement(tag), { textContent: text, className });
const box = (className: string, ...inside: (HTMLElement | string)[]): HTMLElement => {
  const d = el('div', '', className);
  d.append(...inside);
  return d;
};

export class AdminScreen extends Screen {
  private tab: Tab = 'players';
  private find = '';
  private who = ''; // the player on the right
  private typing = 0;
  private view: AdminView | null = null;

  constructor(parent: HTMLElement, private actions: { lab: () => void; numbers: () => void; back: () => void }) {
    super(
      parent,
      `<header><button data-id="back">Back</button><h1>Admin</h1><span class="note" data-id="figures"></span><div class="tabs" data-id="tabs"></div></header>
      <main><aside><input data-id="find" maxlength="14" placeholder="Find a player" autocomplete="off" spellcheck="false"><div class="list" data-id="list"></div></aside><section data-id="page"></section></main>
      <footer class="status" data-id="status"></footer>`,
      'full-screen admin-screen',
    );
    this.onClick('back', actions.back);
    const find = this.el<HTMLInputElement>('find');
    find.addEventListener('input', () => {
      this.find = find.value.trim();
      clearTimeout(this.typing);
      this.typing = window.setTimeout(() => void this.load(), 250);
    });
  }

  open(): void {
    this.say('');
    this.show();
    this.fill();
    void this.load();
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async load(): Promise<void> {
    try {
      this.view = await adminView(this.find);
      this.fill();
    } catch (err) {
      this.say((err as Error).message, true);
    }
  }

  private async run(what: Parameters<typeof adminDo>[0], done: string): Promise<void> {
    playSound('ui_click');
    try {
      await adminDo(what);
      this.say(done);
      await this.load();
    } catch (err) {
      this.say((err as Error).message, true);
    }
  }

  /** Someone's page. */
  private look(name: string): void {
    playSound('ui_click');
    this.tab = 'players';
    this.who = name;
    this.find = this.el<HTMLInputElement>('find').value = name;
    void this.load();
  }

  private fill(): void {
    const v = this.view;
    this.el('tabs').replaceChildren(...TABS.map(([id, label]) => {
      const n = id === 'reports' ? v?.inbox.length : id === 'ranked' ? v?.flags.length : 0;
      const b = el('button', n ? `${label} (${n})` : label, id === this.tab ? 'selected' : '');
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.tab = id;
        this.fill();
      });
      return b;
    }));
    this.root.querySelector('aside')!.hidden = this.tab === 'reports' || this.tab === 'tools';
    if (!v) return;
    this.el('figures').textContent = `${v.total} accounts, ${v.online} online, ${v.matches} ranked matches today`;
    if (!v.players.some((p) => p.name === this.who)) this.who = '';
    this.el('list').replaceChildren(...v.players.map((p) => {
      const b = el('button', '', `line ${p.online ? 'online' : ''} ${p.name === this.who ? 'me' : ''}`);
      b.style.setProperty('--rank', rankOf(p.dp).color);
      b.append(el('b', p.name), el('span', p.banned ? 'banned' : p.role), el('em', `${p.dp}`));
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.who = p.name;
        this.say('');
        if (this.tab === 'ranked') this.look(p.name);
        else this.fill();
      });
      return b;
    }));
    const page = this.el('page');
    page.scrollTop = 0;
    page.replaceChildren(...this[this.tab](v));
  }

  // --------------------------------------------------------------- pages ----

  private players(v: AdminView): HTMLElement[] {
    const p = v.players.find((x) => x.name === this.who);
    if (!p) return [el('p', 'Pick someone on the left.')];
    const owner = profile()?.role === 'owner';
    const about = [`${tierOf(p.dp).name}, ${p.dp} DP`, `${p.wins} won, ${p.losses} lost`, `${p.coins} coins`, `Hidden skill ${p.skill}`, `Joined ${new Date(p.created).toLocaleDateString()}`, p.online ? 'Online now' : 'Offline'];
    const title = el('h2', p.name);
    title.style.color = rankOf(p.dp).color;
    const out = [
      title,
      box('facts', ...about.map((t) => el('span', t))),
      this.card('Ranked points', 'Sets their DP to exactly this. Their record and hidden skill stay.',
        this.amount(p.dp, 'Set', (n) => this.run({ do: 'points', name: p.name, n }, `${p.name} has ${Math.max(0, n)} DP now.`)),
        ...[-50, -25, 25, 50].map((n) => this.button(`${n > 0 ? '+' : ''}${n}`, () => this.run({ do: 'points', name: p.name, n: Math.max(0, p.dp + n) }, `${p.name} has ${Math.max(0, p.dp + n)} DP now.`))),
        this.button('Start over', () => this.run({ do: 'fresh', name: p.name }, `${p.name} starts ranked over.`), true)),
      this.card('Coins', 'Adds this many (a minus takes them away).',
        this.amount(100, 'Give', (n) => this.run({ do: 'coins', name: p.name, n }, `${p.name} got ${n} coins.`))),
    ];
    if (p.locked > 0) out.push(this.card('Ranked break', `They left too many matches: ${Math.ceil(p.locked / 60_000)} more minutes.`, this.button('Let them play', () => this.run({ do: 'pardon', name: p.name }, `${p.name} may play ranked again.`))));
    const rights = this.rights(p, owner);
    if (rights.length) out.push(this.card('Account', '', ...rights));
    out.push(el('h3', 'Their matches'), ...this.matches(v, p.name));
    return out;
  }

  private rights(p: AdminPlayer, owner: boolean): HTMLElement[] {
    if (p.role === 'owner') return [];
    const out: HTMLElement[] = [];
    if (owner) out.push(p.role ? this.button('Take admin away', () => this.run({ do: 'unadmin', name: p.name }, `${p.name} is no longer admin.`), true) : this.button('Make admin', () => this.run({ do: 'admin', name: p.name }, `${p.name} is admin now.`), true));
    if (owner || !p.role) out.push(p.banned ? this.button('Unban', () => this.run({ do: 'unban', name: p.name }, `${p.name} can play again.`)) : this.button('Ban', () => this.run({ do: 'ban', name: p.name }, `${p.name} is banned.`), true));
    return out;
  }

  private ranked(v: AdminView): HTMLElement[] {
    const next = v.season + 1;
    const out = [
      this.card(`Season ${v.season}`, `It goes on until you start season ${next}. Then everyone gets coins for their rank, drops to 60% of their points and does placements again. That can't be undone.`,
        ...(profile()?.role === 'owner' ? [this.button(`Start season ${next}`, () => this.run({ do: 'season', n: next }, `Season ${next} has begun.`), true)] : [])),
      el('h3', 'Worth a look'),
      ...(v.flags.length ? v.flags.map((f) => box('fact', f)) : [el('p', 'Nothing odd this week.')]),
      el('h3', this.find ? `Matches of "${this.find}"` : 'Latest matches'),
      ...this.matches(v),
    ];
    return out;
  }

  private matches(v: AdminView, name = ''): HTMLElement[] {
    const rows = v.history.filter((m) => !name || m.names.includes(name)).map((m) => {
      const row = box(`match ${m.undone ? 'undone' : ''}`);
      const side = (i: 0 | 1) => {
        const d = box(m.winner === i ? 'won' : '', el('b', m.names[i]), el('em', m.change[i] > 0 ? `+${m.change[i]}` : `${m.change[i]}`));
        d.addEventListener('click', () => this.look(m.names[i]));
        return d;
      };
      const length = m.seconds ? `, ${Math.floor(m.seconds / 60)}:${String(m.seconds % 60).padStart(2, '0')}` : '';
      row.append(side(0), side(1), el('span', `${new Date(m.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}${length}${m.undone ? ', taken back' : m.winner < 0 ? ", didn't count" : ''}`));
      if (m.canUndo) row.append(this.button('Undo', () => this.run({ do: 'undo', text: m.id }, 'Taken back: both have what they had before it.'), true));
      return row;
    });
    return rows.length ? rows : [el('p', 'No ranked matches.')];
  }

  private reports(v: AdminView): HTMLElement[] {
    if (!v.inbox.length) return [el('p', 'Nothing. All quiet.')];
    return v.inbox.map((l) => {
      const what = l.kind === 'player' ? `${l.about}, says ${l.who}` : l.kind === 'crash' ? `Crash, ${l.n}x` : `Bug, from ${l.who || 'someone'}`;
      const done = this.button('Done', () => this.run({ do: 'handled', n: l.id }, 'Gone.'));
      const buttons = l.kind === 'player' ? [this.button('Look at them', () => this.look(l.about)), done] : [done];
      return this.card(what, `${new Date(l.at).toLocaleString()}\n${l.text}`, ...buttons);
    });
  }

  private tools(v: AdminView): HTMLElement[] {
    const text = Object.assign(document.createElement('input'), { maxLength: 160, placeholder: 'Your message', className: 'long' });
    return [
      this.card('Tell everyone', 'Pops up for everybody who is online right now.', text, this.button('Send', () => this.run({ do: 'notice', text: text.value }, 'Sent.'))),
      this.card('Try things out', 'The test lab plays with any rules you like. "Every number" opens the panel with all of them.', this.button('Test lab', this.actions.lab), this.button('Every number', this.actions.numbers)),
      el('h3', 'What admins did'),
      ...(v.log.length ? v.log.map((l) => box('fact', `${l.who} ${l.what}`, el('span', new Date(l.at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })))) : [el('p', 'Nothing yet.')]),
    ];
  }

  // --------------------------------------------------------------- parts ----

  private card(title: string, about: string, ...controls: HTMLElement[]): HTMLElement {
    const d = box('admin-card', box('', el('b', title), el('p', about)));
    if (controls.length) d.append(box('controls', ...controls));
    return d;
  }

  /** A number, and a button that does something with it. */
  private amount(start: number, label: string, go: (n: number) => void): HTMLElement {
    const input = Object.assign(document.createElement('input'), { type: 'number', value: String(start) });
    input.addEventListener('keydown', (e) => e.key === 'Enter' && go(Math.trunc(Number(input.value) || 0)));
    return box('amount', input, this.button(label, () => go(Math.trunc(Number(input.value) || 0))));
  }

  /** `twice` = ask "Sure?" first. */
  private button(label: string, go: () => void, twice = false): HTMLElement {
    const b = el('button', label);
    b.addEventListener('click', () => {
      if (!twice || b.textContent === 'Sure?') return go();
      playSound('ui_click');
      b.textContent = 'Sure?';
      setTimeout(() => (b.textContent = label), 3000);
    });
    return b;
  }
}
