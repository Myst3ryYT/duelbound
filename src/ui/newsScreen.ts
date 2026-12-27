/** What's new (config/news.ts). */
import { NEWS } from '../config/news.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';
import { BACK, Screen } from './screen.ts';

export const unseenNews = (): boolean => loadSetting('news', '') !== NEWS[0].title;

export class NewsScreen extends Screen {
  constructor(parent: HTMLElement, back: () => void) {
    super(
      parent,
      `<div class="menu-box news"><h1>${BACK}<span>What's new</span></h1><div class="entries">${NEWS.map((n) => `<section><p class="label">${n.date}</p><h2>${n.title}</h2><ul>${n.items.map((i) => `<li>${i}</li>`).join('')}</ul></section>`).join('')}</div></div>`,
    );
    this.onClick('back', back);
  }
  show(): void {
    saveSetting('news', NEWS[0].title);
    super.show();
  }
}
