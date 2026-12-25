/** PLATFORM LAYER: how much shaking and flickering someone likes (Settings screen), remembered in the browser. */
import { loadSetting, saveSetting } from './storage.ts';

export const COMFORT = {
  shake: loadSetting('shake', 1), // screen shake, 0 to 1
  calm: loadSetting('calm', window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), // nothing in the menus moves by itself
};

export function setComfort(c: Partial<typeof COMFORT>): void {
  Object.assign(COMFORT, c);
  saveSetting('shake', COMFORT.shake);
  saveSetting('calm', COMFORT.calm);
  document.documentElement.classList.toggle('calm', COMFORT.calm);
}
