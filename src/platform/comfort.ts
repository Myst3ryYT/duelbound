/** PLATFORM LAYER: how someone likes to play (Settings screen), remembered in the browser. */
import { loadSetting, saveSetting } from './storage.ts';

/** auto = full, until fights turn out to run slowly (ui/meter.ts). fast = no glow and no shaders: what Firefox and Zen are slowest at. */
export type Graphics = 'auto' | 'full' | 'fast';

export const COMFORT = {
  shake: loadSetting('shake', 1), // screen shake, 0 to 1
  calm: loadSetting('calm', window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false), // nothing in the menus moves by itself
  crosshair: loadSetting('crosshair', 3), // screen pixels per crosshair pixel (whole numbers, so it stays sharp)
  graphics: loadSetting<Graphics>('graphics', loadSetting('effects', true) ? 'auto' : 'fast'),
  slow: loadSetting('slow', false), // graphics on auto: fights ran slowly on this computer
  effects: true, // follows from those two: glow, ripples and everything else the shaders do (render/post.ts)
  fill: loadSetting('fill', false), // stretch fights to the whole window, a little softer (render/view.ts)
  meter: loadSetting('meter', false), // show FPS, and the ping when online
};

const glows = () => COMFORT.graphics === 'full' || (COMFORT.graphics === 'auto' && !COMFORT.slow);
COMFORT.effects = glows();

export function setComfort(c: Partial<typeof COMFORT>): void {
  Object.assign(COMFORT, c);
  COMFORT.effects = glows();
  for (const [k, v] of Object.entries(COMFORT)) saveSetting(k, v);
  document.documentElement.classList.toggle('calm', COMFORT.calm);
}

/** The desktop client, if that's where we are (client/preload.js). Its window does full screen itself, so Esc is always ours. */
export const CLIENT = (window as { duelboundClient?: { isFull(): boolean; setFull(on: boolean): void; onFull(changed: () => void): void; quit(): void } }).duelboundClient;

// Full screen. Older Safaris only know it under its "webkit" name.
type Old = { webkitFullscreenElement?: Element; webkitRequestFullscreen?: () => void; webkitExitFullscreen?: () => void };
const page = document.documentElement as HTMLElement & Old;
const doc = document as Document & Old;
export const canFullscreen = (): boolean => !!(page.requestFullscreen ?? page.webkitRequestFullscreen);
export const isFullscreen = (): boolean => CLIENT?.isFull() ?? !!(document.fullscreenElement ?? doc.webkitFullscreenElement);
/** Full screen in any way where Esc is the browser's (so not in the client), also with F11 (the browser doesn't tell isFullscreen about that one). */
const wide = window.matchMedia?.('(display-mode: fullscreen)');
export const fillsScreen = (): boolean => !CLIENT && (isFullscreen() || !!wide?.matches);
export async function setFullscreen(on: boolean): Promise<void> {
  if (on === isFullscreen()) return;
  if (CLIENT) return CLIENT.setFull(on);
  try {
    if (on) {
      // Esc opens the pause menu instead of leaving full screen (holding it still leaves). Firefox takes that as an option...
      const how = { navigationUI: 'hide', keyboardLock: 'browser' } as FullscreenOptions;
      await (page.requestFullscreen ? page.requestFullscreen(how) : page.webkitRequestFullscreen?.());
      // ...Chrome and Edge want to be asked separately.
      await (navigator as Navigator & { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(['Escape']);
    } else await (document.exitFullscreen ? document.exitFullscreen() : doc.webkitExitFullscreen?.());
  } catch {
    // (the browser said no: nothing lost)
  }
}
export function onFullscreen(changed: () => void): void {
  CLIENT?.onFull(changed);
  for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, changed);
}

/** Someone left full screen with Esc: browsers often keep that key for themselves then, and the game never hears it. */
export function onEscapedFullscreen(left: () => void): void {
  let f11 = -1e9;
  let ours = fillsScreen();
  window.addEventListener('keydown', (e) => e.code === 'F11' && (f11 = performance.now()), true);
  const look = () => {
    const was = ours;
    ours = fillsScreen();
    if (was && !ours && performance.now() - f11 > 1000) left();
  };
  onFullscreen(look);
  wide?.addEventListener('change', look);
}

/** Settings: never connect directly, so other players' computers don't learn our internet address. On unless someone switches it off. */
export const hidesAddress = (): boolean => loadSetting('hideAddress', true);
export const setHidesAddress = (on: boolean): void => saveSetting('hideAddress', on);
