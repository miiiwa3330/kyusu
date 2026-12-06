---
summary: 外部の素材・ライブラリとライセンスの一覧
---

# 素材とライセンス

## フォント

| 名前 | 出どころ | ライセンス | 使うところ |
|------|----------|------------|------------|
| Zen Antique | Google Fonts | SIL Open Font License 1.1 | 題字・ボタン・判子 |
| Zen Kaku Gothic New | Google Fonts | SIL Open Font License 1.1 | 数字・本文 |

Google Fonts から読み込む（リポジトリには置かない）。

## ライブラリ

| 名前 | ライセンス | 使うところ |
|------|------------|------------|
| three.js（`RoomEnvironment` を含む） | MIT | 3D |
| Hono | MIT | API |
| Vite・Vitest・TypeScript・wrangler・@cloudflare/vite-plugin・playwright-core | MIT / Apache-2.0 | 開発の道具（配る画面には入らない） |

## 画像・音

- 急須の模様・床・台の木目・アイコン・OGP 画像は、すべてこのリポジトリのコードで作ったもの（`src/render/texture.ts`・`src/render/stage.ts`・`public/icon.svg`・`tools/og.mjs`）
- 効果音はすべて Web Audio で合成（`src/audio/sfx.ts`）。録音素材は使っていない
- 参考にした動画・ジオード割りの画像や文言は使っていない（[`../concept/README.md`](../concept/README.md)「参考にしたもの」）
