/**
 * Friendly match: your room, for a 1v1 or a 2v2 (with its four seats). It opens by itself; invite a friend from the panel (friendsPanel.ts), or send
 * anyone the code or link (that also works without an account).
 */
import { playSound } from '../audio/sfx.ts';
import type { RoomState } from '../net/protocol.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import { BACK, Screen } from './screen.ts';

export interface FriendlyActions {
  /** Open the friends panel. */
  friends: () => void;
  join: (code: string) => void;
  rules: () => void;
  back: () => void;
  copy: (text: string) => Promise<boolean>;
  /** 1v1 or 2v2? */
  mode: (teams: boolean) => void;
  // 2v2:
  sit: (seat: number) => void;
  addBot: (seat: number) => void;
  remove: (seat: number) => void;
  skill: (s: BotDifficulty) => void;
  mix: () => void;
  start: () => void;
}

export class FriendlyScreen extends Screen {
  private actions!: FriendlyActions;
  private room: { code: string; link: string } | null = null;

  constructor(parent: HTMLElement, actions: FriendlyActions) {
    super(
      parent,
      `<div class="menu-box friendly">
        <h1>${BACK}<span>Friendly match</span></h1>
        <div class="row modes" data-id="modes"><button class="chip" data-id="one">1v1</button><button class="chip" data-id="teams">2v2</button></div>
        <div class="two">
          <section>
            <h2 data-id="whose">Your room</h2>
            <div class="room-code" data-id="code"></div>
            <div class="status" data-id="status"></div>
            <button class="primary" data-id="friends">Invite a friend</button>
            <div class="row"><button data-id="copyLink">Copy link</button><button data-id="copyCode">Copy code</button></div>
          </section>
          <section>
            <h2 data-id="gotCode">Got a code?</h2>
            <form data-id="join"><input class="link" data-id="joinCode" maxlength="5" placeholder="ABCDE" autocomplete="off" spellcheck="false"><button>Join</button></form>
            <button class="rules-strip" data-id="rules"></button>
            <p class="label">Computers connect directly when they can, so only play with people you trust.</p>
          </section>
        </div>
        <div data-id="room" hidden>
          <div class="two seats">
            <section><h2>Team 1</h2><div data-id="team0"></div></section>
            <section><h2>Team 2</h2><div data-id="team1"></div></section>
          </div>
          <div class="bot-options" data-id="bots"><span class="label">Bot skill</span><div class="row" data-id="skill"></div></div>
          <div class="row" data-id="hostRow"><button data-id="mix">Mix the teams</button><button class="primary" data-id="start">Choose fighters</button></div>
        </div>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('one', () => actions.mode(false));
    this.onClick('teams', () => actions.mode(true));
    this.onClick('mix', actions.mix);
    this.onClick('start', actions.start);
    this.actions = actions;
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

  open(rules: string[], teams = false): void {
    this.setRules(rules);
    this.setMode(teams);
    this.el<HTMLInputElement>('joinCode').value = '';
    this.show();
  }

  /** `host` = it's our room. */
  private setMode(teams: boolean, host = true): void {
    this.el('one').classList.toggle('selected', !teams);
    this.el('teams').classList.toggle('selected', teams);
    this.el('modes').hidden = !host;
    this.el('room').hidden = true; // (until there is one: setSeats)
    this.el('whose').textContent = host ? 'Your room' : "Your friend's room";
    for (const id of ['gotCode', 'join', 'friends']) this.el(id).hidden = !host;
  }

  /** 2v2: who sits where. */
  setSeats(room: RoomState, mySeat: number, host: boolean): void {
    this.setMode(true, host);
    this.el('room').hidden = false;
    for (const id of ['bots', 'hostRow']) this.el(id).hidden = !host;
    const button = (label: string, className: string, go: (() => void) | null) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.className = className;
      b.disabled = !go;
      b.addEventListener('click', () => {
        playSound('ui_click');
        go?.();
      });
      return b;
    };
    for (const team of [0, 1])
      this.el(`team${team}`).replaceChildren(
        ...[0, 1].map((i) => {
          const at = team * 2 + i;
          const s = room.seats[at];
          const row = document.createElement('div');
          row.className = `seat ${s ? '' : 'free'} ${at === mySeat ? 'mine' : ''}`;
          if (s) {
            const skill = BOT_DIFFICULTIES.find((d) => d.id === room.skill)!.name;
            row.append(Object.assign(document.createElement('b'), { textContent: s.name }), Object.assign(document.createElement('span'), { textContent: at === mySeat ? 'You' : s.bot ? skill : s.away ? 'Connection lost...' : '' }));
            if (host && at !== mySeat) row.append(button('Remove', '', () => this.actions.remove(at)));
          } else {
            row.append(button('Sit here', 'free', () => this.actions.sit(at)));
            if (host) row.append(button('Add bot', '', () => this.actions.addBot(at)));
          }
          return row;
        }),
      );
    this.el('skill').replaceChildren(...BOT_DIFFICULTIES.map((d) => button(d.name, `chip ${d.id === room.skill ? 'selected' : ''}`, () => this.actions.skill(d.id))));
    const free = room.seats.filter((s) => !s).length;
    this.el<HTMLButtonElement>('start').disabled = free > 0;
    this.setStatus(free ? `${4 - free} of 4 here.${host ? ' Invite friends or add bots.' : ' Waiting for more...'}` : host ? 'Everyone is here. Choose fighters!' : 'Everyone is here. Waiting for the host to start...');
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

  setRules(words: string[], editable = true): void {
    this.el('rules').innerHTML = `<b>Rules</b><span></span><i>${editable ? 'Change' : 'Look'}</i>`;
    this.el('rules').querySelector('span')!.textContent = words.join(', ') || 'Normal';
  }
}
