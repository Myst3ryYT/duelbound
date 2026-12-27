/**
 * The Gauntlet: a full screen of its own. Down the left, the five difficulties with their trophies. In the
 * middle, everyone to beat on the chosen one. Along the bottom, who you play (it doesn't matter), and FIGHT.
 */
import { COINS } from '../config/coins.ts';
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { BOT_DIFFICULTIES, type BotDifficulty } from '../sim/bot.ts';
import { beatenOn, fightCount, nextFight, trophyOf, winCount, winOf, type GauntletFight } from '../game/gauntlet.ts';
import { classInfo } from './classInfo.ts';
import { drawHead, drawPortrait } from './uiFeel.ts';
import { Screen } from './screen.ts';

export const TROPHY_FILE = (d: BotDifficulty): string => `${import.meta.env.BASE_URL}art/trophy_${d}.png`;
const nameOf = (id: string) => getClass(id)?.name ?? id;

export class GauntletScreen extends Screen {
  private me = CLASS_ORDER[0];
  private fight: GauntletFight = { enemy: CLASS_ORDER[0], difficulty: 'easy' };
  private time = 0;

  constructor(parent: HTMLElement, actions: { start: (classId: string, fight: GauntletFight) => void; back: () => void }) {
    super(
      parent,
      `<header>
        <button data-id="back">Back</button>
        <h1>Gauntlet</h1>
        <div class="total"><i data-id="fill"></i><b data-id="count"></b></div>
      </header>
      <nav data-id="floors"></nav>
      <main>
        <div class="heading"><h2 data-id="title"></h2><span data-id="left"></span></div>
        <div class="enemies" data-id="enemies"></div>
      </main>
      <footer>
        <span class="label">You play</span>
        <div class="mine-row" data-id="mine"></div>
        <button class="fight" data-id="start"></button>
      </footer>`,
      'full-screen gauntlet-screen',
    );
    this.onClick('back', actions.back);
    this.onClick('start', () => actions.start(this.me, this.fight));
  }

  /** `difficulty` = the one to show first; it picks the next fighter you haven't beaten. */
  open(classId: string, difficulty: BotDifficulty): void {
    this.me = classId;
    this.fight = nextFight(difficulty);
    this.refresh();
    this.show();
    clearInterval(this.time);
    this.time = window.setInterval(() => (this.isOpen ? this.animate() : clearInterval(this.time)), 140);
  }

  private refresh(): void {
    const { enemy, difficulty } = this.fight;
    this.el('count').textContent = `${winCount()} / ${fightCount()}`;
    this.el('fill').style.width = `${(winCount() / fightCount()) * 100}%`;

    this.el('floors').replaceChildren(
      ...BOT_DIFFICULTIES.map((d, i) => {
        const won = trophyOf(d.id);
        const b = this.button(`floor ${won ? 'won' : ''} ${d.id === difficulty ? 'selected' : ''}`, () => (this.fight = { ...nextFight(d.id), ...(trophyOf(d.id) ? { enemy, difficulty: d.id } : {}) }));
        b.innerHTML = `<i>0${i + 1}</i><span><b>${d.name}</b><span class="pips">${CLASS_ORDER.map((c) => `<u class="${winOf(c, d.id) ?? ''}"></u>`).join('')}</span></span><img src="${TROPHY_FILE(d.id)}" alt="${won ? 'Trophy won' : 'No trophy yet'}">${won === 'flawless' ? '<em>★</em>' : ''}`;
        return b;
      }),
    );

    const left = CLASS_ORDER.length - beatenOn(difficulty).length;
    this.el('title').textContent = BOT_DIFFICULTIES.find((d) => d.id === difficulty)!.name;
    const pays = COINS.trophy[difficulty];
    this.el('left').textContent = left
      ? `Beat all ${CLASS_ORDER.length} for the trophy and ${pays} coins. ${left} to go.`
      : trophyOf(difficulty) === 'flawless' ? 'Trophy won, with every star.' : `Trophy won. A star on all of them (no round lost) is ${pays} coins more.`;
    // Everyone in one row while there's room, then two rows, then three.
    const rows = CLASS_ORDER.length <= 7 ? 1 : CLASS_ORDER.length <= 14 ? 2 : 3;
    this.el('enemies').dataset.rows = String(rows);
    this.el('enemies').style.setProperty('--cols', String(Math.ceil(CLASS_ORDER.length / rows)));
    this.el('enemies').replaceChildren(
      ...CLASS_ORDER.map((id) => {
        const won = winOf(id, difficulty);
        const b = this.button(`enemy ${won ? 'beaten' : ''} ${id === enemy ? 'selected' : ''}`, () => (this.fight = { enemy: id, difficulty }));
        b.style.setProperty('--theme', classInfo(id).color);
        b.append(this.picture(id), this.line('b', nameOf(id)), this.line('span', won === 'flawless' ? 'Beaten ★' : won ? 'Beaten' : 'Not beaten'));
        return b;
      }),
    );
    this.el('mine').classList.toggle('many', CLASS_ORDER.length > 8);
    this.el('mine').replaceChildren(
      ...CLASS_ORDER.map((id) => {
        const b = this.button(`mine-pick ${id === this.me ? 'selected' : ''}`, () => (this.me = id));
        b.style.setProperty('--theme', classInfo(id).color);
        b.title = nameOf(id);
        const c = document.createElement('canvas');
        c.width = c.height = 21;
        drawHead(c, id);
        b.append(c);
        return b;
      }),
    );
    this.el('start').innerHTML = `<b>Fight</b><span>${nameOf(this.me)} vs ${nameOf(enemy)}</span>`;
  }

  /** Whoever is picked walks on the spot. */
  private animate(): void {
    for (const c of this.root.querySelectorAll<HTMLCanvasElement>('.enemy.selected canvas')) drawPortrait(c, c.dataset.who!, performance.now() / 1000, true);
  }

  private button(className: string, pick: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = className;
    b.addEventListener('click', () => {
      playSound('ui_click');
      pick();
      this.refresh();
    });
    return b;
  }

  private line(tag: string, text: string): HTMLElement {
    const e = document.createElement(tag);
    e.textContent = text;
    return e;
  }

  private picture(id: string): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 21;
    c.height = 28;
    c.dataset.who = id;
    drawPortrait(c, id);
    return c;
  }
}
