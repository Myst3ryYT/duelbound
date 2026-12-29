import { playSound } from '../audio/sfx.ts';

/** The Back button. Every screen has it in the same place: top left, in front of the title. Esc presses it too. */
export const BACK = '<button class="back" data-id="back">Back</button>';

const all: Screen[] = [];
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.repeat) return;
  // Esc first closes the friends panel (it does that itself), or leaves the box you're typing in.
  if (document.querySelector('.friends-panel.open')) return;
  if (e.target instanceof HTMLInputElement && ['text', 'password'].includes(e.target.type)) return e.target.blur();
  const open = all.filter((s) => s.isOpen).pop(); // (the last one made is on top)
  if (!open) return;
  e.stopImmediatePropagation(); // (one press closes one thing: not the pause menu behind it as well)
  open.escape();
});

/** Base for a full-screen menu layer. */
export class Screen {
  protected root: HTMLDivElement;
  constructor(parent: HTMLElement, html: string, extraClass = '') {
    this.root = document.createElement('div');
    this.root.className = `screen ${extraClass}`;
    this.root.hidden = true;
    this.root.innerHTML = html;
    parent.appendChild(this.root);
    all.push(this);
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
  /** Esc was pressed: the same as Back. */
  escape(): void {
    this.root.querySelector<HTMLElement>('[data-id="back"]:not([hidden])')?.click();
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
