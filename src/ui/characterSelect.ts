/**
 * Pick your fighter. A grid of small tiles (room for 20 and more), the picked one large underneath, and
 * everything they can do on the right. Against a bot you also pick who it plays and how good it is; online
 * it shows what the other player is up to and which rules you're playing with.
 */
import { ICON_FILE } from '../config/assets.ts';
import type { Keybinds } from '../config/keybinds.ts';
import { allowPath, ruleValue, type Rules } from '../config/rules.ts';
import { playSound } from '../audio/sfx.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { profile } from '../net/account.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { ACTIONS } from '../sim/types.ts';
import { classInfo } from './classInfo.ts';
import { BACK, Screen } from './screen.ts';
import { drawHead, drawPortrait } from './uiFeel.ts';

const PER_ROW = 5;
const FORM_SLOTS: string[] = ['primary', 'secondary', 'ability1']; // what changes with the Shifter's animal

export type CharSelectMode = 'training' | 'bot' | 'online';

export interface CharSelection {
  classId: string;
  botClass: string; // 'random' or a class id
  difficulty: BotDifficulty;
}

interface Person {
  name: string;
  classId: string;
  ready: boolean;
  mate: boolean; // on our side
}

interface Handlers {
  confirm?: (sel: CharSelection) => void; // training / bot
  change?: (classId: string, ready: boolean) => void; // online: every new pick and every "ready"
  rules?: () => void; // the rules strip was clicked (no strip without this)
  back: () => void;
}

export class CharacterSelect extends Screen {
  private mode: CharSelectMode = 'training';
  private sel: CharSelection = { classId: CLASS_ORDER[0], botClass: 'random', difficulty: 'normal' };
  private ready = false;
  private form = 0; // the Shifter: which animal's moves are shown
  private theirs: string[] = []; // what the other side has picked
  private people: Person[] = []; // online: everyone but us
  private rules: Rules = {};
  private handlers: Handlers = { back: () => {} };

  constructor(parent: HTMLElement, private keybinds: Keybinds) {
    super(
      parent,
      `<div class="menu-box select">
        <h1>${BACK}<span>Choose your fighter</span><small data-id="note"></small></h1>
        <button class="rules-strip" data-id="rules"></button>
        <div class="select-main">
          <div class="roster">
            <div class="tiles" data-id="tiles"></div>
            <div class="chosen"><canvas data-id="big" width="21" height="28"></canvas><b data-id="name"></b></div>
          </div>
          <div class="details" data-id="details"></div>
        </div>
        <div class="bot-options" data-id="botOptions">
          <span class="label">Bot plays</span><div class="tiles small" data-id="botClasses"></div>
          <span class="label">Skill</span><div class="row" data-id="difficulty"></div>
        </div>
        <div class="lineup" data-id="lineup"></div>
        <div class="row bottom">
          <button class="primary" data-id="confirm"></button>
        </div>
      </div>`,
    );
    this.onClick('back', () => this.handlers.back());
    this.onClick('rules', () => this.handlers.rules?.());
    this.onClick('confirm', () => {
      if (this.mode === 'online') {
        this.ready = !this.ready;
        this.handlers.change?.(this.sel.classId, this.ready);
        this.refresh();
      } else this.handlers.confirm?.({ ...this.sel });
    });
  }

  open(mode: CharSelectMode, initial: Partial<CharSelection>, handlers: Handlers): void {
    this.mode = mode;
    this.sel = { ...this.sel, ...initial };
    this.ready = false;
    this.theirs = [];
    this.people = [];
    this.form = 0;
    this.rules = {};
    this.handlers = handlers;
    this.setNote('');
    this.el('botOptions').hidden = mode !== 'bot';
    this.el('rules').hidden = !handlers.rules;
    this.el('lineup').hidden = mode !== 'online';
    this.refresh();
    this.show();
    this.animate();
  }

  /** Online, Esc doesn't leave: that would cost someone their match by accident. */
  escape(): void {
    if (this.mode !== 'online') super.escape();
  }

  /** The picked fighter walks on the spot. */
  private animate = (): void => {
    if (!this.isOpen) return;
    const t = performance.now() / 1000;
    drawPortrait(this.el<HTMLCanvasElement>('big'), this.sel.classId, t, true, 'front', profile()?.look, getClass(this.sel.classId)?.forms?.[this.form].sprite);
    requestAnimationFrame(this.animate);
  };

  /** Online: what the other player (`who`) is doing. */
  setOpponent(who: string, classId: string, ready: boolean): void {
    this.setOthers([{ name: who, classId, ready, mate: false }]);
  }

  /** 2v2: the other three. */
  setOthers(people: Person[]): void {
    this.people = [...people].sort((a, b) => Number(b.mate) - Number(a.mate));
    this.showLineup();
    this.setTheirs(people.filter((p) => !p.mate).map((p) => p.classId));
  }

  /** Online: everyone in a row, our side first. Whoever is ready is green all over. */
  private showLineup(): void {
    if (this.mode !== 'online') return;
    const all: (Person & { me?: boolean })[] = [{ name: 'You', classId: this.sel.classId, ready: this.ready, mate: true, me: true }, ...this.people];
    this.el('lineup').replaceChildren(...all.map((p) => {
      const d = document.createElement('div');
      d.className = `${p.ready ? 'ready' : ''} ${p.mate ? 'mate' : 'foe'}`;
      const c = Object.assign(document.createElement('canvas'), { width: 21, height: 21 });
      c.style.background = classInfo(p.classId).color;
      drawHead(c, p.classId);
      const words = document.createElement('div');
      words.append(Object.assign(document.createElement('b'), { textContent: p.name }), Object.assign(document.createElement('span'), { textContent: getClass(p.classId)?.name ?? '' }));
      d.append(c, words, Object.assign(document.createElement('em'), { textContent: p.ready ? 'Ready' : 'Choosing' }));
      return d;
    }));
  }

  private setTheirs(ids: string[]): void {
    if (this.theirs.join() === ids.join()) return;
    this.theirs = ids;
    this.refresh();
  }

  /** Online: we're no longer ready (the rules changed). */
  setReady(ready: boolean): void {
    if (this.ready === ready) return;
    this.ready = ready;
    this.refresh();
  }

  /** `words` = the rules in short, `editable` = we may change them. */
  setRules(rules: Rules, words: string[], editable: boolean): void {
    this.rules = rules;
    const strip = this.el('rules');
    strip.innerHTML = `<b>${words.length ? 'Not the normal rules' : 'Rules'}</b><span></span><i></i>`;
    strip.classList.toggle('odd', words.length > 0);
    strip.querySelector('span')!.textContent = words.join(', ') || 'Normal';
    strip.querySelector('i')!.textContent = editable ? 'Change' : 'Look';
    this.showDetails();
  }

  /** A note on the right of the title (the ping, a countdown). */
  setNote(text: string): void {
    this.el('note').textContent = text;
  }

  private tile(id: string, pick: () => void, className: string, label = ''): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = `tile ${className}`;
    b.title = getClass(id)?.name ?? label;
    b.setAttribute('aria-label', b.title);
    if (label) b.textContent = label;
    else {
      b.style.setProperty('--theme', classInfo(id).color);
      const c = document.createElement('canvas');
      c.width = c.height = 21;
      drawHead(c, id);
      b.append(c);
    }
    b.addEventListener('click', () => {
      playSound('ui_click');
      pick();
      this.refresh();
    });
    return b;
  }

  private refresh(): void {
    const { classId, botClass, difficulty } = this.sel;
    const tiles: HTMLElement[] = CLASS_ORDER.map((id) =>
      this.tile(id, () => {
        this.sel.classId = id;
        this.form = 0;
        if (this.mode !== 'online') return;
        this.ready = false;
        this.handlers.change?.(id, false);
      }, `${id === classId ? 'selected' : ''} ${this.theirs.includes(id) ? 'theirs' : ''}`),
    );
    while (tiles.length % PER_ROW || tiles.length < PER_ROW * 2) tiles.push(Object.assign(document.createElement('i'), { className: 'tile empty' }));
    this.el('tiles').replaceChildren(...tiles);
    this.el('name').textContent = getClass(classId)?.name ?? '';

    if (this.mode === 'bot') {
      this.el('botClasses').replaceChildren(
        this.tile('random', () => (this.sel.botClass = 'random'), `any ${botClass === 'random' ? 'selected' : ''}`, 'Anyone'),
        ...CLASS_ORDER.map((id) => this.tile(id, () => (this.sel.botClass = id), id === botClass ? 'selected' : '')),
      );
      this.el('difficulty').replaceChildren(
        ...BOT_DIFFICULTIES.map((d) => {
          const b = this.tile(d.id, () => (this.sel.difficulty = d.id), '', d.name);
          b.className = `chip ${d.id === difficulty ? 'selected' : ''}`;
          return b;
        }),
      );
    }
    this.showDetails();
    const confirm = this.el('confirm');
    confirm.textContent = this.mode === 'online' ? (this.ready ? "You're ready! Click to undo" : 'Ready up') : 'Start';
    this.root.classList.toggle('is-ready', this.mode === 'online' && this.ready);
    this.showLineup();
  }

  /** The right-hand side: ratings and what every button does. */
  private showDetails(): void {
    const cls = getClass(this.sel.classId);
    if (!cls) return;
    const info = classInfo(cls.id);
    const blocks = (label: string, value: number) => {
      const n = Math.max(0, Math.min(5, Math.round(value)));
      return `<div><span>${label}</span><b class="blocks">${'<u></u>'.repeat(n)}${'<i></i>'.repeat(5 - n)}</b></div>`;
    };
    const moves = ACTIONS.map((slot) => {
      const i = FORM_SLOTS.indexOf(slot);
      const a = (i >= 0 && cls.forms?.[this.form].abilities[i]) || cls.abilities[slot];
      const about = { ...info.moves, ...info.forms?.[this.form] };
      const off = ruleValue(this.rules, allowPath(cls.id, slot)) === 0;
      return `<li class="${off ? 'off' : ''}"><img src="${ICON_FILE(a.icon)}" alt=""><div><b>${a.name}</b> <kbd>${off ? 'OFF' : keyLabel(this.keybinds[slot][0])}</kbd><p>${off ? 'Not allowed in this match.' : about[slot]}</p></div></li>`;
    }).join('');
    this.root.style.setProperty('--theme', info.color);
    this.el('details').innerHTML = `<div class="tagline">${info.tagline}</div>
      <div class="ratings">${blocks('Damage', cls.ratings.damage)}${blocks('Mobility', cls.ratings.mobility)}${blocks('Defense', cls.ratings.defense)}${blocks('Difficulty', cls.ratings.difficulty)}</div>
      ${cls.forms ? `<div class="forms">${cls.forms.map((f, i) => `<button class="chip ${i === this.form ? 'selected' : ''}" data-form="${i}">${f.name}</button>`).join('')}</div>` : ''}
      <ul>${moves}</ul>
      <div class="combo"><b>Try this:</b> ${info.combo}</div>`;
    this.el('details').querySelectorAll<HTMLElement>('[data-form]').forEach((b) =>
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.form = Number(b.dataset.form);
        this.showDetails();
      }),
    );
  }
}
