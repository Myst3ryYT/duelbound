import { playSound } from '../audio/sfx.ts';
import { decodeTitles } from './menuFx.ts';

/** Base for a full-screen menu layer. */
export class Screen {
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
    if (!this.isOpen) decodeTitles(this.root);
    this.root.hidden = false;
  }
  hide(): void {
    this.root.hidden = true;
  }
  get isOpen(): boolean {
    return !this.root.hidden;
  }
}
