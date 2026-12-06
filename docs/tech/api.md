---
summary: API の形・ランキングの保存・不正対策（遊びの券と、サーバーでの再計算）
---

# API とランキング

コードは [`worker/app.ts`](../../worker/app.ts)、やりとりの形は [`src/core/api.ts`](../../src/core/api.ts)、テーブルは [`migrations/`](../../migrations/)。

## 流れ

1. 遊び始めるとき `POST /api/runs` → サーバーが**種（seed）**を決め、署名した**遊びの券**（token）と一緒に返す
2. ブラウザはその種で 60 秒遊ぶ。判定ごとに「割る／出荷」と時刻（始まってからの ms）を記録する
3. 終わったら `POST /api/scores` に券・名前・記録を送る
4. サーバーは券の署名を確かめ、**同じ種と記録から点数を計算し直して**保存する。ブラウザが計算した点数は送らせない・信じない

## エンドポイント

| | 入力 | 出力 |
|---|---|---|
| `POST /api/runs` | なし | `{ token, seed }` |
| `POST /api/scores` | `{ token, name, actions: [{ d: 0|1, t: ms }] }` | `{ accepted, score?, rankToday?, rankAll?, reason? }` |
| `GET /api/ranking?period=today|all` | | `{ period, day, entries: [{ rank, name, score, inspected, maxCombo, best }] }`（上位 50。10 秒キャッシュ） |

## 不正対策

| 確かめること | どうするか |
|--------------|------------|
| 種を選び直して良い急須だけを引く | 種はサーバーが決め、HMAC-SHA256 で署名した券に入れる（秘密の値 `RUN_SECRET`） |
| 点数の書き換え | 点数は送らせず、サーバーで記録から再計算する（`replayRun`。遊びと同じ関数） |
| 同じ券での二重の登録 | 券の番号（`run_id`）に UNIQUE をかける |
| 人間には無理な速さ | 判定の間隔が、急須が入ってくる時間の 0.8 倍より短ければ拒む |
| 60 秒を待たずに送る（早送り） | 券を出してからの実際の時間が、記録の最後の時刻より 3 秒以上短ければ拒む |
| 古い券 | 出してから 15 分を過ぎた券は載せない |
| 大量の書き込み | 同じ IP から 1 分に券 30 回・登録 10 回まで |
| 名前 | NFKC でそろえ、制御文字を除き、12 文字まで。空なら「名無しの検品係」。画面に出すときは HTML を逃がす |

- 0 円以下の回は載せない
- 残っている穴：記録そのものを自動で作るプログラム（見た目を読まずに答えを知る）は、種が分かれば作れる。種は遊ぶために渡す必要があるので防げない。上位が不自然になったら、名前の削除などで対応する（[`../product/requirements.md`](../product/requirements.md)「決まっていないこと」）

## テーブル

`scores`：`run_id`（UNIQUE）・`name`・`score`・`day`（日本時間 YYYY-MM-DD）・`inspected`・`max_combo`・`best`（いちばん高く出荷した品の呼び名）・`created_at`。索引は `(day, score DESC)` と `(score DESC)`。

テーブルを変えるときは `migrations/` に新しいファイルを足す（既存のものは書き換えない）。
