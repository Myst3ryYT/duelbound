/** Pets: they follow their fighter around. */
import type { Ctx } from '../particles.ts';
import { pixelDisc, snap } from '../pixels.ts';
import { petFlies, petPic } from '../shapes.ts';
import { P } from './shared.ts';

/** A pet at this spot. Walkers hop along, flyers bob up and down. */
export function drawPet(g: Ctx, name: string, x: number, y: number, t: number, right: boolean, moving: boolean): void {
  const pic = petPic(name, Math.floor(t * 6));
  if (!pic) return;
  const flies = petFlies(name);
  const lift = flies ? Math.sin(t * 3) * 5 : moving ? Math.abs(Math.sin(t * 14)) * 6 : 0;
  const [w, h] = [pic.width * P, pic.height * P];
  g.save();
  g.translate(x, y);
  pixelDisc(g, 0, flies ? 42 : h / 2, w * 0.4, 5, 'rgba(11,11,14,0.25)');
  if (!right) g.scale(-1, 1);
  g.drawImage(pic, snap(-w / 2), snap(-h / 2 - lift), w, h);
  g.restore();
}
