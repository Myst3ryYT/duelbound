/** The only things the game can ask of the client: full screen, and quitting. (Used in src/platform/comfort.ts) */
const { contextBridge, ipcRenderer } = require('electron');

let full = ipcRenderer.sendSync('is-full');
const listeners = [];
ipcRenderer.on('full', (_, now) => {
  full = now;
  for (const f of listeners) f();
});
contextBridge.exposeInMainWorld('duelboundClient', {
  isFull: () => full,
  setFull: (on) => ipcRenderer.send('set-full', !!on),
  onFull: (changed) => void listeners.push(changed),
  quit: () => ipcRenderer.send('quit'),
});
