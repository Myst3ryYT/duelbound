/** Pause menu (Escape): resume, what your buttons do, start over, settings, leave. */
import { ICON_FILE } from '../config/assets.ts';
import type { Keybinds } from '../config/keybinds.ts';
import { playSound } from '../audio/sfx.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { getClass } from '../sim/classes/registry.ts';
import { ACTIONS } from '../sim/types.ts';
import { classInfo } from './classInfo.ts';

export interface PauseActions {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onLeave: () => void;
}

const FORM_SLOTS: string[] = ['primary', 'secondary', 'ability1']; // what changes with the Shifter's animal

export class PauseMenu {
  private root: HTMLDivElement;

  constructor(parent: HTMLElement, private keybinds: Keybinds, actions: PauseActions) {
    this.root = document.createElement('div');
    this.root.className = 'overlay';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="menu-box paused">
        <h1><span data-id="title">Paused</span></h1>
        <div class="two">
          <section>
            <button class="primary" data-id="resume">Resume</button>
            <button data-id="restart">Start over</button>
            <button data-id="settings">Settings</button>
            <button data-id="leave"></button>
            <p class="label" data-id="note">The match goes on while this is open.</p>
          </section>
          <section class="moves" data-id="moves"></section>
        </div>
      </div>`;
    parent.appendChild(this.root);
    for (const [id, go] of [['resume', actions.onResume], ['restart', actions.onRestart], ['settings', actions.onSettings], ['leave', actions.onLeave]] as const)
      this.el(id).addEventListener('click', () => {
        playSound('ui_click');
        go();
      });
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`[data-id="${id}"]`) as T;
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  close(): void {
    this.root.hidden = true;
  }

  /** `leave` = what the leave button says. `online` = it can't really pause. */
  open(classId: string, o: { leave: string; restart: boolean; online: boolean; form?: number }): void {
    const form = o.form ?? 0;
    this.el('title').textContent = o.online ? 'Menu' : 'Paused';
    this.el('leave').textContent = o.leave;
    this.el('restart').hidden = !o.restart;
    this.el('note').hidden = !o.online;
    const cls = getClass(classId);
    const move = (icon: string, name: string, key: string, about: string) => `<div><img src="${ICON_FILE(icon)}" alt=""><p><b>${name}</b> <kbd>${key}</kbd><span>${about}</span></p></div>`;
    this.el('moves').innerHTML = cls
      ? ACTIONS.map((slot) => {
          // (the Shifter: the moves of the animal he is right now)
          const i = FORM_SLOTS.indexOf(slot);
          const a = (i >= 0 && cls.forms?.[form].abilities[i]) || cls.abilities[slot];
          return move(a.icon, a.name, keyLabel(this.keybinds[slot][0]), { ...classInfo(cls.id).moves, ...classInfo(cls.id).forms?.[form] }[slot]);
        }).join('') +
        move('icon_kick', 'Kick', keyLabel(this.keybinds.kick[0]), 'Against things: what flies at you goes back, what stands around becomes yours. Shoves people away too.') +
        move('icon_shield', 'Parry', keyLabel(this.keybinds.parry[0]), 'Against attacks: just before a hammer, lunge or leap lands. Miss and you are stunned. During your own wind-up: a fake.')
      : '';
    this.root.hidden = false;
  }
}
