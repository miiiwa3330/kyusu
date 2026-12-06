---
summary: 技術スタックと選定理由（2026-12-06。公開先 Cloudflare はオーナー決定、ほかは任された範囲で選んだ）
---

# 技術スタック

| 分野 | 選んだもの | 理由 |
|------|------------|------|
| 公開先 | Cloudflare Workers（静的なファイル＋API を 1 つの Worker で） | オーナー決定。Pages ではなく Workers の静的アセットにしたのは、API と同じ口で配れて、設定が 1 つで済むため |
| ランキングの保存 | Cloudflare D1 | 上位 50 件の並べ替えと、日付での絞り込みが SQL で素直に書ける。量は小さい |
| 書き込みの制限 | Workers の Rate Limiting（`ratelimits`） | 同じ IP からの連続の書き込みを止める |
| API | Hono | 軽く、Workers で標準的。テストで `app.request` が使える |
| ブラウザ | TypeScript ＋ Vite。画面のフレームワークなし | 画面は少なく、DOM を直接書いた方が軽い。遊んでいる間の反応を速くする |
| 3D | three.js | 割れる演出を本物らしくするため 3D にした（オーナーが参考に挙げたジオード割りも 3D）。物理エンジンは入れず、破片の跳ね方は自前の簡単な剛体の計算（重さを抑えるため） |
| 音 | Web Audio を直接 | 合成音で、素材のライセンスの心配がない。遅れが少ない |
| 開発サーバー | `@cloudflare/vite-plugin` | `npm run dev` 1 つで画面と Worker と手元の D1 が動く |
| テスト | Vitest | core（生成・点数・検算）と API |
| 画面の確かめ | playwright-core ＋ 手元の Chrome（GPU） | スマホ幅の画面を撮る。ブラウザ本体はダウンロードしない |

## 重さ

画面の JS は約 650KB（gzip 約 170KB、2026-12-07）。大半は three.js。1 画面のゲームなので分割せず 1 本で配る。CSS は gzip 約 4KB。

## 使い方の決まり

- `src/core/` は three.js・DOM・Web Audio を読み込まない（Worker でも動かすため）
- Worker の型は `wrangler types` で `worker-configuration.d.ts` に作る（コミットしない）
- 本番のビルドでは、開発用の入口（`window.__kyusu`・重さの記録）は `import.meta.env.DEV` で消える
