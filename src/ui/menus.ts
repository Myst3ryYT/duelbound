/**
 * Menu screens (plain HTML on top of the game canvas):
 *  - MainMenu        fight a bot / host / join / training
 *  - HostScreen      shows the room code and share link while waiting for a friend
 *  - JoinScreen      type a room code
 *  - CharacterSelect pick a class (and, vs the bot, its class and difficulty)
 *  - MessageScreen   a simple notice with an OK button
 *
 * Text on buttons and titles can be changed right here.
 */
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import type { Keybinds } from '../config/keybinds.ts';
import { ACTIONS } from '../sim/types.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { classInfo } from './classInfo.ts';
import { drawPortrait } from './uiFeel.ts';
import { ICON_FILE } from '../config/assets.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';

/** Base for a full-screen menu layer. */
class Screen {
  protected root: HTMLDivElement;
  constructor(parent: HTMLElement, html: string, extraClass = '') {
    this.root = document.createElement('div');
    this.root.className = `screen ${extraClass}`;
    this.root.hidden = true;
    this.root.innerHTML = html;
    parent.appendChild(this.root);
  }
  protected el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`[data-id="${id}"]`) as T;
  }
  protected onClick(id: string, fn: () => void): void {
    this.el(id).addEventListener('click', () => {
      playSound('ui_click');
      fn();
    });
  }
  show(): void {
    this.root.hidden = false;
  }
  hide(): void {
    this.root.hidden = true;
  }
  get isOpen(): boolean {
    return !this.root.hidden;
  }
}

// ------------------------------------------------------------------ main ----

export class MainMenu extends Screen {
  constructor(parent: HTMLElement, actions: { host: () => void; join: () => void; bot: () => void; training: () => void }) {
    super(
      parent,
      `<div class="home">
        <img class="logo" src="${import.meta.env.BASE_URL}art/logo.png" alt="Duelbound" draggable="false">
        <div class="tagline">This town ain't big enough for the both of you</div>
        <button class="primary" data-id="bot">Fight a bot</button>
        <button data-id="host">Host a duel</button>
        <button data-id="join">Join a duel</button>
        <button data-id="training">Training yard</button>
      </div>`,
      'home-screen',
    );
    this.onClick('host', actions.host);
    this.onClick('join', actions.join);
    this.onClick('bot', actions.bot);
    this.onClick('training', actions.training);
  }
}

// ------------------------------------------------------------------ host ----

export class HostScreen extends Screen {
  private copyLink: () => void = () => {};
  private copyCode: () => void = () => {};

  constructor(parent: HTMLElement, onCancel: () => void) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1>Host a duel</h1>
        <div class="status" data-id="status">Opening room...</div>
        <div data-id="details" hidden>
          <div class="label">Room code</div>
          <div class="room-code" data-id="code"></div>
          <div class="label">Share this link</div>
          <input class="link" data-id="link" readonly>
          <div class="row">
            <button data-id="copyLink">Copy link</button>
            <button data-id="copyCode">Copy code</button>
          </div>
          <div class="status" data-id="waiting">Waiting for a friend to join...</div>
        </div>
        <button data-id="cancel">Cancel</button>
      </div>`,
    );
    this.onClick('cancel', onCancel);
    this.onClick('copyLink', () => this.copyLink());
    this.onClick('copyCode', () => this.copyCode());
  }

  showOpening(): void {
    this.el('status').textContent = 'Opening room...';
    this.el('status').classList.remove('error');
    this.el('details').hidden = true;
    this.show();
  }

  showRoom(code: string, link: string, copy: (text: string) => Promise<boolean>): void {
    this.el('status').textContent = '';
    this.el('details').hidden = false;
    this.el('code').textContent = code;
    this.el<HTMLInputElement>('link').value = link;
    this.el('waiting').textContent = 'Waiting for a friend to join...';
    const flash = (ok: boolean, what: string) => (this.el('waiting').textContent = ok ? `${what} copied!` : 'Copy blocked by the browser: select it and copy by hand.');
    this.copyLink = () => void copy(link).then((ok) => flash(ok, 'Link'));
    this.copyCode = () => void copy(code).then((ok) => flash(ok, 'Code'));
    this.show();
  }

  showError(message: string): void {
    this.el('status').textContent = message;
    this.el('status').classList.add('error');
    this.el('details').hidden = true;
    this.show();
  }
}

// ------------------------------------------------------------------ join ----

export class JoinScreen extends Screen {
  constructor(parent: HTMLElement, actions: { join: (code: string) => void; back: () => void }) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1>Join a duel</h1>
        <div class="label">Room code</div>
        <input class="code-input" data-id="code" maxlength="5" placeholder="ABCDE" autocomplete="off" spellcheck="false">
        <button data-id="join">Join</button>
        <div class="status" data-id="status"></div>
        <button data-id="back">Back</button>
      </div>`,
    );
    const input = this.el<HTMLInputElement>('code');
    const go = () => {
      if (input.value.trim().length > 0) actions.join(input.value);
    };
    this.onClick('join', go);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') go();
    });
    input.addEventListener('input', () => (input.value = input.value.toUpperCase()));
    this.onClick('back', actions.back);
  }

  open(code = ''): void {
    const input = this.el<HTMLInputElement>('code');
    input.value = code;
    this.setStatus('');
    this.setBusy(false);
    this.show();
    input.focus();
  }

  setStatus(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  setBusy(busy: boolean): void {
    this.el<HTMLButtonElement>('join').disabled = busy;
    this.el<HTMLInputElement>('code').disabled = busy;
  }
}

// -------------------------------------------------------- character select ----

export type CharSelectMode = 'training' | 'bot' | 'online';

export interface CharSelection {
  classId: string;
  botClass: string; // 'random' or a class id
  difficulty: BotDifficulty;
}

export class CharacterSelect extends Screen {
  private mode: CharSelectMode = 'training';
  private sel: CharSelection = { classId: CLASS_ORDER[0], botClass: 'random', difficulty: 'normal' };
  private ready = false;
  private handlers: {
    confirm: (sel: CharSelection) => void;
    change: (classId: string, ready: boolean) => void;
    back: () => void;
  } = { confirm: () => {}, change: () => {}, back: () => {} };

  constructor(parent: HTMLElement, private keybinds: Keybinds) {
    super(
      parent,
      `<div class="menu-box select">
        <h1 data-id="title"></h1>
        <div class="select-main">
          <div class="cards" data-id="cards"></div>
          <div class="details" data-id="details"></div>
        </div>
        <div class="bot-options" data-id="botOptions">
          <span class="label">Bot plays</span><div class="row" data-id="botClasses"></div>
          <span class="label">Skill</span><div class="row" data-id="difficulty"></div>
        </div>
        <div class="row bottom">
          <button data-id="back">Back</button>
          <div class="status" data-id="opponent"></div>
          <button class="primary" data-id="confirm">Confirm</button>
        </div>
      </div>`,
    );
    this.onClick('back', () => this.handlers.back());
    this.onClick('confirm', () => {
      if (this.mode === 'online') {
        this.ready = !this.ready;
        this.handlers.change(this.sel.classId, this.ready);
        this.refresh();
      } else this.handlers.confirm({ ...this.sel });
    });
  }

  /** Open the screen. `onChange` is for online (every pick/ready change), `onConfirm` for training/bot. */
  open(
    mode: CharSelectMode,
    initial: Partial<CharSelection>,
    handlers: { confirm?: (sel: CharSelection) => void; change?: (classId: string, ready: boolean) => void; back: () => void },
  ): void {
    this.mode = mode;
    this.sel = { ...this.sel, ...initial };
    this.ready = false;
    this.handlers = { confirm: handlers.confirm ?? (() => {}), change: handlers.change ?? (() => {}), back: handlers.back };
    this.el('title').textContent = 'Pick your fighter';
    this.el('botOptions').hidden = mode !== 'bot';
    this.el('opponent').textContent = mode === 'online' ? 'Opponent is choosing...' : '';
    this.buildCards();
    this.refresh();
    this.show();
    this.animate();
  }

  /** The picked fighter walks on the spot; the others stand around. */
  private animate = (): void => {
    if (!this.isOpen) return;
    const t = performance.now() / 1000;
    for (const c of this.root.querySelectorAll<HTMLCanvasElement>('.card canvas')) drawPortrait(c, c.dataset.pic!, t, c.dataset.pic === this.sel.classId);
    requestAnimationFrame(this.animate);
  };

  /** Online: show what the other player is doing. */
  setOpponent(classId: string, ready: boolean): void {
    const name = getClass(classId)?.name ?? classId;
    this.el('opponent').textContent = ready ? `Opponent is ready as ${name}.` : `Opponent is choosing... (${name})`;
  }

  private buildCards(): void {
    const cards = this.el('cards');
    cards.innerHTML = '';
    for (const id of CLASS_ORDER) {
      const card = document.createElement('button');
      card.className = 'card';
      card.dataset.cls = id;
      card.style.setProperty('--theme', classInfo(id).color);
      const pic = document.createElement('canvas');
      pic.width = 16;
      pic.height = 21;
      pic.dataset.pic = id;
      const name = document.createElement('div');
      name.className = 'card-name';
      name.textContent = getClass(id)!.name;
      card.append(pic, name);
      card.addEventListener('click', () => {
        playSound('ui_click');
        this.sel.classId = id;
        if (this.mode === 'online') {
          this.ready = false;
          this.handlers.change(id, false);
        }
        this.refresh();
      });
      cards.appendChild(card);
    }

    const botRow = this.el('botClasses');
    botRow.innerHTML = '';
    for (const id of ['random', ...CLASS_ORDER]) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.bot = id;
      b.textContent = id === 'random' ? 'Anyone' : getClass(id)!.name;
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.sel.botClass = id;
        this.refresh();
      });
      botRow.appendChild(b);
    }
    const diffRow = this.el('difficulty');
    diffRow.innerHTML = '';
    for (const d of BOT_DIFFICULTIES) {
      const b = document.createElement('button');
      b.className = 'chip';
      b.dataset.diff = d.id;
      b.textContent = d.name;
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.sel.difficulty = d.id;
        this.refresh();
      });
      diffRow.appendChild(b);
    }
  }

  /** The right-hand side: ratings and what every button does. */
  private showDetails(): void {
    const cls = getClass(this.sel.classId);
    if (!cls) return;
    const info = classInfo(cls.id);
    const stars = (label: string, value: number) => {
      const n = Math.max(0, Math.min(5, Math.round(value)));
      return `<div><span>${label}</span><b class="stars">${'★'.repeat(n)}<i>${'★'.repeat(5 - n)}</i></b></div>`;
    };
    const moves = ACTIONS.map((slot) => {
      const a = cls.abilities[slot];
      return `<li><img src="${ICON_FILE(a.icon)}" alt=""><div><b>${a.name}</b> <kbd>${keyLabel(this.keybinds[slot][0])}</kbd><p>${info.moves[slot]}</p></div></li>`;
    }).join('');
    const box = this.el('details');
    box.style.setProperty('--theme', info.color);
    box.innerHTML = `<h2>The ${cls.name}</h2><div class="tagline">${info.tagline}</div>
      <div class="ratings">${stars('Damage', cls.ratings.damage)}${stars('Mobility', cls.ratings.mobility)}${stars('Defense', cls.ratings.defense)}${stars('Difficulty', cls.ratings.difficulty)}</div>
      <ul>${moves}</ul>
      <div class="combo"><b>Try this:</b> ${info.combo}</div>`;
  }

  private refresh(): void {
    this.showDetails();
    for (const c of this.root.querySelectorAll<HTMLElement>('.card')) c.classList.toggle('selected', c.dataset.cls === this.sel.classId);
    for (const c of this.root.querySelectorAll<HTMLElement>('[data-bot]')) c.classList.toggle('selected', c.dataset.bot === this.sel.botClass);
    for (const c of this.root.querySelectorAll<HTMLElement>('[data-diff]')) c.classList.toggle('selected', c.dataset.diff === this.sel.difficulty);
    const confirm = this.el('confirm');
    confirm.textContent = this.mode === 'online' ? (this.ready ? 'Ready!' : 'Ready up') : 'Start';
    confirm.classList.toggle('selected', this.ready);
  }
}

// --------------------------------------------------------------- message ----

export class MessageScreen extends Screen {
  private ok: () => void = () => {};

  constructor(parent: HTMLElement) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1 data-id="title"></h1>
        <div class="status" data-id="text"></div>
        <button data-id="ok">OK</button>
      </div>`,
    );
    this.onClick('ok', () => this.ok());
  }

  open(title: string, text: string, onOk: () => void): void {
    this.el('title').textContent = title;
    this.el('text').textContent = text;
    this.ok = onOk;
    this.show();
  }
}
