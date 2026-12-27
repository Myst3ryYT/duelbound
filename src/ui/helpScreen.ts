/** How to play, on one page. */
import type { Keybinds } from '../config/keybinds.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { BACK, Screen } from './screen.ts';

export class HelpScreen extends Screen {
  constructor(parent: HTMLElement, private keybinds: Keybinds, actions: { back: () => void; tutorial: () => void }) {
    super(parent, `<div class="menu-box help"><h1>${BACK}<span>How to play</span></h1><div class="lessons" data-id="lessons"></div><button class="primary" data-id="tutorial">Play the tutorial</button></div>`);
    this.onClick('back', actions.back);
    this.onClick('tutorial', actions.tutorial);
  }

  show(): void {
    const k = (n: keyof Keybinds) => `<kbd>${keyLabel(this.keybinds[n][0])}</kbd>`;
    this.el('lessons').innerHTML = [
      ['Win two rounds', 'Bring their health to zero, or have more left when the clock runs out.'],
      ['Move and aim', `${k('moveUp')} ${k('moveLeft')} ${k('moveDown')} ${k('moveRight')} to walk. You aim at the mouse.`],
      ['Your abilities', `${k('primary')} is your weapon. ${k('secondary')} ${k('ability1')} ${k('ability2')} are what makes your fighter special, and they work best together.`],
      ['Dash', `${k('mobility')} gets you out of trouble, then takes a moment to come back.`],
      ['Kick', `${k('kick')} shoves people away. It works for everyone, and it never runs out for long.`],
      ['Parry', `Kick a tumbleweed or flying furniture just before it hits you and it goes back, faster. Four pink corners mean: now. Nothing else can be parried.`],
    ].map(([title, text]) => `<div><h2>${title}</h2><p>${text}</p></div>`).join('');
    super.show();
  }
}
