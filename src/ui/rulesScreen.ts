/**
 * The match rules: ready-made sets along the top, single settings on the left, and on the right a
 * switch for every ability of every fighter. What each rule does: config/rules.ts.
 */
import { ICON_FILE } from '../config/assets.ts';
import { ABILITY_SLOTS, allowPath, OPTIONS, PRESETS, ruleValue, sameRules, withRule, type Rules } from '../config/rules.ts';
import { playSound } from '../audio/sfx.ts';
import { CLASS_ORDER, getClass } from '../sim/classes/registry.ts';
import { BACK, Screen } from './screen.ts';

export interface RulesButton {
  label: string;
  go: (rules: Rules) => void;
}

export class RulesScreen extends Screen {
  private rules: Rules = {};
  private editable = true;
  private changed: (r: Rules) => void = () => {};
  private numbers: () => void;

  /** `numbers` opens the panel with every number of the game (admins). */
  constructor(parent: HTMLElement, numbers: () => void) {
    super(
      parent,
      `<div class="menu-box rules">
        <h1>${BACK}<span data-id="title"></span></h1>
        <div class="presets" data-id="presets"></div>
        <p class="label" data-id="about"></p>
        <div class="two">
          <section data-id="options"></section>
          <section><div class="abilities" data-id="abilities"></div></section>
        </div>
        <div class="row" data-id="buttons"></div>
      </div>`,
    );
    this.numbers = numbers;
    this.onClick('back', () => this.back());
  }
  private back: () => void = () => {};

  /** `changed` null = only looking. `admin` = also offer every number there is. */
  open(title: string, rules: Rules, changed: ((r: Rules) => void) | null, buttons: RulesButton[], admin: boolean, back: () => void): void {
    this.back = back;
    this.rules = rules;
    this.editable = !!changed;
    this.changed = changed ?? (() => {});
    this.el('title').textContent = title;
    const extra = admin && changed ? [{ label: 'Every number', go: this.numbers }] : [];
    this.el('buttons').replaceChildren(...[...extra, ...buttons].map((b, i, all) => this.button(b.label, i === all.length - 1 ? 'primary' : '', () => b.go(this.rules))));
    this.refresh();
    this.show();
  }

  private set(r: Rules): void {
    this.rules = r;
    this.changed(r);
    this.refresh();
  }

  private button(label: string, cls: string, go: () => void, needsEdit = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = cls;
    b.textContent = label;
    b.disabled = needsEdit && !this.editable && !cls.includes('selected');
    b.addEventListener('click', () => {
      if (needsEdit && !this.editable) return;
      playSound('ui_click');
      go();
    });
    return b;
  }

  private refresh(): void {
    const preset = PRESETS.find((p) => sameRules(p.rules, this.rules));
    this.el('presets').replaceChildren(...PRESETS.map((p) => this.button(p.name, `chip ${p === preset ? 'selected' : ''}`, () => this.set(p.rules), true)));
    this.el('about').textContent = this.editable ? (preset?.about ?? 'Your own mix.') : 'The host picks the rules.';

    this.el('options').replaceChildren(
      ...OPTIONS.map((o) => {
        const row = document.createElement('div');
        row.className = 'option';
        const name = document.createElement('span');
        name.textContent = o.name;
        const now = ruleValue(this.rules, o.path);
        row.append(name, ...o.choices.map(([v, label]) => this.button(label, `chip ${v === now ? 'selected' : ''}`, () => this.set(withRule(this.rules, o.path, v)), true)));
        return row;
      }),
    );

    this.el('abilities').replaceChildren(
      ...CLASS_ORDER.map((id) => {
        const cls = getClass(id)!;
        const row = document.createElement('div');
        row.className = 'option';
        const name = document.createElement('span');
        name.textContent = cls.name;
        row.append(
          name,
          ...ABILITY_SLOTS.map((slot) => {
            const path = allowPath(id, slot);
            const on = ruleValue(this.rules, path) !== 0;
            const a = cls.abilities[slot];
            const b = this.button('', `ability ${on ? 'selected' : 'off'}`, () => this.set(withRule(this.rules, path, on ? 0 : 1)), true);
            const i = ['primary', 'secondary', 'ability1'].indexOf(slot);
            const name = (i >= 0 && cls.forms?.map((f) => f.abilities[i].name).join(', ')) || a.name; // (the Shifter: all three animals')
            b.title = `${name}: ${on ? 'allowed' : 'off'}`;
            b.setAttribute('aria-label', b.title);
            b.innerHTML = `<img src="${ICON_FILE(a.icon)}" alt="">`;
            return b;
          }),
        );
        return row;
      }),
    );
  }
}
