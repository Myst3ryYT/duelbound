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
      ['Kick', `${k('kick')} shoves people away. Anything big that flies at you goes back at them, and what is standing around becomes yours. Touch anything at all and you can kick again in a moment. Kick air, and the ring around you is empty for a while.`],
      ['Heavy attacks', `Hammers, lunges, leaps: you see them wind up, and the weapon glints when it is ready. ${k('kick')} whoever does it, or just as it lands, and they are stunned.`],
      ['Stuns', 'Hit nobody with a heavy attack and you are stunned for a moment yourself. Yellow stars and a yellow screen mean a big one: kicked, thrown into a wall, tied up.'],
      ['Fakes', `Press ${k('kick')} during your own wind-up and nothing comes. If they kicked at it, they have no kick left for the real one.`],
      ['Who has a kick', 'The ring at someone\'s feet is broken while they have none, and fills up again. Kicking nothing takes the longest. Shots, ropes and trains you have to dodge.'],
      ['The arena', 'Watch for yellow marks: something comes up there, or a pit opens. You can\'t walk into a pit, but you can be knocked into one.'],
    ].map(([title, text]) => `<div><h2>${title}</h2><p>${text}</p></div>`).join('');
    super.show();
  }
}
