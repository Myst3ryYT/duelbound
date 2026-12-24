/**
 * The two simplest screens: the main menu, and a notice with an OK button.
 * Text on buttons and titles can be changed right here.
 */
import { rankOf } from '../config/ranks.ts';
import { profile } from '../net/account.ts';
import { CLASS_ORDER } from '../sim/classes/registry.ts';
import { Logo } from './logo.ts';
import { Screen } from './screen.ts';

const NUMBERS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const count = (n: number) => NUMBERS[n] ?? String(n);

const BUTTONS = [
  ['ranked', 'Ranked'],
  ['friendly', 'Friendly match'],
  ['bot', 'Fight a bot'],
  ['gauntlet', 'Gauntlet'],
  ['training', 'Training'],
  ['shop', 'Shop'],
  ['settings', 'Settings'],
  ['lab', 'Test lab'], // admins only
] as const;
export type MenuActions = Record<(typeof BUTTONS)[number][0] | 'account' | 'help' | 'admin', () => void>;

export class MainMenu extends Screen {
  private logo = new Logo();

  constructor(parent: HTMLElement, actions: MenuActions) {
    super(
      parent,
      `<div class="home">
        <div data-id="logo"></div>
        <div class="tagline">One on one. ${count(CLASS_ORDER.length)} fighters. Best of three.</div>
        ${BUTTONS.map(([id, name], i) => `<button data-id="${id}" style="--n:${i}"><i>0${i + 1}</i>${name}<em></em></button>`).join('')}
      </div>
      <div class="corner">
        <button data-id="account"><b data-id="who"></b><span data-id="about"></span></button>
        <button data-id="admin">Admin panel</button>
        <button data-id="help">How to play</button>
      </div>`,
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
    this.el('who').textContent = me?.name ?? 'Log in';
    this.el('about').textContent = me ? `${rankOf(me.dp).name}, ${me.dp} DP. ${me.coins} coins` : 'Ranked, friends and the shop';
    this.el('admin').hidden = this.el('lab').hidden = !me?.role;
  }

  /** A little note on the friendly match button ("2 online"). */
  setFriends(text: string): void {
    this.el('friendly').querySelector('em')!.textContent = text;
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
