/**
 * The two simplest screens: the main menu, and a notice with an OK button.
 * Text on buttons and titles can be changed right here.
 */
import { tierOf } from '../config/ranks.ts';
import { profile } from '../net/account.ts';
import { canFullscreen, CLIENT, isFullscreen, onFullscreen, setFullscreen } from '../platform/comfort.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { Logo } from './logo.ts';
import { unseenNews } from './newsScreen.ts';
import { Screen } from './screen.ts';

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => NUMBERS[n] ?? String(n);

/** The big ones: ways to play. */
const PLAY = [
  ['ranked', 'Ranked'],
  ['friendly', 'Friendly match'],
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
/** Four corners, pointing out (go full screen) or in (leave it). */
const corners = (d: string) => `<svg viewBox="0 0 11 11" shape-rendering="crispEdges"><path fill="currentColor" d="${d}"/></svg>`;
const GROW = corners('M0 0h4v2H2v2H0zM7 0h4v4H9V2H7zM0 7h2v2h2v2H0zM9 7h2v4H7V9h2z');
const SHRINK = corners('M2 0h2v4H0V2h2zM7 0h2v2h2v2H7zM0 7h4v4H2V9H0zM7 7h4v2H9v2H7z');
export type MenuActions = Record<(typeof PLAY)[number][0] | (typeof MORE)[number][0] | 'settings' | 'help' | 'purse' | 'news' | 'bug', () => void>;

export class MainMenu extends Screen {
  private logo = new Logo();

  constructor(parent: HTMLElement, actions: MenuActions) {
    super(
      parent,
      `<div class="home">
        <div data-id="logo"></div>
        <div class="tagline">One on one. ${count(CLASS_ORDER.length)} fighters. Best of three.</div>
        <nav>${PLAY.map(([id, name]) => `<button data-id="${id}">${name}<em>${id === 'friendly' ? 'Friends or bots' : ''}</em></button>`).join('')}</nav>
        <div class="more">${MORE.map(([id, name]) => `<button data-id="${id}">${name}</button>`).join('')}</div>
      </div>
      <div class="corner"><button class="purse" data-id="purse"></button><button data-id="help" title="How to play">?</button><button data-id="full"></button><button data-id="settings" title="Settings">${GEAR}</button></div>
      <div class="small-print"><button data-id="news">What's new<i></i></button><button data-id="bug">Report a bug</button><a href="./privacy.html" target="_blank">Privacy</a><a href="./terms.html" target="_blank">Terms</a>${CLIENT ? '<button data-id="quit">Quit</button>' : ''}</div>`,
      'home-screen',
    );
    this.el('logo').replaceWith(this.logo.canvas);
    for (const [id, go] of Object.entries(actions)) this.onClick(id, go);
    if (CLIENT) this.onClick('quit', () => CLIENT!.quit());
    const full = this.el('full');
    const draw = () => {
      full.innerHTML = isFullscreen() ? SHRINK : GROW;
      full.title = isFullscreen() ? 'Leave full screen' : 'Full screen';
    };
    draw();
    onFullscreen(draw);
    full.hidden = !canFullscreen();
    this.onClick('full', () => void setFullscreen(!isFullscreen()));
  }

  show(): void {
    if (!this.isOpen) this.logo.play();
    this.el('news').classList.toggle('unseen', unseenNews());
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
    this.root.querySelector('.more')!.classList.toggle('six', !!me?.role);
    this.el('purse').textContent = me ? `${me.coins} coins` : 'Log in';
    this.el('purse').title = me ? 'How to earn coins' : 'For ranked, friends and the shop';
  }
}

export class MessageScreen extends Screen {
  private ok: () => void = () => {};
  private other: () => void = () => {};

  constructor(parent: HTMLElement) {
    super(
      parent,
      `<div class="menu-box wide">
        <h1 data-id="title"></h1>
        <div class="status" data-id="text"></div>
        <button class="primary" data-id="ok"></button>
        <button data-id="other"></button>
      </div>`,
    );
    this.onClick('ok', () => this.ok());
    this.onClick('other', () => this.other());
  }

  /** Esc = the second button, or else OK. */
  escape(): void {
    for (const id of ['other', 'ok']) if (!this.el(id).hidden) return this.el(id).click();
  }

  /** onOk = null: just a message, without a button. `other` = a second button. */
  open(title: string, text: string, onOk: (() => void) | null, okLabel = 'OK', other: { label: string; go: () => void } | null = null): void {
    this.el('ok').textContent = okLabel;
    this.el('other').hidden = !other;
    this.el('other').textContent = other?.label ?? '';
    this.other = other?.go ?? (() => {});
    this.el('title').textContent = title;
    this.el('text').textContent = text;
    this.ok = onOk ?? (() => {});
    this.el('ok').hidden = !onOk;
    this.show();
  }
}
