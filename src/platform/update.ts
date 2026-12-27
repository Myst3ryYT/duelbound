/**
 * PLATFORM LAYER: is there a newer version of the game on the site than the one that's open here?
 * (Both players need the same one, so someone with an old tab open would never find a match.)
 * vite.config.ts writes the newest version's name into version.txt.
 */
export async function isOutdated(): Promise<boolean> {
  if (import.meta.env.DEV) return false;
  try {
    const r = await fetch(`${import.meta.env.BASE_URL}version.txt?${Date.now()}`, { cache: 'no-store' });
    const newest = r.ok ? (await r.text()).trim() : '';
    return /^[a-z0-9]{4,12}$/.test(newest) && newest !== __BUILD__;
  } catch {
    return false; // offline: not the moment to nag
  }
}

/** Every few minutes, and whenever they come back to this window. */
export function watchForUpdates(found: () => void): void {
  const look = () => void isOutdated().then((yes) => yes && found());
  window.setInterval(look, 5 * 60_000);
  document.addEventListener('visibilitychange', () => !document.hidden && look());
  look();
}
