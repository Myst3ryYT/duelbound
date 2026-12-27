/**
 * The admin panel: who plays, giving coins, banning, a message to everyone, and (for the owner) making
 * someone else admin. It's only a window onto the server, which checks every single request itself.
 */
import type { AdminView } from '../net/serverProtocol.ts';
import { adminDo, adminView, profile } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { BACK, Screen } from './screen.ts';

export class AdminScreen extends Screen {
  private find = '';
  private typing = 0;

  constructor(parent: HTMLElement, actions: { lab: () => void; numbers: () => void; back: () => void }) {
    super(
      parent,
      `<div class="menu-box admin">
        <h1>${BACK}<span>Admin</span></h1>
        <div class="figures" data-id="figures"></div>
        <form data-id="notice"><input class="link" data-id="text" maxlength="160" placeholder="Message to everyone who is online" autocomplete="off"><button>Send</button></form>
        <input class="link" data-id="find" maxlength="14" placeholder="Find a player" autocomplete="off" spellcheck="false">
        <div class="people" data-id="people"></div>
        <h2>Reports and bugs</h2>
        <div class="people inbox" data-id="inbox"></div>
        <div class="status" data-id="status"></div>
        <div class="row"><button data-id="numbers">Every number</button><button class="primary" data-id="lab">Test lab</button></div>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('lab', actions.lab);
    this.onClick('numbers', actions.numbers);
    const find = this.el<HTMLInputElement>('find');
    find.addEventListener('input', () => {
      this.find = find.value.trim();
      clearTimeout(this.typing);
      this.typing = window.setTimeout(() => void this.load(), 250);
    });
    this.el('notice').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.el<HTMLInputElement>('text');
      if (!text.value.trim()) return;
      void this.run({ do: 'notice', text: text.value }, 'Sent.').then(() => (text.value = ''));
    });
  }

  open(): void {
    this.say('');
    this.show();
    void this.load();
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async load(): Promise<void> {
    try {
      this.fill(await adminView(this.find));
    } catch (err) {
      this.say((err as Error).message, true);
    }
  }

  private look(name: string): void {
    playSound('ui_click');
    this.find = this.el<HTMLInputElement>('find').value = name;
    void this.load();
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

  private fill(v: AdminView): void {
    this.el('figures').innerHTML = [['Accounts', v.total], ['Online now', v.online], ['Ranked today', v.matches]].map(([k, n]) => `<div><b>${n}</b><span>${k}</span></div>`).join('');
    this.el('inbox').replaceChildren(
      ...v.inbox.map((l) => {
        const row = document.createElement('div');
        row.className = `person ${l.kind === 'player' ? 'ask' : l.kind === 'crash' ? 'busy' : 'online'}`;
        const words = document.createElement('div');
        const b = document.createElement('b');
        b.textContent = l.kind === 'player' ? `${l.about}, says ${l.who}` : l.kind === 'crash' ? `Crash, ${l.n}x` : `Bug, from ${l.who || 'someone'}`;
        const s = document.createElement('span');
        s.textContent = `${new Date(l.at).toLocaleString()}\n${l.text}`;
        words.append(b, s);
        row.append(words);
        if (l.kind === 'player') row.append(this.button('Find', 'Show them in the list above', () => this.look(l.about)));
        row.append(this.button('Done', 'Throw this away', () => this.run({ do: 'handled', n: l.id }, 'Gone.')));
        return row;
      }),
    );
    if (!v.inbox.length) this.el('inbox').textContent = 'Nothing. All quiet.';
    const owner = profile()?.role === 'owner';
    this.el('people').replaceChildren(
      ...v.players.map((p) => {
        const row = document.createElement('div');
        row.className = `person ${p.online ? 'online' : 'offline'} ${p.role ? 'boss' : ''}`;
        const who = document.createElement('div');
        const b = document.createElement('b');
        b.textContent = p.name + (p.role ? ` (${p.role})` : '') + (p.banned ? ' (banned)' : '');
        const s = document.createElement('span');
        s.textContent = `${p.dp} DP, ${p.wins} won, ${p.losses} lost, ${p.coins} coins`;
        who.append(b, s);
        row.append(who, this.button('+100', 'Give 100 coins', () => this.run({ do: 'coins', name: p.name, n: 100 }, `${p.name} got 100 coins.`)));
        row.append(this.button('Pardon', 'Let them play ranked again right away', () => this.run({ do: 'pardon', name: p.name }, `${p.name} may play ranked again.`)));
        if (owner && p.role !== 'owner')
          row.append(p.role ? this.button('Unadmin', '', () => this.run({ do: 'unadmin', name: p.name }, `${p.name} is no longer admin.`), true) : this.button('Make admin', '', () => this.run({ do: 'admin', name: p.name }, `${p.name} is admin now.`), true));
        if (p.role !== 'owner' && (owner || !p.role))
          row.append(p.banned ? this.button('Unban', '', () => this.run({ do: 'unban', name: p.name }, `${p.name} can play again.`)) : this.button('Ban', '', () => this.run({ do: 'ban', name: p.name }, `${p.name} is banned.`), true));
        return row;
      }),
    );
  }

  /** `twice` = ask "Sure?" first. */
  private button(label: string, title: string, go: () => void, twice = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.addEventListener('click', () => {
      if (twice && b.textContent !== 'Sure?') {
        playSound('ui_click');
        b.textContent = 'Sure?';
        setTimeout(() => (b.textContent = label), 3000);
      } else go();
    });
    return b;
  }
}
