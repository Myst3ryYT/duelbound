/**
 * Your card: the picture other players get to know you by. A fighter (the one you chose, in your paint) in front of
 * your background, with your frame around it, your name, title and rank. Your profile picture is the top of the same card.
 * Drawn on any canvas: friends list, locker, match intro, results. (What there is to wear: config/cosmetics.ts.)
 */
import { faceOf, itemOf, type Look } from '../config/cosmetics.ts';
import { tierOf } from '../config/ranks.ts';
import { classInfo } from '../ui/classInfo.ts';
import { getClass } from '../sim/classes/registry.ts';
import { dressed } from './cosmetics.ts';
import { findSprite, outlineOf } from './sprites.ts';
import { cardFx, frameFx, paintGlow } from './vfx.ts';
import { text, textWidth, title } from './pixels.ts';

type Ctx = CanvasRenderingContext2D;
const INK = '#0b0b0e';

export interface CardInfo {
  name: string;
  dp: number | null; // null = no account
  look?: Look;
  face?: string; // show this fighter instead of the one they chose (someone without an account, a bot)
}
export const CARD_W = 240;
export const CARD_H = 336;

/** The background: theirs, or their fighter's colour with a darker corner. */
export function drawBackground(g: Ctx, look: Look | undefined, classId: string, x: number, y: number, w: number, h: number, u: number, clock: number): void {
  const card = itemOf(look?.card);
  g.fillStyle = classInfo(classId).color;
  g.fillRect(x, y, w, h);
  if (card) return cardFx(card)?.(g, x, y, w, h, u, clock, card);
  g.fillStyle = 'rgba(11,11,14,0.18)';
  for (let i = 0; i < h; i += u) g.fillRect(x + w - Math.max(0, Math.floor(((i - h * 0.3) * (w / h)) / u) * u), y + i, w, u);
}

/** A fighter from the front, `u` per pixel, the middle of their feet-side edge at (x, y). Walking = steps on the spot. */
export function drawFigure(g: Ctx, look: Look | undefined, classId: string, x: number, bottom: number, u: number, clock: number, side = false, flip = false): void {
  const s = dressed(classId, look, clock)?.[side ? 'side' : 'front'][0] ?? findSprite(getClass(classId)?.sprite ?? '');
  if (!s) return;
  const [w, h] = [s.image.width * u, s.image.height * u];
  const top = bottom - h + (Math.floor(clock * 1.6) % 2 ? u : 0);
  paintGlow(g, look?.paint, x, bottom - h / 2, clock, (u / 3) * 0.85);
  g.save();
  g.translate(x, 0);
  if (flip) g.scale(-1, 1);
  g.drawImage(outlineOf(s.image, INK), -w / 2 - u, top - u, w + u * 2, h + u * 2);
  g.drawImage(s.image, -w / 2, top, w, h);
  g.restore();
}

/** The profile picture: head and shoulders. False = the pictures haven't loaded yet. */
export function drawAvatar(g: Ctx, look: Look | undefined, x: number, y: number, size: number, u: number, clock: number, classId = faceOf(look)): boolean {
  g.save();
  g.beginPath();
  g.rect(x, y, size, size);
  g.clip();
  g.imageSmoothingEnabled = false;
  drawBackground(g, look, classId, x, y, size, size, u, clock);
  const s = dressed(classId, look, clock)?.front[0];
  if (s) {
    const left = x + Math.floor((size / u - s.image.width) / 2) * u;
    g.drawImage(outlineOf(s.image, INK), left - u, y + u * 2, (s.image.width + 2) * u, (s.image.height + 2) * u);
    g.drawImage(s.image, left, y + u * 3, s.image.width * u, s.image.height * u);
  }
  const frame = itemOf(look?.frame);
  frameFx(frame)?.(g, x, y, size, size, u, clock, frame!);
  g.restore();
  return !!s;
}
/** The same on a small canvas of its own (one canvas pixel per pixel). */
export const avatarOn = (canvas: HTMLCanvasElement, look: Look | undefined, clock: number, classId?: string): boolean => drawAvatar(canvas.getContext('2d')!, look, 0, 0, canvas.width, 1, clock, classId ?? faceOf(look));

/** The whole card, with its top left corner at (x, y). It's 240 x 336, times `k`. */
export function drawCard(g: Ctx, c: CardInfo, x: number, y: number, k: number, clock: number): void {
  const classId = faceOf(c.look, c.face);
  const u = 4;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.imageSmoothingEnabled = false;
  g.fillStyle = 'rgba(11,11,14,0.35)';
  g.fillRect(8, 8, CARD_W, CARD_H);
  g.beginPath();
  g.rect(0, 0, CARD_W, CARD_H);
  g.clip();
  drawBackground(g, c.look, classId, 0, 0, CARD_W, CARD_H, u, clock);
  drawFigure(g, c.look, classId, CARD_W / 2, 228, 8, clock);
  // The plate at the bottom: name, title, rank.
  const worn = itemOf(c.look?.title)?.name;
  g.fillStyle = INK;
  g.fillRect(0, 212, CARD_W, CARD_H);
  const size = textWidth(g, c.name.toUpperCase(), 24, true) < CARD_W - 60 ? 24 : 16;
  title(g, c.name, CARD_W / 2, 224 + (24 - size) / 2, size, '#f4f1e8', 'center');
  if (worn) text(g, worn.toUpperCase(), CARD_W / 2, 253, textWidth(g, worn.toUpperCase(), 16) < CARD_W - 60 ? 16 : 8, '#ff5fb0', 'center');
  if (c.dp !== null) {
    const tier = tierOf(c.dp);
    g.fillStyle = tier.rank.color;
    g.fillRect(36, 276, CARD_W - 72, 22);
    text(g, tier.name.toUpperCase(), CARD_W / 2, 280, 16, INK, 'center');
  }
  const frame = itemOf(c.look?.frame);
  if (frame) frameFx(frame)?.(g, 0, 0, CARD_W, CARD_H, u, clock, frame);
  else {
    g.fillStyle = INK;
    for (const [a, b, w, h] of [[0, 0, CARD_W, u], [0, CARD_H - u, CARD_W, u], [0, 0, u, CARD_H], [CARD_W - u, 0, u, CARD_H]]) g.fillRect(a, b, w, h);
  }
  g.restore();
}
