/**
 * A little stage: a fighter showing off cosmetics on a canvas, with the same effects as in a match
 * (render/fx/). The shop and the locker have a big one, and a tiny one for every item.
 */
import { ART_PIXEL } from '../config/assets.ts';
import { itemOf, type Item, type Look, type Slot } from '../config/cosmetics.ts';
import { dressed, trailColor } from '../render/cosmetics.ts';
import { Particles } from '../render/particles.ts';
import { pixelDisc } from '../render/pixels.ts';
import { BACK, findSprite, FRONT, inked, SIDE, washed } from '../render/sprites.ts';
import { auraFx, paintGlow } from '../render/fx/auras.ts';
import { cardFx, frameFx } from '../render/fx/cards.ts';
import { entranceFx } from '../render/fx/entrances.ts';
import { koFx } from '../render/fx/knockouts.ts';
import { drawPet } from '../render/fx/pets.ts';
import { trailFx } from '../render/fx/trails.ts';
import { winFx } from '../render/fx/wins.ts';

const P = ART_PIXEL;
const INK = '#0b0b0e';
/** How long one showing of each kind takes, in seconds (then it starts over). */
const LOOP: Partial<Record<Slot, number>> = { trail: 1.5, entrance: 3.4, ko: 3, win: 6 };

export class Stage {
  readonly canvas: HTMLCanvasElement;
  classId = '';
  look: Look = {};
  /** The kind of thing being shown off (null = just stand there). */
  slot: Slot | null = null;
  floor = '#c9c7be';
  private g: CanvasRenderingContext2D;
  private small: boolean; // one of the little ones
  private fx = new Particles();
  private t = 0;
  private last = 0;
  private round = -1;
  private hiddenFor = 0;
  private trailAt = 0;
  private marks: { x: number; y: number; r: number; c: string }[] = [];

  /** Size in art pixels. `fine` = canvas pixels per art pixel (more than one: soft light really looks soft). */
  constructor(canvas: HTMLCanvasElement, private width: number, private height: number, private fine = 1) {
    this.canvas = canvas;
    this.small = width < 60;
    canvas.width = width * fine;
    canvas.height = height * fine;
    this.g = canvas.getContext('2d')!;
  }

  /** Something else is being shown: start from the beginning. */
  restart(): void {
    this.t = 0;
    this.round = -1;
    this.last = 0;
    this.marks = [];
    this.fx.clear();
  }

  draw(now: number): void {
    const dt = this.last ? Math.min(0.1, now - this.last) : 0;
    this.last = now;
    this.t += dt;
    const { g, t, slot, look } = this;
    const [w, h] = [this.width * P, this.height * P];
    const [x, y] = [w / 2, h * 0.58];
    const loop = (slot && LOOP[slot]) || Infinity;
    const at = loop === Infinity ? t : t % loop;
    const round = loop === Infinity ? 0 : Math.floor(t / loop);
    const fresh = round !== this.round;
    if (fresh) {
      this.round = round;
      this.fx.clear();
      this.marks = [];
      this.trailAt = -60;
      this.hiddenFor = slot === 'entrance' ? entranceFx(this.fx, x, y, itemOf(look.entrance)) : 0;
    }

    g.setTransform(this.fine / P, 0, 0, this.fine / P, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = this.floor;
    g.fillRect(0, 0, w, h);
    const card = slot === 'card' ? itemOf(look.card) : undefined;
    if (card) {
      g.save();
      cardFx(card)?.(g, 0, 0, w, h, P, t, card);
      g.restore();
    } else {
      g.fillStyle = 'rgba(11,11,14,0.07)'; // floor tiles
      for (let i = 0; i < w; i += 24 * P) g.fillRect(i, 0, P, h);
      for (let i = 12 * P; i < h; i += 24 * P) g.fillRect(0, i, w, P);
    }
    for (const m of this.marks) pixelDisc(g, m.x, m.y, m.r, m.r * 0.7, m.c);

    this.fx.draw(g, dt, true);
    if (slot === 'trail') this.dash(at, dt, w, y);
    else if (slot === 'ko') this.knockOut(at, dt, x, y);
    else this.stand(x, y, dt, at);
    this.fx.draw(g, dt, false);
    const frame = slot === 'frame' ? itemOf(look.frame) : undefined;
    frameFx(frame)?.(g, 0, 0, w, h, P, t, frame!);
  }

  private stand(x: number, y: number, dt: number, at: number): void {
    const { g, t, slot, look, small } = this;
    if (at < this.hiddenFor) return;
    const pet = !small || slot === 'pet' ? itemOf(look.pet) : undefined;
    if (pet?.shape) {
      if (small) return drawPet(g, pet.shape, x, y - 6, t, false, false);
      drawPet(g, pet.shape, x - 58, y + 24, t, true, false);
    }
    const aura = itemOf(look.aura);
    if (aura) auraFx(aura)?.(g, this.fx, x, y, t, dt, false, aura);
    const win = slot === 'win' && at > 0.5 ? itemOf(look.win) : undefined;
    const pose = win ? winFx(win)?.(g, this.fx, x, y, at - 0.5, dt, false, win) : undefined;
    if (!pose?.hidden) this.fighter(x, y - (pose ? pose.up : 0), pose ? (['front', 'side', 'back', 'left'] as const)[pose.face] : 'front', false);
    if (aura) auraFx(aura)?.(g, this.fx, x, y, t, dt, true, aura);
    if (win) winFx(win)?.(g, this.fx, x, y, at - 0.5, dt, true, win);
  }

  /** Runs across, over and over. */
  private dash(at: number, dt: number, w: number, y: number): void {
    const item = itemOf(this.look.trail);
    const go = trailFx(item);
    const x = Math.min(w + 80, -60 + at * Math.max(300, w * 1.35));
    for (; go && this.trailAt < x && this.trailAt < w + 40; this.trailAt += 9) go(this.fx, this.trailAt, y, 1, 0, Math.floor(this.trailAt / 9) + 60, item!);
    if (!dt || x > w + 60) return;
    const f = dressed(this.classId, this.look, this.t)?.icon(SIDE, 'walk').image;
    for (let i = 3; f && i >= 1; i--) {
      this.g.globalAlpha = 0.7 / i;
      this.g.drawImage(washed(f, trailColor(this.look, i, this.t) ?? INK), Math.round((x - i * 26) / P) * P - 10 * P, Math.round(y / P) * P - 13 * P, f.width * P, f.height * P);
    }
    this.g.globalAlpha = 1;
    this.fighter(x, y, 'side', true);
  }

  /** You on the left, the dummy on the right. For a moment. */
  private knockOut(at: number, dt: number, x: number, y: number): void {
    const { small } = this;
    const [me, them] = small ? [-999, x] : [x - 66, x + 50];
    this.fighter(me, y, 'side', false);
    const dummy = findSprite('dummy');
    if (at < 0.6 && dummy) this.sprite(dummy.image, them + (at > 0.5 ? P * 2 : 0), y);
    if (at >= 0.6 && at - dt < 0.6) koFx(this.fx, them, y, itemOf(this.look.ko), { mark: (mx, my, r, c) => this.marks.push({ x: mx, y: my, r, c }), shake: () => {} });
  }

  private fighter(x: number, y: number, face: 'front' | 'side' | 'back' | 'left', walking: boolean): void {
    const all = dressed(this.classId, this.look, this.t);
    if (!all) return;
    const f = all.icon(face === 'front' ? FRONT : face === 'back' ? BACK : SIDE, walking ? 'walk' : 'stand', walking ? Math.floor(this.t * 12) % 4 : 0);
    paintGlow(this.g, this.look.paint, x, y, this.t);
    pixelDisc(this.g, x, y + 36, 27, 9, 'rgba(11,11,14,0.25)');
    this.sprite(f.image, x, y - (Math.floor(this.t * 1.6) % 2 && !walking ? P : 0), face === 'left');
  }

  private sprite(image: HTMLCanvasElement | HTMLImageElement, x: number, y: number, flip = false): void {
    const { g } = this;
    const [w, h] = [image.width * P, image.height * P];
    g.save();
    g.translate(Math.round(x / P) * P, Math.round(y / P) * P);
    if (flip) g.scale(-1, 1);
    const [left, top] = [-Math.floor(image.width / 2) * P, -Math.floor(image.height / 2) * P];
    g.drawImage(inked(image, INK), left - P, top - P, w + P * 2, h + P * 2);
    g.restore();
  }
}

/** A tiny stage for one item. (Titles are only words: they get none.) */
export function thumbnail(item: Item, classId: string, floor: string, wide = false): Stage {
  const s = new Stage(document.createElement('canvas'), wide ? 103 : 50, wide ? 52 : 40, 2);
  s.classId = classId;
  s.look = { [item.slot]: item.id };
  s.slot = item.slot;
  s.floor = floor;
  return s;
}
