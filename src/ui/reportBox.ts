/** A small form over everything: report a ranked opponent, or a bug. Admins read them (ui/adminScreen.ts). */
import { playSound } from '../audio/sfx.ts';
import { sendReport } from '../net/account.ts';

const REASONS = ['Cheating', 'Rude in chat', 'Offensive name', 'Not really playing'];

export class ReportBox {
  private root = document.createElement('div');
  private about = ''; // '' = a bug
  private reason = '';
  private chat: string[] = [];

  constructor(parent: HTMLElement, private version: string) {
    this.root.className = 'overlay on-top';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="menu-box wide">
        <h1><button class="back" data-id="back">Back</button><span data-id="title"></span></h1>
        <p data-id="intro"></p>
        <div class="reasons" data-id="reasons"></div>
        <textarea class="link" data-id="text" rows="4" maxlength="800"></textarea>
        <div class="status" data-id="status"></div>
        <button class="primary" data-id="send">Send</button>
      </div>`;
    parent.appendChild(this.root);
    const click = (id: string, fn: () => void) =>
      this.el(id).addEventListener('click', () => {
        playSound('ui_click');
        fn();
      });
    click('back', () => (this.root.hidden = true));
    click('send', () => void this.send());
    // (before anything else hears of it: Esc closes this and nothing behind it, and typing isn't playing)
    window.addEventListener('keydown', (e) => {
      if (this.root.hidden) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') this.root.hidden = true;
    }, true);
  }

  private el<T extends HTMLElement = HTMLElement>(id: string): T {
    return this.root.querySelector(`[data-id="${id}"]`) as T;
  }

  bug(): void {
    this.open('', 'Report a bug', 'What happened, and what were you doing? Please leave out anything personal.', []);
  }
  /** `chat` = the last things they wrote: goes along with the report. */
  player(name: string, chat: string[]): void {
    this.open(name, 'Report', `What did ${name} do?${chat.length ? ' Their last chat messages are sent along.' : ''}`, chat);
  }

  private open(about: string, title: string, intro: string, chat: string[]): void {
    this.about = about;
    this.chat = chat;
    this.reason = '';
    this.el('title').textContent = title;
    this.el('intro').textContent = intro;
    this.el<HTMLTextAreaElement>('text').value = '';
    this.el('text').setAttribute('placeholder', about ? 'Anything to add? (you can leave this empty)' : 'It broke when...');
    this.el('reasons').hidden = !about;
    this.el<HTMLButtonElement>('send').disabled = false;
    this.say('');
    this.showReasons();
    this.root.hidden = false;
    if (!about) this.el('text').focus();
  }

  private showReasons(): void {
    this.el('reasons').replaceChildren(...REASONS.map((r) => {
      const b = document.createElement('button');
      b.textContent = r;
      b.className = r === this.reason ? 'selected' : '';
      b.addEventListener('click', () => {
        playSound('ui_click');
        this.reason = r;
        this.showReasons();
      });
      return b;
    }));
  }

  private say(text: string, error = false): void {
    this.el('status').textContent = text;
    this.el('status').classList.toggle('error', error);
  }

  private async send(): Promise<void> {
    const text = this.el<HTMLTextAreaElement>('text').value.trim();
    if (this.about && !this.reason) return this.say('Pick what they did first.', true);
    if (!this.about && !text) return this.say('Write what happened first.', true);
    const button = this.el<HTMLButtonElement>('send');
    button.disabled = true;
    this.say('Sending...');
    try {
      if (this.about) await sendReport('player', [this.reason, text, ...this.chat.map((l) => `chat: ${l}`)].filter(Boolean).join('\n'), this.about);
      else await sendReport('bug', `${text}\n(version ${this.version}, window ${window.innerWidth} x ${window.innerHeight})`);
      this.say('Sent. Thank you.');
      setTimeout(() => (this.root.hidden = true), 1200);
    } catch (err) {
      button.disabled = false;
      this.say((err as Error).message, true);
    }
  }
}
