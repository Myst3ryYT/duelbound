/**
 * After a match: the winner's card comes up and grows, then moves over for how it went, what it did to your rank,
 * and a big button for the next one. (The VICTORY / DEFEAT right after the K.O. is drawn by render/hud.ts.)
 */
import { playSound } from '../audio/sfx.ts';
import type { SoundId } from '../config/assets.ts';
import { COMFORT } from '../platform/comfort.ts';
import type { Result } from '../net/matchmaker.ts';
import type { MatchStats } from '../render/juice.ts';
import { CARD_H, CARD_W, drawCard, type CardInfo } from '../render/card.ts';
import { classInfo } from './classInfo.ts';
import { RankChange } from './rankedScreens.ts';
import { ResultsBackdrop } from './resultsBackdrop.ts';
import { drawHead } from './uiFeel.ts';

export interface MatchOver {
  won: boolean;
  cards: CardInfo[]; // of the winner (2v2: both of them)
  stats: MatchStats;
  seat: number; // which fighter we were
  side: 0 | 1;
  status: string;
  again: string; // what the main button says
  leave?: string; // ... and the other one
  prize?: { image: string; text: string } | null; // a trophy that was just won
}

const COUNT_FROM = 1.7; // seconds: the card is in its place, the numbers start running
const COUNT_TIME = 0.9;
/** What you hear when (seconds). It follows the card's and the numbers' movements in styles/results.css (card-in, sheet-in). */
const CUES: [at: number, sound: SoundId | 'grow'][] = [[0, 'card_in'], [0.68, 'grow'], [1.24, 'card_over'], [1.65, 'sheet_line'], [1.78, 'sheet_line'], [1.92, 'sheet_line'], [COUNT_FROM + COUNT_TIME, 'count_done']];
const CARD_ROOM = 8; // for its shadow

export class MatchOverMenu {
  private root = document.createElement('div');
  private rank = new RankChange();
  private cards: CardInfo[] = [];
  private began = 0;
  private backdrop = new ResultsBackdrop();
  private won = false;
  private words = ['', '']; // for the tickers: who won, and the rounds
  private heard = 0; // seconds up to which the sounds have been played
  private lastTick = 0;
  private numbers: { el: HTMLElement; value: number; digits: number; unit: string }[] = [];
  private pending: Result | null = null; // (waits until the card is in its place)

  constructor(parent: HTMLElement, callbacks: { onRematch: () => void; onLeave: () => void; onFriend: () => void; onReport: () => void }) {
    this.root.className = 'overlay results';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="rays"></div>
      <canvas class="print" data-id="print"></canvas>
      <canvas class="winner-card" data-id="card"></canvas>
      <div class="sheet">
        <h1 data-id="title"></h1>
        <p class="tag" data-id="tag"></p>
        <div class="rounds" data-id="rounds"></div>
        <div class="share"><span><b data-id="dealt"></b> dealt</span><span>taken <b data-id="taken"></b></span><div><i data-id="bar"></i></div></div>
        <div class="numbers" data-id="numbers"></div>
        <div class="prize" data-id="prize" hidden><img alt=""><span></span></div>
        <div class="prize" data-id="dp" hidden></div>
        <div class="status" data-id="status"></div>
        <div class="go"><button class="primary" data-id="rematch"></button><button data-id="leave"></button></div>
        <div class="row" data-id="them" hidden><button data-id="friend">Add friend</button><button data-id="report">Report player</button></div>
      </div>`;
    parent.appendChild(this.root);
    for (const [id, go] of [['rematch', callbacks.onRematch], ['leave', callbacks.onLeave], ['friend', callbacks.onFriend], ['report', callbacks.onReport]] as const)
      this.el(id).addEventListener('click', () => {
        playSound('ui_click');
        go();
      });
  }

  /** Online: what you can do about the other player. */
  setThem(friend: boolean, report: boolean): void {
    this.el('them').hidden = !friend && !report;
    this.el('friend').hidden = !friend;
    this.el('report').hidden = !report;
  }

  private el(id: string): HTMLElement {
    return this.root.querySelector(`[data-id="${id}"]`) as HTMLElement;
  }
  get isOpen(): boolean {
    return !this.root.hidden;
  }

  show(o: MatchOver): void {
    const { won, stats: s } = o;
    this.root.classList.toggle('won', won);
    this.root.classList.toggle('pair', o.cards.length > 1);
    this.el('title').textContent = won ? 'Victory' : 'Defeat';
    this.el('tag').textContent = headline(o);
    this.el('rematch').textContent = o.again;
    this.el('leave').textContent = o.leave ?? 'Back to menu';
    const box = this.el('prize');
    box.hidden = !o.prize;
    if (o.prize) {
      box.querySelector('img')!.src = o.prize.image;
      box.querySelector('span')!.textContent = o.prize.text;
    }

    // The rounds: who you were, who they were, who won.
    this.el('rounds').replaceChildren(...s.rounds.flatMap((r) => {
      if (!r) return [];
      const d = document.createElement('div');
      d.className = r.winner === o.side ? 'ours' : '';
      const mine = r.classes.filter((_, i) => i < r.classes.length / 2 === (o.side === 0));
      const theirs = r.classes.filter((_, i) => i < r.classes.length / 2 !== (o.side === 0));
      d.append(...mine.map(head), Object.assign(document.createElement('b'), { textContent: r.winner === o.side ? 'Won' : 'Lost' }), ...theirs.map(head));
      return [d];
    }));

    this.numbers = [];
    const number = (el: HTMLElement, value: number, digits = 0, unit = '') => this.numbers.push({ el, value, digits, unit });
    number(this.el('dealt'), s.dealt);
    number(this.el('taken'), s.taken);
    this.el('bar').style.setProperty('--share', `${(s.dealt / Math.max(1, s.dealt + s.taken)) * 100}%`);
    const rows: [string, number, number?, string?][] = [
      ['Hits landed', s.hits],
      ['Best combo', s.bestCombo],
      ['Biggest hit', s.bestHit],
      ['Counters', s.counters],
      ['Damage a second', s.dealt / Math.max(1, s.time), 1],
      ['Time fighting', s.time, 0, ' s'],
    ];
    this.el('numbers').replaceChildren(...rows.map(([name, value, digits, unit]) => {
      const d = document.createElement('div');
      const b = document.createElement('b');
      number(b, value, digits, unit);
      d.append(b, Object.assign(document.createElement('span'), { textContent: name }));
      return d;
    }));

    this.won = won;
    const mine = s.rounds.filter((r) => r?.winner === o.side).length;
    const theirs = s.rounds.filter(Boolean).length - mine;
    this.words = [o.cards.map((c) => c.name).join(' + '), `${Math.max(mine, theirs)} - ${Math.min(mine, theirs)}`];
    this.heard = -1;
    this.lastTick = 0;
    this.cards = o.cards;
    const c = this.el('card') as HTMLCanvasElement;
    c.width = (CARD_W + CARD_ROOM) * o.cards.length;
    c.height = CARD_H + CARD_ROOM;
    this.began = performance.now() / 1000;
    this.pending = null;
    this.setDp('');
    this.setThem(false, false);
    this.setStatus(o.status);
    this.root.hidden = false;
    this.draw(this.began);
  }

  /** Every frame: the card moves, the numbers run up. */
  draw(now: number): void {
    if (!this.isOpen) return;
    const c = this.el('card') as HTMLCanvasElement;
    const g = c.getContext('2d')!;
    g.clearRect(0, 0, c.width, c.height);
    this.cards.forEach((card, i) => drawCard(g, card, i * (CARD_W + CARD_ROOM), 0, 1, now));
    const t = now - this.began;
    this.backdrop.draw(this.el('print') as HTMLCanvasElement, this.won, this.words[0], this.words[1], COMFORT.calm ? 9 : t);
    this.sounds(t);
    const k = 1 - (1 - Math.max(0, Math.min(1, (t - COUNT_FROM) / COUNT_TIME))) ** 3;
    for (const n of this.numbers) {
      const words = (n.value * k).toFixed(n.digits) + n.unit;
      if (n.el.textContent !== words) n.el.textContent = words;
    }
    if (this.pending && t > COUNT_FROM) {
      this.el('dp').replaceChildren(this.rank.root);
      this.rank.show(this.pending);
      this.pending = null;
    }
  }

  private sounds(t: number): void {
    // (only the latest one, if the window was busy for a moment; calm menus have no flying card to hear)
    const due = CUES.filter(([at]) => at > this.heard && at <= t && (!COMFORT.calm || at > COUNT_FROM)).pop();
    if (due) playSound(due[1] === 'grow' ? (this.won ? 'card_big' : 'card_big_lost') : due[1]);
    this.heard = t;
    const k = (t - COUNT_FROM) / COUNT_TIME;
    if (k <= 0 || k >= 1 || t - this.lastTick < 0.05) return;
    this.lastTick = t;
    playSound('count_tick', { pitch: 0.7 + k * 0.8 });
  }

  /** Ranked: what the match did to your Duel Points. */
  setDp(text: string): void {
    this.el('dp').hidden = !text;
    this.el('dp').textContent = text;
  }
  /** The server has decided: show what it did to your rank. */
  setResult(r: Result): void {
    this.setDp('Counting points...');
    this.pending = r;
  }

  setStatus(text: string): void {
    this.el('status').textContent = text;
  }

  hide(): void {
    this.root.hidden = true;
  }
}

/** A few words about how it went. */
function headline({ won, side, stats: s }: MatchOver): string {
  const rounds = s.rounds.filter(Boolean);
  const lost = rounds.filter((r) => r.winner !== side).length;
  if (!rounds.length) return won ? 'That was quick' : 'Next time'; // (someone left)
  if (!won) return lost < rounds.length ? 'So close' : s.dealt > s.taken ? 'You hit harder. They won anyway' : 'Shake it off';
  if (!s.taken && s.dealt) return 'Not a scratch';
  if (!lost) return 'Flawless';
  return rounds[0].winner !== side ? 'What a comeback' : 'Clean work';
}

function head(id: string): HTMLCanvasElement {
  const c = Object.assign(document.createElement('canvas'), { width: 21, height: 21 });
  c.style.background = classInfo(id).color;
  drawHead(c, id);
  return c;
}
