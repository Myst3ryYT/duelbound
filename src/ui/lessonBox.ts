/** The tutorial's words, at the top of the arena (game/TutorialSession.ts). */
import { playSound } from '../audio/sfx.ts';
import { LESSONS, type TutorialSession } from '../game/TutorialSession.ts';

export class LessonBox {
  private root = document.createElement('div');
  private shown = '';

  constructor(parent: HTMLElement, actions: { skip: () => void; stop: () => void }) {
    this.root.className = 'lesson';
    this.root.hidden = true;
    this.root.innerHTML = `<div class="steps">${LESSONS.map(() => '<i></i>').join('')}</div><b></b><p></p><div class="bar"><u></u></div><div class="row"><button data-id="skip">Skip this one</button><button data-id="stop">End the tutorial</button></div>`;
    parent.appendChild(this.root);
    for (const id of ['skip', 'stop'] as const)
      this.root.querySelector(`[data-id="${id}"]`)!.addEventListener('click', () => {
        playSound('ui_click');
        actions[id]();
        (document.activeElement as HTMLElement | null)?.blur(); // (or Space would press it again)
      });
  }

  /** Every frame. Null = no tutorial. */
  update(s: TutorialSession | null): void {
    this.root.hidden = !s || s.finished;
    if (!s || s.finished) return;
    const done = s.doneFor >= 0;
    this.root.querySelector<HTMLElement>('u')!.style.width = `${Math.min(1, done ? 1 : s.current.progress(s)) * 100}%`;
    const now = `${s.lesson} ${done}`;
    if (now === this.shown) return;
    this.shown = now;
    this.root.classList.toggle('done', done);
    this.root.querySelectorAll('i').forEach((x, i) => (x.className = i < s.lesson || (done && i === s.lesson) ? 'done' : i === s.lesson ? 'now' : ''));
    this.root.querySelector('b')!.textContent = done ? 'Nice' : `${s.lesson + 1}. ${s.current.title}`;
    this.root.querySelector('p')!.innerHTML = s.words((k) => `<kbd>${k}</kbd>`);
  }
}
