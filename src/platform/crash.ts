/**
 * PLATFORM LAYER: when the game breaks. A few errors are only sent to us; if they keep coming, the game
 * is stuck, and a screen offers to reload. What's sent: the error and the version, nothing about the player.
 * (Plain DOM and no other parts of the game: this has to work when everything else doesn't.)
 */
const sent = new Set<string>();
let lately: number[] = [];

export function watchForCrashes(): void {
  window.addEventListener('error', (e) => e.error && crashed(e.error));
  window.addEventListener('unhandledrejection', (e) => e.reason instanceof Error && crashed(e.reason));
}

function crashed(err: Error): void {
  const stack = String(err.stack ?? '');
  if (/(chrome|moz|safari-web)-extension:/.test(stack)) return; // a browser extension, not us
  const now = performance.now();
  lately = [...lately.filter((t) => now - t < 3000), now];
  if (lately.length > 25) showScreen();
  const where = stack.split('\n').filter((l) => /:\d+:\d+/.test(l)).slice(0, 4).map((l) => l.trim().replaceAll(window.location.origin, ''));
  const text = [`${err.name}: ${err.message}`.slice(0, 300), ...where, `version ${__BUILD__}`].join('\n');
  if (import.meta.env.DEV || sent.has(text) || sent.size >= 3) return;
  sent.add(text);
  void fetch('/api/report', { method: 'POST', body: JSON.stringify({ kind: 'crash', text }) }).catch(() => {});
}

function showScreen(): void {
  if (document.querySelector('.crashed')) return;
  const box = document.createElement('div');
  box.className = 'crashed';
  box.innerHTML = '<div><h1>That broke</h1><p>Sorry. We got a note about what went wrong. Reloading usually fixes it, and everything you earned is safe.</p><button>Reload</button></div>';
  box.querySelector('button')!.addEventListener('click', () => window.location.reload());
  document.body.append(box);
}
