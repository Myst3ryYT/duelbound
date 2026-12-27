/** PLATFORM LAYER: can this device play? The game needs a mouse and a keyboard, so phones and tablets get a note first. */
import { copyText } from './url.ts';

export function warnTouchDevice(parent: HTMLElement): void {
  if (!window.matchMedia?.('(any-pointer: coarse)').matches || window.matchMedia('(any-pointer: fine)').matches) return;
  const box = document.createElement('div');
  box.className = 'no-mouse';
  box.innerHTML = `<div><h1>Duelbound</h1><p>You need a keyboard and a mouse for this one. Open it on a computer: it runs in the browser, free, with nothing to install.</p>
    <button data-id="copy">Copy the link</button><button data-id="look">Look around anyway</button></div>`;
  box.querySelector('[data-id="copy"]')!.addEventListener('click', (e) => void copyText(window.location.origin).then((ok) => ((e.target as HTMLElement).textContent = ok ? 'Copied' : window.location.host)));
  box.querySelector('[data-id="look"]')!.addEventListener('click', () => box.remove());
  parent.append(box);
}
