import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

// cloudflare()：開発サーバーの中で Worker（worker/index.ts）も動かし、/api/ をそこへ回す
export default defineConfig({
  plugins: [cloudflare()],
  // 画面の JS は three.js が大半で約 630KB（gzip 約 165KB）。1 画面のゲームなので分けずに 1 本で配る
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
});
