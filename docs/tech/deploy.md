---
summary: 本番（Cloudflare）への出し方。2026-12-06 時点では未公開（オーナーの指示は「コミットまで」）
---

# 本番への出し方

**まだ出していない。** 出すのはオーナーが頼んだときだけ。以下はそのときの手順。

## はじめて出すとき

```bash
# 1) 本番の D1 を作る（出てきた database_id を控える）
npx wrangler d1 create kyusu

# 2) wrangler.jsonc の env.production の database_id（REPLACE_WITH_PRODUCTION_D1_ID）を、控えた値に書き換える

# 3) テーブルを作る
npm run db:migrate:prod

# 4) 遊びの券に署名する秘密の値を入れる（長いランダムな文字列）
openssl rand -hex 32 | npx wrangler secret put RUN_SECRET --env production

# 5) ビルドして出す
npm run deploy
```

- 公開の URL は `kyusu.<アカウントのサブドメイン>.workers.dev`。独自ドメインにするなら `env.production` に `routes`（`custom_domain: true`）を足し、`workers_dev` を `false` にする（[`../product/requirements.md`](../product/requirements.md)「決まっていないこと」）
- push だけでは本番は変わらない

## 2 回目から

```bash
npm run deploy               # 画面と API
npm run db:migrate:prod      # migrations/ を足したときだけ（deploy より先に）
```

## 確かめること

- `https://<URL>/api/ranking?period=today` が `{"period":"today",...}` を返す
- スマホで 1 回遊び、ランキングに載る
- X に投稿したときに OGP 画像（`public/og.png`）が出る。OGP の `og:image` は相対パス（`/og.png`）なので、独自ドメインにしたら絶対 URL に直す方が確実
