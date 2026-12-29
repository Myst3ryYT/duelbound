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
      ['Dash', `${k('mobility')} gets you out of trouble, and you slide on for a moment. It is back in under a second.`],
      ['Kick', `${k('kick')} is for things. Anything big that flies at you goes back at them, and what is standing around becomes yours. It also shoves people away.`],
      ['Parry', `${k('parry')} is for attacks: hammers, lunges, leaps. Press it just before one lands and they stagger. Press it for nothing and you are stunned.`],
      ['Fakes', `Someone crouching and drawing back is about to hit hard. Press ${k('parry')} during your own and nothing comes, but they may have parried already.`],
      ['The key', 'The key that stops what is coming pops up over your head. Pink means now. Shots, ropes and trains: get out of the way.'],
      ['The arena', 'Watch for yellow marks: something comes up there, or a pit opens. You can\'t walk into a pit, but you can be knocked into one.'],
    ].map(([title, text]) => `<div><h2>${title}</h2><p>${text}</p></div>`).join('');
    super.show();
  }
}
