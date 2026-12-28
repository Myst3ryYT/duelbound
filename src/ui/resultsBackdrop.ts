/**
 * Behind the results screen: print marks, a dot grid, halftone, a globe and two news tickers, in the winner's or loser's
 * colour. (The turning rays underneath are plain CSS.) Drawn one canvas pixel per interface pixel, like everything in the menus.
 */
import { barcode, globe, text, textWidth, title } from '../render/pixels.ts';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b0b0e';
const PAPER = '#e9e7df';
const PINK = '#ff5fb0';
const BAND = 29; // width of the slab on the left (the card starts a bit after it)
const STRIP = 15; // height of a ticker

export class ResultsBackdrop {
  private still = document.createElement('canvas'); // everything that doesn't move (redrawn when the window changes)
  private made = '';

  /** `score` = rounds, like "2 - 1". `t` = seconds since the screen came up. */
  draw(canvas: HTMLCanvasElement, won: boolean, name: string, score: string, t: number): void {
    const u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 2;
    const [w, h] = [Math.ceil(window.innerWidth / u), Math.ceil(window.innerHeight / u)];
    const color = won ? '#43b4ff' : '#ff2a1a';
    const now = [w, h, won, name, score].join();
    if (now !== this.made) {
      this.made = now;
      for (const c of [canvas, this.still]) [c.width, c.height] = [w, h];
      canvas.style.setProperty('--cols', String(w));
      canvas.style.setProperty('--rows', String(h));
      this.print(this.still.getContext('2d')!, w, h, color, won, score);
    }
    const g = canvas.getContext('2d')!;
    g.clearRect(0, 0, w, h);
    g.drawImage(this.still, 0, 0);
    globe(g, w - 34, 46, 24, t, color);

    // The tickers slide in from the sides, then keep running, one each way.
    const come = Math.max(0, 1 - t / 0.35) ** 2;
    const words = `${won ? 'VICTORY' : 'DEFEAT'} /// ${name.toUpperCase()} WINS ${score} /// DUELBOUND /// ${won ? 'WHO IS NEXT?' : 'GO AGAIN.'} /// `;
    const long = Math.max(1, textWidth(g, words, 8));
    for (const [y, way] of [[0, -1], [h - STRIP, 1]]) {
      const off = Math.round(come * w * way);
      g.fillStyle = INK;
      g.fillRect(off, y, w, STRIP);
      g.fillStyle = color;
      g.fillRect(off, y ? y - 2 : STRIP, w, 2);
      const run = Math.floor((t * 16) % long);
      for (let x = way < 0 ? -run : run - long; x < w; x += long) text(g, words, x + off, y + 4, 8, y ? PAPER : PINK);
    }
  }

  private print(g: Ctx, w: number, h: number, color: string, won: boolean, score: string): void {
    g.clearRect(0, 0, w, h);
    // A slab down the left edge, breaking up into halftone behind the card.
    g.fillStyle = color;
    g.fillRect(0, 0, BAND, h);
    for (let i = 0; i * 8 < 120; i++)
      for (let y = 0; y < h; y += 8) {
        const s = 7 - Math.floor(i / 2);
        if (s > 0) g.fillRect(BAND + i * 8 - (s >> 1), y + (i % 2) * 4 - (s >> 1), s, s);
      }
    // Dot grid on the rest
    g.fillStyle = 'rgba(233,231,223,0.28)';
    for (let y = 24; y < h - 20; y += 12) for (let x = 162; x < w; x += 12) g.fillRect(x, y, 1, 1);
    // The result once more, huge, running up that slab.
    g.save();
    g.translate(5, h - STRIP - 8);
    g.rotate(-Math.PI / 2);
    title(g, won ? 'Victory' : 'Defeat', 0, 0, 24, INK);
    g.restore();
    // Print marks, a barcode, the score
    g.fillStyle = PAPER;
    for (const [x, y] of [[238, 28], [238, h - 28], [w - 12, h - 28]]) {
      g.fillRect(x - 4, y, 9, 1);
      g.fillRect(x, y - 4, 1, 9);
    }
    g.fillStyle = INK;
    g.fillRect(34, h - STRIP - 17, 128, 13);
    barcode(g, 37, h - STRIP - 15, 60, 9, PAPER, won ? 3 : 8, 1);
    text(g, `RESULT ${score}`, 103, h - STRIP - 14, 8, PAPER);
  }
}
