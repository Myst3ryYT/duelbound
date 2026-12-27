/**
 * The two simplest screens: the main menu, and a notice with an OK button.
 * Text on buttons and titles can be changed right here.
 */
import { tierOf } from '../config/ranks.ts';
import { profile } from '../net/account.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { Logo } from './logo.ts';
import { Screen } from './screen.ts';

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => NUMBERS[n] ?? String(n);

/** The big ones: ways to play. */
const PLAY = [
  ['ranked', 'Ranked'],
  ['friendly', 'Friendly match'],
  ['bot', 'Fight a bot'],
  ['gauntlet', 'Gauntlet'],
] as const;
/** Smaller, below them. */
const MORE = [
  ['shop', 'Shop'],
  ['locker', 'Locker'],
  ['achievements', 'Achievements'],
  ['training', 'Training'],
  ['lab', 'Test lab'], // these two: admins only
  ['admin', 'Admin'],
] as const;
/** A gear, drawn in squares. */
const GEAR = '<svg viewBox="0 0 11 11" shape-rendering="crispEdges"><path fill="currentColor" fill-rule="evenodd" d="M4 0h3v2h1V1h2v2H9v1h2v3H9v1h1v2H8V9H7v2H4V9H3v1H1V8h1V7H0V4h2V3H1V1h2v1h1zM4 4v3h3V4z"/></svg>';
export type MenuActions = Record<(typeof PLAY)[number][0] | (typeof MORE)[number][0] | 'settings' | 'help', () => void>;

export class MainMenu extends Screen {
  private logo = new Logo();

  constructor(parent: HTMLElement, actions: MenuActions) {
    super(
      parent,
      `<div class="home">
        <div data-id="logo"></div>
        <div class="tagline">One on one. ${count(CLASS_ORDER.length)} fighters. Best of three.</div>
        <nav>${PLAY.map(([id, name]) => `<button data-id="${id}">${name}<em></em></button>`).join('')}</nav>
        <div class="more">${MORE.map(([id, name]) => `<button data-id="${id}">${name}</button>`).join('')}</div>
      </div>
      <div class="corner"><button data-id="help" title="How to play">?</button><button data-id="settings" title="Settings">${GEAR}</button></div>`,
      'home-screen',
    );
    this.el('logo').replaceWith(this.logo.canvas);
    for (const [id, go] of Object.entries(actions)) this.onClick(id, go);
  }

  show(): void {
    if (!this.isOpen) this.logo.play();
    super.show();
  }
  hide(): void {
    this.logo.stop();
    super.hide();
  }

  /** Who's logged in, and what they may see. */
  refresh(): void {
    const me = profile();
    this.el('ranked').querySelector('em')!.textContent = me ? `${tierOf(me.dp).name}` : '';
    this.el('admin').hidden = this.el('lab').hidden = !me?.role;
  }
}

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

  /** onOk = null: just a message, without a button. */
  open(title: string, text: string, onOk: (() => void) | null): void {
    this.el('title').textContent = title;
    this.el('text').textContent = text;
    this.ok = onOk ?? (() => {});
    this.el('ok').hidden = !onOk;
    this.show();
  }
}
