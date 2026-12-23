import { defineConfig } from 'vite';
import { devSaveTuningPlugin } from './tools/devSavePlugin.ts';

export default defineConfig(({ command }) => ({
  // Relative paths so the built game works from any folder or host (Cloudflare Pages, Electron...).
  base: './',
  define: { __BUILD__: JSON.stringify(command === 'build' ? Date.now().toString(36) : 'dev') }, // the game's version (online, both players need the same)
  plugins: [devSaveTuningPlugin()],
  server: {
    port: 5173,
    proxy: { '/api': { target: 'http://localhost:8787', ws: true } }, // accounts and matchmaking: needs `npm run server` in a second window
  },
}));
