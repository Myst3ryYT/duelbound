/**
 * Before a ranked match: your card comes up from below on the left, theirs comes down from above on the right, and they
 * meet at a slanted line. Records, and how many points it's about. Then DUELBOUND, and both leave again.
 * How long it takes: tuning.match.intro (the match only starts counting down after it).
 */
import { BLUE, PINK } from '../config/palette.ts';
import { faceOf } from '../config/cosmetics.ts';
import { tierOf } from '../config/ranks.ts';
import type { Record, Stakes } from '../net/serverProtocol.ts';
import { CARD_H, CARD_W, drawBackground, drawCard, type CardInfo } from './card.ts';
import { text, title } from './pixels.ts';
import { SCREEN_H, SCREEN_W } from './view.ts';

type Ctx = CanvasRenderingContext2D;
export interface Intro {
  me: CardInfo;
  them: CardInfo;
  stakes: Stakes;
}

const INK = '#0b0b0e';
const PAPER = '#f4f1e8';
const HOT = '#ff2a1a';
const MEET = 0.45; // seconds until they meet
const LEAVE = 0.55; // seconds to leave, at the end
const LOGO = 1.35; // ... and DUELBOUND this long before that
const SLANT = 130; // how far the line between them leans to the right
const snap = (v: number) => Math.round(v / 8) * 8;

let met = false;

/** `t` = seconds since it began, out of `total`. `pad` = how much window there is around the screen. True at the moment they slam together. */
export function drawIntro(g: Ctx, i: Intro, t: number, clock: number, total: number, pad: { x: number; y: number }): boolean {
  // 1 = off the screen, 0 = in place.
  const away = t < MEET ? 1 - (t / MEET) ** 3 : Math.max(0, (t - (total - LEAVE)) / LEAVE) ** 2;
  half(g, i.me, i.stakes.mine, 0, snap(away * (SCREEN_H + pad.y * 2 + 60)), t, clock, pad);
  half(g, i.them, i.stakes.theirs, 1, snap(-away * (SCREEN_H + pad.y * 2 + 60)), t, clock, pad);
  if (away === 0) {
    const since = t - MEET;
    if (since < 0.08) {
      g.fillStyle = '#ffffff';
      g.fillRect(-pad.x, -pad.y, SCREEN_W + pad.x * 2, SCREEN_H + pad.y * 2);
    }
    if (t < total - LEAVE - LOGO) stakes(g, i.stakes, since, pad);
    else logo(g, t - (total - LEAVE - LOGO), pad.x);
  } else if (t > MEET) logo(g, 9, pad.x);
  const now = away === 0 && t < total / 2;
  const hit = now && !met;
  met = now;
  return hit;
}

/** Drawn small first, then blown up in one go (otherwise there'd be hairlines between the pixels). */
const small = [0, 1].map(() => ({ back: document.createElement('canvas'), card: document.createElement('canvas') }));
function blowUp(g: Ctx, c: HTMLCanvasElement, w: number, h: number, x: number, y: number, by: number, draw: (s: Ctx) => void): void {
  c.width = w; // (this also wipes it)
  c.height = h;
  draw(c.getContext('2d')!);
  g.imageSmoothingEnabled = false;
  g.drawImage(c, x, y, w * by, h * by);
}

/** One side of the screen: their background, their card, their numbers. `pad` = how much window there is around the screen. */
function half(g: Ctx, c: CardInfo, r: Record, side: 0 | 1, y: number, t: number, clock: number, pad: { x: number; y: number }): void {
  const mid = SCREEN_W / 2;
  const [top, bottom] = [-pad.y, SCREEN_H + pad.y];
  const edge = side ? SCREEN_W + pad.x : -pad.x;
  const seam = (at: number) => mid + SLANT - (at / SCREEN_H) * SLANT * 2;
  g.save();
  g.translate(0, y);
  g.save();
  g.beginPath();
  g.moveTo(edge, top);
  g.lineTo(seam(top), top);
  g.lineTo(seam(bottom), bottom);
  g.lineTo(edge, bottom);
  g.clip();
  const from = side ? seam(bottom) : edge;
  const [w, h] = [Math.ceil((side ? edge - from : seam(top) - edge) / 16), Math.ceil((bottom - top) / 16)];
  blowUp(g, small[side].back, w, h, from, top, 16, (s) => {
    drawBackground(s, c.look, faceOf(c.look, c.face), 0, 0, w, h, 1, clock);
    s.fillStyle = 'rgba(11,11,14,0.5)';
    s.fillRect(0, 0, w, h);
  });
  g.restore();
  // The line between them.
  g.fillStyle = side ? PINK : BLUE;
  for (let k = snap(top); k < bottom; k += 8) g.fillRect(snap(seam(k)) + (side ? 0 : -16), k, 16, 9);

  blowUp(g, small[side].card, CARD_W + 8, CARD_H + 8, side ? SCREEN_W - 96 - 480 : 96, 150, 2, (s) => drawCard(s, c, 0, 0, 1, clock));
  const x = side ? SCREEN_W - 96 - 480 - 40 : 96 + 480 + 40;
  const align = side ? 'right' : 'left';
  const games = r.wins + r.losses;
  const rows: [string, string, string][] = [
    ['RANK', tierOf(c.dp ?? 0).name, tierOf(c.dp ?? 0).rank.color],
    ['POINTS', `${c.dp ?? 0}`, PAPER],
    ['RECORD', `${r.wins}-${r.losses}`, PAPER],
    ['WIN RATE', games ? `${Math.round((r.wins / games) * 100)}%` : 'New', PAPER],
    ['IN A ROW', String(r.streak), r.streak > 2 ? '#ff8a00' : PAPER],
  ];
  rows.forEach(([name, value, color], n) => {
    const since = t - MEET - 0.25 - n * 0.12;
    if (since < 0) return;
    const slide = snap(Math.max(0, 1 - since / 0.12) * 120) * (side ? 1 : -1);
    const top = (side ? 150 : 250) + n * 104;
    text(g, name, x + slide, top, 24, '#a9aba9', align);
    title(g, value, x + slide, top + 32, n ? 48 : value.length > 9 ? 24 : 32, color, align);
  });
  g.restore();
}

/** What it's about, along the bottom. */
function stakes(g: Ctx, s: Stakes, since: number, pad: { x: number; y: number }): void {
  const k = Math.min(1, Math.max(0, (since - 0.9) / 0.12));
  if (!k) return;
  const y = SCREEN_H - snap(k * 168);
  g.fillStyle = INK;
  g.fillRect(-pad.x, y, SCREEN_W + pad.x * 2, 200 + pad.y);
  g.fillStyle = BLUE;
  g.fillRect(-pad.x, y - 8, SCREEN_W / 2 + pad.x, 8);
  g.fillStyle = HOT;
  g.fillRect(SCREEN_W / 2, y - 8, SCREEN_W / 2 + pad.x, 8);
  text(g, 'IF YOU WIN', 640, y + 32, 24, '#a9aba9', 'center');
  title(g, `+${s.win}`, 640, y + 68, 64, BLUE, 'center');
  text(g, 'IF YOU LOSE', 1280, y + 32, 24, '#a9aba9', 'center');
  title(g, s.loss ? String(s.loss) : '0', 1280, y + 68, 64, HOT, 'center');
}

/** DUELBOUND, slammed across both. */
function logo(g: Ctx, since: number, pad: number): void {
  const k = Math.min(1, since / 0.1);
  const y = SCREEN_H / 2;
  const h = snap(k * 136);
  g.fillStyle = INK;
  g.fillRect(-pad, y - h - 16, SCREEN_W + pad * 2, h * 2 + 32);
  g.fillStyle = PINK;
  g.fillRect(-pad, y - h, SCREEN_W + pad * 2, h * 2);
  if (since < 0.05) return;
  const big = Math.max(0, 1 - (since - 0.05) / 0.14);
  const jolt = since < 0.3 ? snap((Math.random() - 0.5) * 24) : 0;
  title(g, 'Duelbound', SCREEN_W / 2 + jolt, y - 72 - big * 60, 152 + Math.round(big * 10) * 8, INK, 'center');
}
