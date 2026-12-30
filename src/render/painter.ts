/** What everything that draws a part of the fight has in common. Renderer.ts is the Scene; fighters.ts, things.ts and crosshair.ts draw on it. */
import { ART_PIXEL } from '../config/assets.ts';
import type { Look } from '../config/cosmetics.ts';
import type { Juice } from './juice.ts';
import { inked, washed, type Sprite } from './sprites.ts';

export type Ctx = CanvasRenderingContext2D;
export type Pos = { x: number; y: number };
export const P = ART_PIXEL;
export const ENEMY = '#ff2a1a';
export const INK = '#0b0b0e'; // outline of everything that's ours
const ENEMY_WASH = 'rgba(255,40,40,0.28)';

/** The fight as it's being drawn, this frame. */
export interface Scene {
  readonly ctx: Ctx;
  readonly clock: number; // seconds, for animations
  readonly dt: number;
  readonly juice: Juice;
  /** What everyone is wearing, by fighter id (config/cosmetics.ts). */
  readonly looks: Record<number, Look>;
  readonly localId: number; // the local player's fighter id
  /** Does this belong to the other side? */
  isEnemy(ownerId: number): boolean;
  /** The HP this fighter had a moment ago (the white part of a health bar). */
  hpWas(id: number): number;
  /** The top edge of what the camera sees. */
  readonly top: number;
}

export abstract class Painter {
  constructor(protected readonly scene: Scene) {}
  protected get ctx() { return this.scene.ctx; }
  protected get clock() { return this.scene.clock; }
  protected get juice() { return this.scene.juice; }
  protected isEnemy(ownerId: number): boolean {
    return this.scene.isEnemy(ownerId);
  }

  /**
   * Draw a sprite centred on (x, y), rotated by `angle` radians, with an outline in its team's colour.
   * `width` overrides the drawn width (only for code-drawn placeholders). `ours` = outline colour when it's not the enemy's.
   */
  protected drawSprite(s: Sprite, x: number, y: number, angle: number, alpha = 1, enemy = false, white = false, width = s.size, ours = ''): void {
    const { ctx } = this;
    const w = width;
    const h = w * s.aspect;
    const px = w / ((s.image as HTMLImageElement).naturalWidth || s.image.width); // size of one of its pixels
    const wash = white ? '#ffffff' : enemy && w < 60 ? ENEMY_WASH : '';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (enemy || ours) ctx.drawImage(inked(s.image, enemy ? ENEMY : ours, wash), -w / 2 - px, -h / 2 - px, w + px * 2, h + px * 2);
    else ctx.drawImage(wash ? washed(s.image, wash) : s.image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}
