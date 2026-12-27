/** Little notices in the top right corner: a friend's invite, coins and achievements, a message from an admin. */
import type { News } from '../config/coins.ts';
import { playSound } from '../audio/sfx.ts';
import { iconFile } from './achievementsScreen.ts';

export class Toasts {
  private root = document.createElement('div');
  private open = new Map<string, HTMLElement>();

  constructor(parent: HTMLElement) {
    this.root.className = 'toasts';
    parent.appendChild(this.root);
  }

  private count = 0;
  /** Coins, always with what they're for. */
  earned(n: News): void {
    const id = `news ${this.count++}`;
    this.show(id, n.title, n.text, [], 9);
    const box = this.open.get(id)!;
    box.className = `earned ${n.kind}`;
    const icon = Object.assign(document.createElement('img'), { src: iconFile(n.kind === 'achievement' ? 'medal' : n.kind === 'gift' ? 'gift' : 'coin'), alt: '' });
    box.prepend(icon);
    if (n.coins) box.append(Object.assign(document.createElement('em'), { textContent: `+${n.coins}` }));
    playSound('coins');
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
