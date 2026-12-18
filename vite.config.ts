import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  // /api 交給本機的遊戲伺服器（npm run dev:server）；沒開的話只有訪客模式能玩
  server: { host: true, port: 5180, strictPort: true, proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { chunkSizeWarningLimit: 2000 },
});
