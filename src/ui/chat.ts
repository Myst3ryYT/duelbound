/**
 * Chat with your opponent, bottom left over everything. ENTER opens the text box, ENTER again sends.
 * Lines fade after a while during a match. The MUTE button hides everything they write.
 */
import { playSound } from '../audio/sfx.ts';
import { RUDE } from '../config/names.ts';
import { loadSetting, saveSetting } from '../platform/storage.ts';

const MAX_LENGTH = 100;
const PER_10_SECONDS = 6; // messages you can send (and see from them) in ten seconds

export class Chat {
  private root: HTMLDivElement;
  private lines: HTMLElement;
  private box: HTMLInputElement;
  private muteButton: HTMLButtonElement;
  private muted = loadSetting('chatMuted', false);
  private send: ((text: string) => void) | null = null;
  private sent: number[] = [];
  private got: number[] = [];
  /** The last things they wrote (for a report). */
  heard: string[] = [];

  /** `onType` = the text box opened (so held keys can be let go). */
  constructor(parent: HTMLElement, onType: () => void) {
    this.root = document.createElement('div');
    this.root.className = 'chat';
    this.root.hidden = true;
    this.root.innerHTML = `<div class="lines"></div><div class="write"><input type="text" maxlength="${MAX_LENGTH}" placeholder="ENTER to chat" autocomplete="off" spellcheck="false"><button></button></div>`;
    parent.appendChild(this.root);
    this.lines = this.root.querySelector('.lines')!;
    this.box = this.root.querySelector('input')!;
    this.muteButton = this.root.querySelector('button')!;
    this.showMuted();
    this.muteButton.addEventListener('click', () => {
      this.muted = !this.muted;
      saveSetting('chatMuted', this.muted);
      this.showMuted();
      this.muteButton.blur();
    });
    this.box.addEventListener('focus', onType);
    this.box.addEventListener('keydown', (e) => {
      e.stopPropagation(); // typing isn't playing
      if (e.key === 'Escape') this.box.blur();
      if (e.key !== 'Enter') return;
      const text = this.box.value.trim();
      this.box.value = '';
      this.box.blur();
      if (text && this.send && allowed(this.sent)) {
        this.send(text);
        this.add('You', text, true);
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || this.root.hidden || e.target instanceof HTMLInputElement || e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      this.box.focus();
    });
  }

  get isOpen(): boolean {
    return this.send !== null;
  }

  /** Start chatting (with an empty screen), or stop with null. */
  open(send: ((text: string) => void) | null): void {
    this.send = send;
    this.root.hidden = !send;
    this.lines.innerHTML = '';
    if (send) this.heard = [];
    this.box.value = '';
    this.box.blur();
  }

  /** They wrote something. (`from` nobody: news about the room.) */
  receive(from: string, text: string): void {
    if (!from) return this.add('', text, false);
    this.heard = [...this.heard, text].slice(-6);
    if (this.muted || !allowed(this.got)) return;
    this.add(from, text, false);
    playSound('ui_hover');
  }

  private add(from: string, text: string, mine: boolean): void {
    const line = document.createElement('div');
    const who = document.createElement('b');
    who.textContent = from;
    line.className = mine ? 'mine' : '';
    line.append(who, ' ' + text.replace(RUDE, (w) => '*'.repeat(w.length)));
    this.lines.appendChild(line);
    while (this.lines.children.length > 6) this.lines.firstChild!.remove();
  }

  private showMuted(): void {
    this.muteButton.textContent = this.muted ? 'Unmute' : 'Mute';
  }
}

function allowed(times: number[]): boolean {
  const now = performance.now();
  while (times.length && times[0] < now - 10000) times.shift();
  if (times.length >= PER_10_SECONDS) return false;
  times.push(now);
  return true;
}
