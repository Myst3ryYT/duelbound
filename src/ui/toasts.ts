/** Little notices in the top right corner: a friend's invite, coins earned, a message from an admin. */
import { playSound } from '../audio/sfx.ts';

export class Toasts {
  private root = document.createElement('div');
  private open = new Map<string, HTMLElement>();

  constructor(parent: HTMLElement) {
    this.root.className = 'toasts';
    parent.appendChild(this.root);
  }

  /** `id`: a new one with the same id replaces the old one. */
  show(id: string, title: string, text: string, buttons: { label: string; go: () => void }[] = [], seconds = 6): void {
    this.hide(id);
    const box = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = title;
    const p = document.createElement('span');
    p.textContent = text;
    box.append(b, p);
    if (buttons.length) {
      const row = document.createElement('div');
      for (const { label, go } of buttons) {
        const x = document.createElement('button');
        x.textContent = label;
        x.addEventListener('click', () => {
          playSound('ui_click');
          this.hide(id);
          go();
        });
        row.append(x);
      }
      box.append(row);
    }
    this.root.append(box);
    this.open.set(id, box);
    playSound('ability_ready');
    setTimeout(() => this.open.get(id) === box && this.hide(id), seconds * 1000);
  }

  hide(id: string): void {
    this.open.get(id)?.remove();
    this.open.delete(id);
  }
}
