import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

// cloudflare()：開発サーバーの中で Worker（worker/index.ts）も動かし、/api/ をそこへ回す
export default defineConfig({
  plugins: [cloudflare()],
  // 同じ Wi-Fi のスマホから開けるように、手元のネットワークにも公開する（2026-12-07 オーナー指定）。
  // 起動すると Vite が「Network: http://192.168.x.x:5173/」を出すので、それをスマホで開く
  server: { host: true },
  // 画面の JS は three.js が大半で約 670KB（gzip 約 180KB）。1 画面のゲームなので分けずに 1 本で配る
  build: { target: 'es2022', chunkSizeWarningLimit: 800 },
});
