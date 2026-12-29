/**
 * The Duelbound client: the real website in a full screen window of its own, always drawn by Chromium (the fastest at it).
 * It loads the live site, so it's never out of date: a new client is only needed when this folder changes.
 *   F11 or Alt+Enter: window / full screen. Alt+F4, or Quit in the menu: close.
 * Try it: npm start. Build the installer: npm run build (client/dist/Duelbound-Setup.exe).
 */
const { app, BrowserWindow, ipcMain, Menu, shell } = require('electron');
const path = require('node:path');

// For trying it with the dev server: DUELBOUND_URL=http://localhost:5173/ npm start
const HOME = (!app.isPackaged && process.env.DUELBOUND_URL) || 'https://duelbound.isaiahleake6.workers.dev/';
const ORIGIN = new URL(HOME).origin;
const isOurs = (url) => URL.canParse(url) && new URL(url).origin === ORIGIN;

app.commandLine.appendSwitch('force_high_performance_gpu'); // laptops with two graphics cards: the fast one
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // sound from the start
Menu.setApplicationMenu(null);

let win = null;

function open() {
  win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 500,
    fullscreen: true,
    show: false,
    title: 'Duelbound',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#0b0b0e',
    // The page is an ordinary web page: it can't reach the computer. It does keep running when you look away (matches go on).
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  const page = win.webContents;
  win.once('ready-to-show', () => win.show());

  for (const change of ['enter-full-screen', 'leave-full-screen']) win.on(change, () => page.send('full', win.isFullScreen()));

  // Links to other places open in the normal browser. This window only ever shows the game.
  page.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://') || isOurs(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  page.on('will-navigate', (e) => {
    if (isOurs(e.url) || e.url === HOME) return;
    e.preventDefault();
    if (e.url.startsWith('https://')) shell.openExternal(e.url);
  });
  // The game asks for nothing but full screen, the mouse and the clipboard (copying a friend link).
  const fine = ['fullscreen', 'pointerLock', 'keyboardLock', 'clipboard-sanitized-write'];
  page.session.setPermissionRequestHandler((_, what, answer) => answer(fine.includes(what)));

  page.on('before-input-event', (e, key) => {
    if (key.type !== 'keyDown' || key.isAutoRepeat) return;
    if (key.key !== 'F11' && !(key.alt && key.key === 'Enter')) return;
    e.preventDefault();
    win.setFullScreen(!win.isFullScreen());
  });

  // No internet: say so, and try again now and then.
  page.on('did-fail-load', (_, code, __, url, main) => {
    if (!main || code === -3 || !isOurs(url)) return; // (-3 = we went somewhere else meanwhile)
    win.loadFile('offline.html');
    setTimeout(() => win && !win.isDestroyed() && win.loadURL(HOME), 5000);
  });
  win.on('closed', () => (win = null));
  win.loadURL(HOME);
}

// What the game may ask for (preload.js).
const asked = (e) => win && e.sender === win.webContents && isOurs(e.senderFrame?.url ?? '');
ipcMain.on('is-full', (e) => (e.returnValue = !!win?.isFullScreen()));
ipcMain.on('set-full', (e, on) => asked(e) && win.setFullScreen(on === true));
ipcMain.on('quit', (e) => asked(e) && app.quit());

// One at a time: starting it again brings the first one forward.
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.whenReady().then(open);
  app.on('window-all-closed', () => app.quit());
}
