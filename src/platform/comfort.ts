/** PLATFORM LAYER: how someone likes to play (Settings screen), remembered in the browser. */
import { loadSetting, saveSetting } from './storage.ts';

export const COMFORT = {
  shake: loadSetting('shake', 1), // screen shake, 0 to 1
  calm: loadSetting('calm', window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), // nothing in the menus moves by itself
  crosshair: loadSetting('crosshair', 3), // screen pixels per crosshair pixel (whole numbers, so it stays sharp)
  effects: loadSetting('effects', true), // shader effects: glow and ripples (render/post.ts)
  meter: loadSetting('meter', false), // show FPS, and the ping when online
};

export function setComfort(c: Partial<typeof COMFORT>): void {
  Object.assign(COMFORT, c);
  for (const [k, v] of Object.entries(COMFORT)) saveSetting(k, v);
  document.documentElement.classList.toggle('calm', COMFORT.calm);
}

export const isFullscreen = (): boolean => !!document.fullscreenElement;
export async function setFullscreen(on: boolean): Promise<void> {
  if (on && !isFullscreen()) await document.documentElement.requestFullscreen?.().catch(() => {});
  if (!on && isFullscreen()) await document.exitFullscreen().catch(() => {});
}

/** Settings: never connect directly, so other players' computers don't learn our internet address. On unless someone switches it off. */
export const hidesAddress = (): boolean => loadSetting('hideAddress', true);
export const setHidesAddress = (on: boolean): void => saveSetting('hideAddress', on);
