---
summary: 本番（Cloudflare）への出し方。2026-12-07 に公開（https://kyusu.miiiwa.workers.dev/）
---

# 本番への出し方

**2026-12-07 に公開した**（オーナーの依頼）。出すのはオーナーが頼んだときだけ。

| | 本番 |
|---|---|
| URL | https://kyusu.miiiwa.workers.dev/ （workers.dev のまま。2026-12-07 オーナー決定） |
| Cloudflare のアカウント | miiiwa |
| Worker | `kyusu` |
| D1 | `kyusu`（APAC。id は `wrangler.jsonc` の `env.production`） |
| 秘密の値 | `RUN_SECRET`（`wrangler secret` で入れた。値はどこにも控えていない。変えると、遊んでいる途中の券が無効になるだけ） |

ログインは `npx wrangler login`。AI の作業の囲い（サンドボックス）の中からは Cloudflare に届かないことがある。

## はじめて出すとき（2026-12-07 にこの手順で出した）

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

- 独自ドメインにするなら `env.production` に `routes`（`custom_domain: true`）を足し、`workers_dev` を `false` にし、`index.html` の `og:url`・`og:image` の URL も書き換える
- push だけでは本番は変わらない

## 2 回目から

```bash
npm run deploy               # 画面と API
npm run db:migrate:prod      # migrations/ を足したときだけ（deploy より先に）
```

## 確かめること

- `https://<URL>/api/ranking?period=today` が `{"period":"today",...}` を返す
- スマホで 1 回遊び、ランキングに載る
- X に投稿したときに OGP 画像（`public/og.png`）が出る。`og:image` は本番の絶対 URL で書いてある（X は相対パスだと画像を出さないことがある）

2026-12-07 の公開で確かめたこと：トップ・`/api/ranking?period=today`（空のランキングを返す）・`POST /api/runs`（券が出る＝秘密の値が入っている）・割れる音と OGP 画像の配信。スマホ幅のブラウザで遊び始め、投げて割れ、札が出るところまで（エラーなし）。開発用の入口（`window.__kyusu`・`?seed=`）が本番で効かないことも見た。ランキングに載せる確かめは、本番の表を汚さないよう、オーナーが実機で遊んで行う
