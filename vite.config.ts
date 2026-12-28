import { defineConfig } from 'vite';
import { existsSync, readdirSync } from 'node:fs';
import { devSaveTuningPlugin } from './tools/devSavePlugin.ts';

export default defineConfig(({ command }) => {
  const version = command === 'build' ? Date.now().toString(36) : 'dev'; // the game's version (online, both players need the same)
  return {
  // Relative paths so the built game works from any folder or host (Cloudflare Pages, Electron...).
  base: './',
  define: { __BUILD__: JSON.stringify(version), __SOUND_FILES__: JSON.stringify(existsSync('public/sfx') ? readdirSync('public/sfx') : []) },
  plugins: [
    devSaveTuningPlugin(),
    { name: 'version-file', generateBundle() { this.emitFile({ type: 'asset', fileName: 'version.txt', source: version }); } }, // open games compare themselves with this (src/platform/update.ts)
  ],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } }, // accounts and matchmaking: needs `npm run server` in a second window
  },
  };
});
