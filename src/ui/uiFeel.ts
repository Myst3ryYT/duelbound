/**
 * Things every menu shares: how big one "pixel" of the interface is (so it's always chunky and always
 * fits the window), and the little sound when the mouse moves onto a button.
 */
import { playSound } from '../audio/sfx.ts';
import type { Look } from '../config/cosmetics.ts';
import { dressed } from '../render/cosmetics.ts';
import { findSprite, FRONT, SIDE } from '../render/sprites.ts';
import { getClass } from '../sim/classes/registry.ts';
import { classInfo } from './classInfo.ts';

/** A button with a click sound. */
export function textButton(label: string, className: string, go: () => void): HTMLButtonElement {
  const b = Object.assign(document.createElement('button'), { textContent: label, className });
  b.addEventListener('click', () => {
    playSound('ui_click');
    go();
  });
  return b;
}

/** A small tile with a fighter's face on it. */
export function classTile(id: string, className: string, go: () => void): HTMLButtonElement {
  const b = textButton('', `tile ${className}`, go);
  b.title = getClass(id)?.name ?? '';
  b.setAttribute('aria-label', b.title);
  b.style.setProperty('--theme', classInfo(id).color);
  const c = Object.assign(document.createElement('canvas'), { width: 21, height: 21 });
  drawHead(c, id);
  b.append(c);
  return b;
}

export function setupUiFeel(root: HTMLElement): void {
  // The menus are designed for 640 x 360 pixels. --u is how many screen pixels each one gets.
  const fit = () => {
    const k = Math.min(window.innerWidth / 640, window.innerHeight / 360);
    document.documentElement.style.setProperty('--u', `${Math.max(0.5, Math.floor(k * 2) / 2)}px`);
  };
  fit();
  window.addEventListener('resize', fit);
  root.addEventListener('mouseover', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (b && !b.disabled && !b.contains((e as MouseEvent).relatedTarget as Node | null)) playSound('ui_hover');
  });
}

/** Draw a class's little portrait onto a canvas (cleared first). `walking` = step through its walk frames. */
export function drawPortrait(canvas: HTMLCanvasElement, classId: string, time = 0, walking = false, view: 'front' | 'side' = 'front', look?: Look, sheet = getClass(classId)?.sprite ?? ''): void {
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  const s = dressed(classId, look, 0, sheet)?.icon(view === 'side' ? SIDE : FRONT, walking ? 'walk' : 'stand', walking ? Math.floor(time * 7) % 2 : 0) ?? findSprite(sheet);
  if (!s) return;
  const w = canvas.width;
  const h = Math.round(w * s.aspect);
  const bob = !walking && Math.floor(time * 1.6) % 2 ? 1 : 0;
  ctx.drawImage(s.image, 0, canvas.height - h - bob, w, h);
}

/** Just the head and shoulders, for small tiles (a 21 x 21 canvas). False = the picture hasn't loaded yet. */
export function drawHead(canvas: HTMLCanvasElement, classId: string, look?: Look): boolean {
  const s = dressed(classId, look)?.icon() ?? findSprite(getClass(classId)?.sprite ?? '');
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (s) ctx.drawImage(s.image, 0, 1);
  return !!s;
}
