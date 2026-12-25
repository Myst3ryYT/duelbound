/**
 * Your player icon in the top right corner. Clicking it slides a panel in from the right: who you are,
 * your friends and what they're doing, and a button to invite them.
 */
import { NAME_HELP } from '../config/names.ts';
import { tierOf } from '../config/ranks.ts';
import type { FriendList } from '../net/serverProtocol.ts';
import { changeFriend, friends, profile } from '../net/account.ts';
import { playSound } from '../audio/sfx.ts';
import { drawHead } from './uiFeel.ts';

const STATE = { online: 'Online', busy: 'In a match', offline: 'Offline' };

export interface PanelActions {
  /** Ask a friend into our room (opens one if needed). */
  invite: (name: string) => void;
  account: () => void;
  locker: () => void;
}

export class FriendsPanel {
  private root = document.createElement('div');
  private list: FriendList | null = null;
  private invited = new Set<string>();
  private face = ''; // whose face still has to be drawn

  constructor(parent: HTMLElement, private actions: PanelActions) {
    this.root.className = 'friends-panel';
    this.root.innerHTML = `
      <button class="me-button" data-id="me" title="You and your friends"><canvas width="21" height="21"></canvas><i data-id="count"></i></button>
      <div class="drawer" data-id="drawer" inert>
        <header><canvas width="21" height="21"></canvas><div><b data-id="who"></b><span data-id="about"></span></div><button data-id="close" title="Close">X</button></header>
        <div class="row"><button data-id="account"></button><button data-id="locker">Locker</button></div>
        <h2>Friends</h2>
        <form data-id="add"><input data-id="name" maxlength="14" placeholder="Add someone by name" title="${NAME_HELP}" autocomplete="off" spellcheck="false"><button>Add</button></form>
        <div class="status" data-id="status"></div>
        <div class="people" data-id="people"></div>
      </div>`;
    parent.appendChild(this.root);
    const click = (id: string, fn: () => void) =>
      this.el(id).addEventListener('click', () => {
        playSound('ui_click');
        fn();
      });
    click('me', () => this.open(!this.isOpen));
    click('close', () => this.open(false));
    click('account', () => actions.account());
    click('locker', () => actions.locker());
    this.el('add').addEventListener('submit', (e) => {
      e.preventDefault();
      const box = this.el<HTMLInputElement>('name');
      if (box.value.trim()) void this.change({ add: box.value.trim() }).then((ok) => ok && (box.value = ''));
    });
    window.addEventListener('keydown', (e) => e.key === 'Escape' && this.open(false));
    // A click anywhere else closes it.
    window.addEventListener('pointerdown', (e) => this.isOpen && !this.root.contains(e.target as Node) && this.open(false));
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`[data-id="${id}"]`) as T;
  }

  get isOpen(): boolean {
    return this.root.classList.contains('open');
  }

  /** Is the icon there at all? (Not while fighting.) Set every frame. */
  set visible(on: boolean) {
    this.root.hidden = !on;
    if (!on) this.open(false);
    else if (this.face && [...this.root.querySelectorAll('canvas')].every((c) => drawHead(c, this.face, profile()?.look))) this.face = '';
  }

  open(on: boolean): void {
    if (on === this.isOpen) return;
    this.root.classList.toggle('open', on);
    this.el('drawer').inert = !on;
    if (!on) return;
    this.say('');
    if (profile()) void friends().then((l) => this.setList(l)).catch((e: Error) => this.say(e.message, true));
  }

  /** Who's logged in. `classId` = whose face is on the icon. */
  refresh(classId: string): void {
    const me = profile();
    this.face = classId;
    this.el('who').textContent = me?.name ?? 'Not logged in';
    this.el('about').textContent = me ? `${tierOf(me.dp).name}, ${me.coins} coins` : 'For ranked, friends and the shop';
    this.el('account').textContent = me ? 'Account' : 'Log in or sign up';
    this.el('locker').hidden = this.el('add').hidden = !me;
    if (me) return;
    this.list = null;
    this.showPeople();
  }

  setList(list: FriendList): void {
    this.list = list;
    this.showPeople();
  }

  /** The room they were invited to is gone: they can be asked again. */
  forgetInvites(): void {
    this.invited.clear();
    this.showPeople();
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async change(what: { add: string } | { remove: string }): Promise<boolean> {
    try {
      this.setList(await changeFriend(what));
      this.say('add' in what ? (this.list!.friends.some((f) => f.name.toLowerCase() === what.add.toLowerCase()) ? `You and ${what.add} are friends.` : `Asked ${what.add}. They'll see it here.`) : '');
      return true;
    } catch (err) {
      this.say((err as Error).message, true);
      return false;
    }
  }

  private showPeople(): void {
    const l = this.list;
    const online = l?.friends.filter((f) => f.state !== 'offline').length ?? 0;
    const count = this.el('count');
    count.textContent = l?.asks.length ? '!' : online ? String(online) : '';
    count.className = l?.asks.length ? 'new' : '';
    const rows: HTMLElement[] = [];
    for (const name of l?.asks ?? []) rows.push(this.person('ask', name, 'Wants to be friends', [['Yes', () => void this.change({ add: name })], ['No', () => void this.change({ remove: name })]]));
    for (const f of l?.friends ?? []) {
      const sent = this.invited.has(f.name);
      const buttons: [string, (() => void) | null][] = [];
      if (f.state !== 'offline') buttons.push([sent ? 'Invited' : 'Invite', !sent && f.state === 'online' ? () => this.invite(f.name) : null]);
      buttons.push(['X', () => this.remove(f.name)]);
      rows.push(this.person(f.state, f.name, `${STATE[f.state]}, ${tierOf(f.dp).name}`, buttons));
    }
    for (const name of l?.sent ?? []) rows.push(this.person('sent', name, "Hasn't answered yet", [['X', () => void this.change({ remove: name })]]));
    if (!rows.length) rows.push(Object.assign(document.createElement('p'), { textContent: profile() ? 'Nobody here yet. Add someone by the name of their account.' : 'With an account you can add friends and invite them with one click.' }));
    this.el('people').replaceChildren(...rows);
  }

  private invite(name: string): void {
    this.actions.invite(name); // (may open a new room, which forgets the earlier invites)
    this.invited.add(name);
    this.say(`Invited ${name}.`);
    this.showPeople();
    setTimeout(() => this.invited.delete(name) && this.showPeople(), 20_000); // (you can ask again after a while)
  }

  /** Two clicks, so nobody loses a friend by accident. */
  private sure = '';
  private remove(name: string): void {
    if (this.sure === name) return void this.change({ remove: name });
    this.sure = name;
    this.say(`Press X again to remove ${name} from your friends.`);
    setTimeout(() => (this.sure = ''), 4000);
  }

  private person(state: string, name: string, about: string, buttons: [string, (() => void) | null][]): HTMLElement {
    const row = document.createElement('div');
    row.className = `person ${state}`;
    const who = document.createElement('div');
    who.append(Object.assign(document.createElement('b'), { textContent: name }), Object.assign(document.createElement('span'), { textContent: about }));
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
