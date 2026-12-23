/**
 * The Gauntlet's screen: a board of every fighter (rows) on every difficulty (columns).
 * Each square is a trophy, won or not. Click one to pick that run.
 */
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import { gauntletOrder, savedRun, trophyCount, trophyFor } from '../game/gauntlet.ts';
import { classInfo } from './classInfo.ts';
import { drawPortrait } from './uiFeel.ts';
import { Screen } from './screen.ts';

export const TROPHY_FILE = (d: BotDifficulty): string => `${import.meta.env.BASE_URL}art/trophy_${d}.png`;

export class GauntletScreen extends Screen {
  private classId = CLASS_ORDER[0];
  private difficulty: BotDifficulty = 'normal';

  constructor(parent: HTMLElement, actions: { start: (classId: string, difficulty: BotDifficulty) => void; back: () => void }) {
    super(
      parent,
      `<div class="menu-box gauntlet">
        <h1>Gauntlet <small data-id="count"></small></h1>
        <p>Beat every fighter, one after another. Clear it to win the trophy; never lose a match for the star.</p>
        <div class="board" data-id="board"></div>
        <div class="order" data-id="order"></div>
        <div class="row">
          <button data-id="back">Back</button>
          <button class="primary" data-id="start"></button>
        </div>
      </div>`,
    );
    this.onClick('back', actions.back);
    this.onClick('start', () => actions.start(this.classId, this.difficulty));
  }

  open(classId: string, difficulty: BotDifficulty): void {
    this.classId = classId;
    this.difficulty = difficulty;
    this.refresh();
    this.show();
  }

  private refresh(): void {
    const total = CLASS_ORDER.length * BOT_DIFFICULTIES.length;
    this.el('count').textContent = `${trophyCount()} / ${total}`;
    const board = this.el('board');
    board.style.setProperty('--cols', String(BOT_DIFFICULTIES.length));
    board.innerHTML = `<span></span>${BOT_DIFFICULTIES.map((d) => `<span class="label">${d.name}</span>`).join('')}`;
    for (const id of CLASS_ORDER) {
      const who = document.createElement('span');
      who.className = 'who';
      who.style.setProperty('--theme', classInfo(id).color);
      who.append(this.picture(id), getClass(id)!.name);
      board.append(who);
      for (const d of BOT_DIFFICULTIES) {
        const won = trophyFor(id, d.id);
        const b = document.createElement('button');
        b.className = `slot ${won ? 'won' : ''}`;
        b.classList.toggle('selected', id === this.classId && d.id === this.difficulty);
        b.title = `${getClass(id)!.name}, ${d.name}`;
        b.innerHTML = `<img src="${TROPHY_FILE(d.id)}" alt="${won ? 'Won' : 'Not won yet'}">${won === 'flawless' ? '<i>★</i>' : ''}`;
        b.addEventListener('click', () => {
          playSound('ui_click');
          this.classId = id;
          this.difficulty = d.id;
          this.refresh();
        });
        board.append(b);
      }
    }
    const run = savedRun(this.classId, this.difficulty);
    const order = this.el('order');
    order.replaceChildren(
      ...gauntletOrder(this.classId).map((id, i) => {
        const s = document.createElement('span');
        s.className = run && i < run.stage ? 'beaten' : '';
        s.style.setProperty('--theme', classInfo(id).color);
        s.append(this.picture(id));
        return s;
      }),
    );
    this.el('start').textContent = run ? `Continue: fight ${run.stage + 1}` : 'Start';
  }

  private picture(id: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 12;
    const full = document.createElement('canvas');
    full.width = 16;
    full.height = 20;
    drawPortrait(full, id);
    c.getContext('2d')!.drawImage(full, 0, 0); // just the head
    return c;
  }
}
