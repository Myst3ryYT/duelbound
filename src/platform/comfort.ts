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

// Full screen. Older Safaris only know it under its "webkit" name.
type Old = { webkitFullscreenElement?: Element; webkitRequestFullscreen?: () => void; webkitExitFullscreen?: () => void };
const page = document.documentElement as HTMLElement & Old;
const doc = document as Document & Old;
export const canFullscreen = (): boolean => !!(page.requestFullscreen ?? page.webkitRequestFullscreen);
export const isFullscreen = (): boolean => !!(document.fullscreenElement ?? doc.webkitFullscreenElement);
export async function setFullscreen(on: boolean): Promise<void> {
  if (on === isFullscreen()) return;
  try {
    if (on) {
      await (page.requestFullscreen ? page.requestFullscreen({ navigationUI: 'hide' }) : page.webkitRequestFullscreen?.());
      // Esc opens the pause menu instead of leaving full screen (holding it still leaves). Chrome and Edge only.
      await (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape']);
    } else await (document.exitFullscreen ? document.exitFullscreen() : doc.webkitExitFullscreen?.());
  } catch {
    // (the browser said no: nothing lost)
  }
}
export function onFullscreen(changed: () => void): void {
  for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, changed);
}

/** Settings: never connect directly, so other players' computers don't learn our internet address. On unless someone switches it off. */
export const hidesAddress = (): boolean => loadSetting('hideAddress', true);
export const setHidesAddress = (on: boolean): void => saveSetting('hideAddress', on);
