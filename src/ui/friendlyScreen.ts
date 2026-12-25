/**
 * Friendly match: your room. It opens by itself; invite a friend from the panel (friendsPanel.ts), or send
 * anyone the code or link (that also works without an account).
 */
import { playSound } from '../audio/sfx.ts';
import { Screen } from './screen.ts';

export interface FriendlyActions {
  /** Open the friends panel. */
  friends: () => void;
  join: (code: string) => void;
  rules: () => void;
  back: () => void;
  copy: (text: string) => Promise<boolean>;
}

export class FriendlyScreen extends Screen {
  private room: { code: string; link: string } | null = null;

  constructor(parent: HTMLElement, actions: FriendlyActions) {
    super(
      parent,
      `<div class="menu-box friendly">
        <h1>Friendly match</h1>
        <div class="two">
          <section>
            <h2>Your room</h2>
            <div class="room-code" data-id="code"></div>
            <div class="status" data-id="status"></div>
            <button class="primary" data-id="friends">Invite a friend</button>
            <div class="row"><button data-id="copyLink">Copy link</button><button data-id="copyCode">Copy code</button></div>
          </section>
          <section>
            <h2>Got a code?</h2>
            <form data-id="join"><input class="link" data-id="joinCode" maxlength="5" placeholder="ABCDE" autocomplete="off" spellcheck="false"><button>Join</button></form>
            <h2>Rules</h2>
            <button class="rules-strip" data-id="rules"></button>
            <p class="label">Your two computers connect directly, so only play with people you trust.</p>
          </section>
        </div>
        <button data-id="back">Back</button>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.el('friends').addEventListener('click', () => {
      playSound('ui_click');
      actions.friends();
    });
    this.onClick('rules', actions.rules);
    const copy = (what: 'link' | 'code') => {
      if (this.room) void actions.copy(this.room[what]).then((ok) => this.setStatus(ok ? `Copied the ${what}. Waiting for someone to join...` : 'The browser blocked copying: write the code down.'));
    };
    this.onClick('copyLink', () => copy('link'));
    this.onClick('copyCode', () => copy('code'));
    const code = this.el<HTMLInputElement>('joinCode');
    code.addEventListener('input', () => (code.value = code.value.toUpperCase()));
    this.el('join').addEventListener('submit', (e) => {
      e.preventDefault();
      playSound('ui_click');
      if (code.value.trim()) actions.join(code.value.trim());
    });
  }

  open(rules: string[]): void {
    this.setRules(rules);
    this.el<HTMLInputElement>('joinCode').value = '';
    this.show();
  }

  /** Null = still opening. */
  setRoom(room: { code: string; link: string } | null): void {
    this.room = room;
    this.el('code').textContent = room?.code ?? '.....';
    for (const id of ['copyLink', 'copyCode']) this.el<HTMLButtonElement>(id).disabled = !room;
    this.setStatus(room ? 'Waiting for someone to join...' : 'Opening your room...');
  }

  setStatus(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  setRules(words: string[]): void {
    this.el('rules').innerHTML = '<b>Rules</b><span></span><i>Change</i>';
    this.el('rules').querySelector('span')!.textContent = words.join(', ') || 'Normal';
  }
}
