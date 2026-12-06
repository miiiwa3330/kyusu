# 急須鑑定（kyusu）

次々に来る急須を叩いて鑑定し、不良品は叩き割る。スマホ向けの 60 秒の検品ゲーム。

- **割るか、出すか**：「割る」と「出荷」の 2 択。不良品を出荷するとクレーム、良品を割るともったいない
- **叩いて聞く**：急須をタップすると叩ける。澄んだ音なら良品、鈍い音ならひびが入っているかもしれない
- **割る気持ちよさ**：3D の急須が本当に割れ、破片が台から飛び散って床に山になる。音はすべて合成音
- **運**：まれに名品・国宝級がまぎれる。途中で「割り放題」（全部 B品）が来る
- **競う**：今日・歴代の全国ランキングと、結果の画像を X に共有

遊び方の仕様は [`docs/product/game.md`](docs/product/game.md)、docs の地図は [`docs/README.md`](docs/README.md)。**まだ本番には出していない**（出し方は [`docs/tech/deploy.md`](docs/tech/deploy.md)）。

## 手元で動かす

Node 22 以上。

```bash
npm install
cp .dev.vars.example .dev.vars   # 遊びの券に署名する秘密の値（手元用）
npm run db:migrate               # 手元の D1 にテーブルを作る
npm run dev                      # http://localhost:5173（API も同じ口）
```

| 用途 | コマンド |
|------|----------|
| テスト | `npm test` |
| 型の確認 | `npm run check` |
| 本番ビルド | `npm run build` |
| スマホ幅の画面を撮る（開発サーバーを立ち上げてから） | `npm run shots`（`-- --full` で結果・共有・ランキングまで） |

## 技術

Cloudflare Workers（静的なファイルと API）＋ D1、TypeScript ＋ Vite、three.js、Web Audio、Hono。選んだ理由は [`docs/tech/stack.md`](docs/tech/stack.md)。
