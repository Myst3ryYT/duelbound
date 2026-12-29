/**
 * One bot's settings, in a box on top of the friendly match screen: how good it is, and which fighter it plays.
 * Every bot has its own; a click changes it right away.
 */
import { BOT_DIFFICULTIES, type BotSetup } from '../sim/bot.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { Screen } from './screen.ts';
import { classTile, textButton } from './uiFeel.ts';

const ABOUT: Record<BotSetup['skill'], string> = {
  easy: 'Slow to react and misses a lot. Good for a first fight.',
  normal: 'Fights back, but leaves openings.',
  hard: 'Aims well and kicks away what it sees coming.',
  expert: 'Few mistakes. Fakes, and falls for few of yours.',
  insane: 'As good as they get. Good luck.',
};

export class BotMenu extends Screen {
  private bot: BotSetup = { skill: 'normal', plays: 'random' };
  private change: (bot: BotSetup) => void = () => {};

  constructor(parent: HTMLElement) {
    super(
      parent,
      `<div class="menu-box bot-menu">
        <h1><span>Bot</span></h1>
        <span class="label">Skill</span>
        <div class="row" data-id="skill"></div>
        <p data-id="about"></p>
        <span class="label">Plays</span>
        <div class="tiles small" data-id="plays"></div>
        <button class="primary" data-id="back">Done</button>
      </div>`,
      'over',
    );
    this.onClick('back', () => this.hide());
    this.root.addEventListener('click', (e) => e.target === this.root && this.hide()); // (next to the box)
  }

  open(bot: BotSetup, change: (bot: BotSetup) => void): void {
    this.bot = bot;
    this.change = change;
    this.refresh();
    this.show();
  }

  private set(part: Partial<BotSetup>): void {
    this.bot = { ...this.bot, ...part };
    this.change(this.bot);
    this.refresh();
  }

  private refresh(): void {
    const { skill, plays } = this.bot;
    this.el('skill').replaceChildren(...BOT_DIFFICULTIES.map((d) => textButton(d.name, `chip ${d.id === skill ? 'selected' : ''}`, () => this.set({ skill: d.id }))));
    this.el('about').textContent = ABOUT[skill];
    this.el('plays').replaceChildren(
      textButton('Anyone', `tile any ${plays === 'random' ? 'selected' : ''}`, () => this.set({ plays: 'random' })),
      ...CLASS_ORDER.map((id) => classTile(id, id === plays ? 'selected' : '', () => this.set({ plays: id }))),
    );
  }
}
