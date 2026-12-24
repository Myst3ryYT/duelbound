/**
 * Friendly match: your friends on the left, your room on the right. The room opens by itself; invite
 * a friend from the list, or send anyone the code or link (that also works without an account).
 */
import { NAME_HELP } from '../config/names.ts';
import { rankOf } from '../config/ranks.ts';
import type { FriendList } from '../net/serverProtocol.ts';
import { changeFriend, friends, profile } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { Screen } from './screen.ts';

const STATE = { online: 'Online', busy: 'In a match', offline: 'Offline' };

export interface FriendlyActions {
  invite: (name: string) => void;
  join: (code: string) => void;
  rules: () => void;
  login: () => void;
  back: () => void;
  copy: (text: string) => Promise<boolean>;
}

export class FriendlyScreen extends Screen {
  private room: { code: string; link: string } | null = null;
  private invited = new Set<string>();
  private list: FriendList | null = null;

  constructor(parent: HTMLElement, private actions: FriendlyActions) {
    super(
      parent,
      `<div class="menu-box friendly">
        <h1>Friendly match</h1>
        <div class="two">
          <section>
            <h2>Friends</h2>
            <div data-id="loggedOut" hidden><p>Log in to keep a friends list and invite people with one click.</p><button data-id="login">Log in or sign up</button></div>
            <div data-id="loggedIn">
              <form data-id="add"><input class="link" data-id="name" maxlength="14" placeholder="Add someone by name" title="${NAME_HELP}" autocomplete="off" spellcheck="false"><button>Add</button></form>
              <div class="status" data-id="friendStatus"></div>
              <div class="people" data-id="people"></div>
            </div>
          </section>
          <section>
            <h2>Your room</h2>
            <div class="room-code" data-id="code"></div>
            <div class="row"><button data-id="copyLink">Copy link</button><button data-id="copyCode">Copy code</button></div>
            <div class="status" data-id="status"></div>
            <button class="rules-strip" data-id="rules"></button>
            <h2>Got a code?</h2>
            <form data-id="join"><input class="link" data-id="joinCode" maxlength="5" placeholder="ABCDE" autocomplete="off" spellcheck="false"><button>Join</button></form>
          </section>
        </div>
        <button data-id="back">Back</button>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('login', actions.login);
    this.onClick('rules', actions.rules);
    const copy = (what: 'link' | 'code') => {
      if (this.room) void actions.copy(this.room[what]).then((ok) => this.setStatus(ok ? `Copied the ${what}. Waiting for someone to join...` : 'The browser blocked copying: write the code down.'));
    };
    this.onClick('copyLink', () => copy('link'));
    this.onClick('copyCode', () => copy('code'));
    const code = this.el<HTMLInputElement>('joinCode');
    code.addEventListener('input', () => (code.value = code.value.toUpperCase()));
    this.onSubmit('join', () => code.value.trim() && actions.join(code.value.trim()));
    this.onSubmit('add', () => {
      const name = this.el<HTMLInputElement>('name');
      if (name.value.trim()) void this.change({ add: name.value.trim() }).then((ok) => ok && (name.value = ''));
    });
  }

  private onSubmit(id: string, fn: () => void): void {
    this.el(id).addEventListener('submit', (e) => {
      e.preventDefault();
      playSound('ui_click');
      fn();
    });
  }

  open(rules: string[]): void {
    this.setRules(rules);
    this.el<HTMLInputElement>('joinCode').value = '';
    this.friendSays('');
    this.show();
    this.refresh();
  }

  /** Null = still opening. */
  setRoom(room: { code: string; link: string } | null): void {
    if (room?.code !== this.room?.code) this.invited.clear();
    this.room = room;
    this.el('code').textContent = room?.code ?? '.....';
    for (const id of ['copyLink', 'copyCode']) this.el<HTMLButtonElement>(id).disabled = !room;
    this.setStatus(room ? 'Waiting for someone to join...' : 'Opening your room...');
    this.showPeople();
  }

  setStatus(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  setRules(words: string[]): void {
    this.el('rules').innerHTML = '<b>Rules</b><span></span><i>Change</i>';
    this.el('rules').querySelector('span')!.textContent = words.join(', ') || 'Normal';
  }

  /** Get the friends list again. */
  refresh(): void {
    const me = profile();
    this.el('loggedOut').hidden = !!me;
    this.el('loggedIn').hidden = !me;
    if (!me) return;
    void friends().then((l) => this.setList(l)).catch((e: Error) => this.friendSays(e.message, true));
  }

  setList(list: FriendList): void {
    this.list = list;
    this.showPeople();
  }

  private friendSays(text: string, error = false): void {
    this.el('friendStatus').textContent = text;
    this.el('friendStatus').classList.toggle('error', error);
  }

  private async change(what: { add: string } | { remove: string }): Promise<boolean> {
    try {
      this.setList(await changeFriend(what));
      this.friendSays('add' in what ? (this.list!.friends.some((f) => f.name.toLowerCase() === what.add.toLowerCase()) ? `You and ${what.add} are friends.` : `Asked ${what.add}. They'll see it here.`) : '');
      return true;
    } catch (err) {
      this.friendSays((err as Error).message, true);
      return false;
    }
  }

  private showPeople(): void {
    const box = this.el('people');
    const l = this.list;
    if (!l) return;
    const rows: HTMLElement[] = [];
    for (const name of l.asks) rows.push(this.person('ask', name, 'Wants to be friends', [['Yes', () => void this.change({ add: name })], ['No', () => void this.change({ remove: name })]]));
    for (const f of l.friends) {
      const sent = this.invited.has(f.name);
      const buttons: [string, (() => void) | null][] = [];
      if (f.state !== 'offline') buttons.push([sent ? 'Invited' : 'Invite', this.room && !sent && f.state === 'online' ? () => this.invite(f.name) : null]);
      buttons.push(['X', () => this.remove(f.name)]);
      rows.push(this.person(f.state, f.name, `${STATE[f.state]}, ${rankOf(f.dp).name}`, buttons));
    }
    for (const name of l.sent) rows.push(this.person('sent', name, "Hasn't answered yet", [['X', () => void this.change({ remove: name })]]));
    if (!rows.length) {
      const p = document.createElement('p');
      p.textContent = 'Nobody here yet. Add someone by the name of their account.';
      rows.push(p);
    }
    box.replaceChildren(...rows);
  }

  private invite(name: string): void {
    this.invited.add(name);
    this.actions.invite(name);
    this.setStatus(`Invited ${name}. Waiting for them...`);
    this.showPeople();
    setTimeout(() => this.invited.delete(name) && this.showPeople(), 20_000); // (you can ask again after a while)
  }

  /** Two clicks, so nobody loses a friend by accident. */
  private sure = '';
  private remove(name: string): void {
    if (this.sure === name) return void this.change({ remove: name });
    this.sure = name;
    this.friendSays(`Press X again to remove ${name} from your friends.`);
    setTimeout(() => (this.sure = ''), 4000);
  }

  private person(state: string, name: string, about: string, buttons: [string, (() => void) | null][]): HTMLElement {
    const row = document.createElement('div');
    row.className = `person ${state}`;
    const who = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = name;
    const s = document.createElement('span');
    s.textContent = about;
    who.append(b, s);
    row.append(who);
    for (const [label, go] of buttons) {
      const x = document.createElement('button');
      x.textContent = label;
      x.disabled = !go;
      if (label === 'X') x.title = 'Remove';
      x.addEventListener('click', () => {
        playSound('ui_click');
        go?.();
      });
      row.append(x);
    }
    return row;
  }
}
