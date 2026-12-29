/** Settings: sound, comfort, and which key does what. Everything is remembered in this browser. */
import { getMusicVolume, setMusicVolume } from '../audio/music.ts';
import { getVolume, isMuted, playSound, setMuted, setVolume } from '../audio/sfx.ts';
import { KEYBINDS, type BindName, type Keybinds } from '../config/keybinds.ts';
import { keyLabel } from '../input/keyLabels.ts';
import { COMFORT, type Graphics, hidesAddress, isFullscreen, onFullscreen, setHidesAddress, setComfort, setFullscreen } from '../platform/comfort.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';
import { BACK, Screen } from './screen.ts';

const KEYS: [BindName, string][] = [
  ['moveUp', 'Up'], ['moveDown', 'Down'], ['moveLeft', 'Left'], ['moveRight', 'Right'],
  ['primary', 'Weapon'], ['secondary', 'Ability 1'], ['ability1', 'Ability 2'], ['ability2', 'Ability 3'],
  ['mobility', 'Dash'], ['kick', 'Kick'], ['parry', 'Parry'],
];

/** Put the player's own keys into `keybinds` (call once, at the start). */
export function loadKeys(keybinds: Keybinds): void {
  const mine = loadSetting<Partial<Record<BindName | 'block', string>>>('keys', {});
  mine.parry ??= mine.block; // (what that key used to do)
  for (const [name] of KEYS) if (typeof mine[name] === 'string') keybinds[name] = [mine[name]!];
  // (someone who plays with P keeps it)
  keybinds.pause = keybinds.pause.filter((k) => k === 'Escape' || !KEYS.some(([n]) => keybinds[n].includes(k)));
}

export class SettingsScreen extends Screen {
  private waiting: BindName | null = null;

  constructor(parent: HTMLElement, private keybinds: Keybinds, back: () => void) {
    super(
      parent,
      `<div class="menu-box settings">
        <h1>${BACK}<span>Settings</span></h1>
        <div class="three">
          <section>
            <h2>Sound</h2>
            <label><span>Effects</span><input data-id="volume" type="range" min="0" max="1" step="0.05"></label>
            <label><span>Music</span><input data-id="music" type="range" min="0" max="1" step="0.05"></label>
            <label><span>Mute all</span><input data-id="mute" type="checkbox"></label>
            <h2>Online</h2>
            <label title="Matches go through our server instead of straight to the other player."><span>Hide my address</span><input data-id="hide" type="checkbox"></label>
            <p class="label">Matches go through our server, so nobody can see your internet address. Off can be a little faster, but only do that with people you trust.</p>
            <p class="links"><a href="./licences.txt" target="_blank">Licences</a></p>
          </section>
          <section>
            <h2>Screen</h2>
            <label><span>Full screen</span><input data-id="full" type="checkbox"></label>
            <label title="Fights fill the whole window, but the pixels get a little softer."><span>Fill the window</span><input data-id="fill" type="checkbox"></label>
            <label><span>FPS and ping</span><input data-id="meter" type="checkbox"></label>
            <label title="Fast has no glow or ripples. Automatic switches to it by itself if fights run slowly."><span>Graphics</span><select data-id="graphics"><option value="auto">Automatic</option><option value="full">Full</option><option value="fast">Fast</option></select></label>
            <p class="label">Slow in Firefox or Zen? Pick Fast.</p>
            <label><span>Crosshair</span><input data-id="crosshair" type="range" min="2" max="6" step="1"></label>
            <h2>Comfort</h2>
            <label><span>Shaking</span><input data-id="shake" type="range" min="0" max="1" step="0.1"></label>
            <label title="Nothing in the menus moves by itself."><span>Calm menus</span><input data-id="calm" type="checkbox"></label>
          </section>
          <section>
            <h2>Keys</h2>
            <div class="keys" data-id="keys"></div>
            <div class="status" data-id="status"></div>
            <button data-id="reset">Reset the keys</button>
          </section>
        </div>
      </div>`,
    );
    this.onClick('back', back);
    this.onClick('reset', () => {
      for (const [name] of KEYS) keybinds[name] = [...KEYBINDS[name]];
      saveSetting('keys', {});
      this.refresh();
    });
    const input = (id: string) => this.el<HTMLInputElement>(id);
    input('volume').addEventListener('input', () => setVolume(Number(input('volume').value)));
    input('volume').addEventListener('change', () => playSound('ui_click'));
    input('music').addEventListener('input', () => setMusicVolume(Number(input('music').value)));
    input('mute').addEventListener('change', () => setMuted(input('mute').checked));
    input('shake').addEventListener('input', () => setComfort({ shake: Number(input('shake').value) }));
    input('calm').addEventListener('change', () => setComfort({ calm: input('calm').checked }));
    input('crosshair').addEventListener('input', () => setComfort({ crosshair: Number(input('crosshair').value) }));
    input('graphics').addEventListener('change', () => setComfort({ graphics: input('graphics').value as Graphics, slow: false }));
    input('fill').addEventListener('change', () => setComfort({ fill: input('fill').checked }));
    input('meter').addEventListener('change', () => setComfort({ meter: input('meter').checked }));
    input('full').addEventListener('change', () => void setFullscreen(input('full').checked));
    onFullscreen(() => (input('full').checked = isFullscreen()));
    input('hide').addEventListener('change', () => setHidesAddress(input('hide').checked));
    // The next key or mouse button after clicking one of the keys. (Before anything else hears of it.)
    const take = (e: Event, code: string) => {
      if (!this.waiting || !this.isOpen) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      this.bind(this.waiting, code);
    };
    window.addEventListener('keydown', (e) => take(e, e.code), true);
    window.addEventListener('mousedown', (e) => take(e, 'Mouse' + e.button), true);
    this.root.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** `over` = on top of a match, instead of in the menus. */
  show(over = false): void {
    this.root.classList.toggle('on-top', over);
    this.waiting = null;
    this.el<HTMLInputElement>('volume').value = String(getVolume());
    this.el<HTMLInputElement>('music').value = String(getMusicVolume());
    this.el<HTMLInputElement>('mute').checked = isMuted();
    this.el<HTMLInputElement>('shake').value = String(COMFORT.shake);
    this.el<HTMLInputElement>('calm').checked = COMFORT.calm;
    this.el<HTMLInputElement>('crosshair').value = String(COMFORT.crosshair);
    this.el<HTMLSelectElement>('graphics').value = COMFORT.graphics;
    this.el<HTMLInputElement>('fill').checked = COMFORT.fill;
    this.el<HTMLInputElement>('meter').checked = COMFORT.meter;
    this.el<HTMLInputElement>('full').checked = isFullscreen();
    this.el<HTMLInputElement>('hide').checked = hidesAddress();
    this.refresh();
    super.show();
  }

  private bind(name: BindName, code: string): void {
    this.waiting = null;
    const reserved = [...this.keybinds.pause, ...this.keybinds.devPanel, 'Enter'].includes(code);
    if (code !== 'Escape' && !reserved) {
      const other = KEYS.find(([n]) => n !== name && this.keybinds[n].includes(code))?.[0];
      if (other) this.keybinds[other] = [...this.keybinds[name]]; // already in use: they swap
      this.keybinds[name] = [code];
      saveSetting('keys', Object.fromEntries(KEYS.map(([n]) => [n, this.keybinds[n][0]])));
    }
    this.refresh();
    if (reserved && code !== 'Escape') this.el('status').textContent = 'That key is already used for something else.';
  }

  private refresh(): void {
    this.el('status').textContent = this.waiting ? 'Press a key or mouse button. ESC to keep it.' : 'Click one to change it.';
    this.el('keys').replaceChildren(
      ...KEYS.map(([name, label]) => {
        const b = document.createElement('button');
        const s = document.createElement('span');
        s.textContent = label;
        const k = document.createElement('kbd');
        k.textContent = this.waiting === name ? '...' : keyLabel(this.keybinds[name][0]);
        b.className = this.waiting === name ? 'selected' : '';
        b.append(s, k);
        b.addEventListener('click', () => {
          playSound('ui_click');
          this.waiting = name;
          this.refresh();
        });
        return b;
      }),
    );
  }
}
