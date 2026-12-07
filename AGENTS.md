# AGENTS.md — kyusu 開発ガイド（AIコーディングエージェント共通のプロジェクト指示）

このリポジトリで作業する際の前提とルールを定義する。Claude Code・Codex・Cursor など、どのAIコーディングエージェントも本ファイルを共通の指示として読む（`CLAUDE.md`・`.claude/CLAUDE.md`・`CLAUDE.local.md` は置かない——置くと Claude Code は本ファイルを読まなくなる）。

**サービスの内容そのもの（コンセプト・遊び方・数値・技術選定の理由）は本ファイルに書かない。** それらの正本は `docs/` 配下に置く。本ファイルは「どう作業するか」だけを扱う。

> **現在の状態（2026-12-07）**：**本番に公開した**（https://kyusu.miiiwa.workers.dev/ 。Cloudflare Workers ＋ D1）。1 回 30 秒の検品ゲーム・ランキング・結果の共有が動く。本番には実際の人の記録が載るので、本番の D1 を消す・書き換える操作はオーナーに聞いてから。出し方は [`docs/tech/deploy.md`](docs/tech/deploy.md)
>
> **ここに機能の追加を書き足さない。** 段階が変わったとき（試作 → 本番公開など）だけ、この段落を書き直す。機能の追加は `README.md` と devlog へ

---

## プロジェクトの前提

- **急須を次々に鑑定し、不良品を叩き割るスマホ向けの Web ゲーム**。リポジトリ名・パッケージ名などの技術識別子は `kyusu`
- コンセプトの正本は [`docs/concept/README.md`](docs/concept/README.md)、要件の正本は [`docs/product/requirements.md`](docs/product/requirements.md)。**作業の前に読み、そこに書かれていないサービスの内容を推測で書かない。** 必要なら選択肢と推奨を示して聞く
- **要件の「決まっていないこと」を、推奨のまま決定として扱わない。** 推奨に沿って仮で作るときは、仮であることを伝える
- 体験の柱は **気軽さ・割ったときの気持ちよさ（音と見た目）・スピード感・運**（2026-12-06 オーナー指定）。迷ったらこの 4 つを損なわない方を選ぶ

## ミッション

1. **プロダクトの実装**
2. **docs の作成**

docs は実装の副産物ではなく、実装と同格の成果物として扱う。機能を実装したら、対応する docs の更新まで終えて「完了」とする。「あとでまとめて書く」はしない。

## 言語

**応答もドキュメントも日本語で書く。** 英語にするのはコード内の識別子とコミットメッセージだけ。画面の文言は日本語。

## docs は AI が管理する

**`docs/` は、基本的に AI エージェントが書く前提**で運用する。どの AI ツールでも同じ。

- **頼まれなくてもやる。** 作業が終わったら、下の「更新ルール」に従って docs を直す。人に「docs を直しておいてください」と頼まない
- **人が決めることは、勝手に決めない。** サービスの方向性・遊び方・名前・デザインの好み・音の好み・技術スタック・公開のしかたなど、オーナーが決めることは、選択肢と推奨を示して聞く。決まったら該当する docs に日付付きで書く
- **「できた」「動いた」と書く前に確かめる。** 記録を信じず、ビルド・テスト・実際の画面で確かめ、確かめた方法も書く

---

## 最初に読むもの

| 知りたいこと | ファイル |
|--------------|----------|
| docs 全体の地図 | [`docs/README.md`](docs/README.md) |
| コンセプト・体験の柱・参考にしたもの | [`docs/concept/README.md`](docs/concept/README.md) |
| 要件・決まったこと・決まっていないこと | [`docs/product/requirements.md`](docs/product/requirements.md) |
| 遊び方の仕様（流れ・操作・点数・確率） | [`docs/product/game.md`](docs/product/game.md) |
| 画面の仕様（タイトル・遊ぶ画面・結果・ランキング・共有） | [`docs/product/screens.md`](docs/product/screens.md) |
| デザインルール（色・文字・演出・音） | [`docs/design/README.md`](docs/design/README.md) |
| 技術スタック・選定理由 | [`docs/tech/stack.md`](docs/tech/stack.md) |
| API とランキングの不正対策 | [`docs/tech/api.md`](docs/tech/api.md) |
| 本番への出し方 | [`docs/tech/deploy.md`](docs/tech/deploy.md) |
| 素材とライセンス | [`docs/tech/credits.md`](docs/tech/credits.md) |
| 開発経緯・判断の変遷 | [`docs/devlog/README.md`](docs/devlog/README.md) |

---

## 作業の開始時（ブランチ）

- **`main` 上でコードを変更しない。** 着手前にブランチを切る（prefix は `feature/` `fix/` `refactor/` `docs/` `chore/`）
  - ブランチを切らずに `main` で作業する場合は、**その旨を必ず先に伝える**。黙って `main` を変更しない
- **ブランチを切る前に `main` が最新か確認する。** `git status` の「up to date」はローカルのリモート追跡 ref との比較なので、**fetch していないと古い情報で「最新」と誤判定する**。必ず fetch してから測る

```bash
git fetch origin
git rev-list --left-right --count main...origin/main   # 「0　0」なら同期済み
```

| 結果 | 対応 |
|------|------|
| `0　0`（同期済み） | そのままブランチを切る |
| **右**が 0 以外（`main` が遅れている） | **判断を仰ぐ**。①`git switch -c <branch> origin/main` ②`git checkout main && git pull` してから切る — のどちらにするか聞く |
| **左**が 0 以外（`main` にローカルコミットがある） | 勝手に pull・マージしない。先に状況を報告して指示を仰ぐ |

- コミットメッセージは変更内容が分かる英語の1行から始める
- **コミット・push・PR 作成・本番へのデプロイは、頼まれたときだけ行う**（ふだんのオーナーの指示は「コミットまで」。2026-12-07 に頼まれて初めて push と本番公開をした。次も、頼まれるまで push・デプロイ・Cloudflare 上のリソース作成〔D1 など〕はしない）

## docs のルール

- **docs には知識、状態は別に。** 終わったら価値がなくなるもの（誰が何を済ませたか・判断待ち・着手した作業）は docs に書かず、GitHub Issue を使う（Issue を使い始めるまでは、チャットで報告する）
- **devlog は `docs/devlog/entries/YYYY-MM-DD-<slug>.md` に1テーマ1ファイル。** 経緯を残す価値があるとき（調査の結果・試してやめた案とその理由・つまずきの原因・計測値）だけ。小さな作業は不要。**何をしたかではなく、なぜそうしたか**を書く
- devlog は**その時点の記録**なので、あとから本文を書き換えない（リンク切れの修正は別）
- **新しいファイルには frontmatter の `summary` を付け、その直後に `# タイトル`。** ディレクトリを作ったら先に README（目次）を置く
- **却下した案を再提案しない。** 却下理由は docs に残し、同じ案が出たら先にそれを読む

### 更新ルール（変更内容 → 更新先）

実装・設計作業が完了するたびに、**指示がなくても**以下を更新する。

| 変更内容 | 更新先 |
|----------|--------|
| コンセプト・体験の決定 | `docs/concept/README.md` |
| 要件の追加・変更、論点の決定 | `docs/product/requirements.md` |
| 遊び方・点数・確率・時間の変更 | `docs/product/game.md`（数の正本はコードの `src/core/rules.ts`。docs には意味と理由を書き、数は表で写す） |
| 画面の追加・変更 | `docs/product/screens.md` |
| デザインルール（色・文字・演出・音の雰囲気）の追加・変更 | `docs/design/README.md` |
| 技術スタック・ライブラリの追加 | `docs/tech/stack.md` |
| API・保存の形・不正対策の変更 | `docs/tech/api.md`（テーブルを変えたら `migrations/` に新しいファイルを足す。既存のマイグレーションは書き換えない） |
| 本番の設定・出し方の変更 | `docs/tech/deploy.md` |
| 外部の音・画像・フォント・データ・ライブラリの追加 | `docs/tech/credits.md` |
| ディレクトリ構成の変更 | 本ファイルの「ディレクトリ構成」 |
| 設計・調査・方針変更、詰まった点、判断を変えた点 | `docs/devlog/entries/YYYY-MM-DD-<slug>.md` |
| 決定事項（何を・なぜ決めたか） | 該当する docs の「決まっていないこと」から「決まったこと」へ日付付きで移す。経緯が重要なら devlog にも残す |
| 起動手順・ユーザーから見える特長 | `README.md` |

---

## 参照範囲

**このリポジトリ以外は参照しない。** `~/Desktop/dev/` 配下の他プロジェクトは kyusu とは無関係なサービスなので、設計や docs の根拠に使わない（本ファイルの構成を作る際に `patapata`・`star_vessel` の AGENTS.md を参考にしただけで、内容の依存はない）。

例外は、**オーナーが「〜を参考に」と名指しで指示したとき**だけ。そのときも、指示された部分だけを見て、**コード・画像・文言は写さない**。何を参考にしたかを [`docs/concept/README.md`](docs/concept/README.md)「参考にしたもの」に書く（2026-12-06：オーナーが geode-wari.pages.dev〔ゲーム性・見た目・割る演出〕と、急須の検品の画面収録を名指しした）。

- 参考の画面収録（`*.mov`）はリポジトリに入れない（`.gitignore` 済み。数百 MB あり、出どころが第三者の動画のため）

---

## 実装の方針

分野をまたいだ原則だけを置く。変える場合は理由を devlog に残す。

- **点数・確率・時間の数は `src/core/rules.ts` の 1 か所に持つ。** ブラウザと Worker（ランキングの検算）が同じ関数・同じ数を使う。片方だけ直る状態を作らない
- **純粋なロジック（急須の生成・点数・検算）は描画や UI から切り離して `src/core/` に置き、テストする**（`src/core/` から three.js・DOM・Web Audio を読み込まない）
- **運は「種（seed）」から決める。** 急須の中身は `seed` と順番だけで決まり、同じ種なら誰がやっても同じ急須が出る。`Math.random()` を遊びの結果に使わない（演出の揺らぎだけは可）
- **ランキングに載せる点数は、サーバーで遊びを再計算してから保存する。** ブラウザが送ってきた点数そのものは信じない（[`docs/tech/api.md`](docs/tech/api.md)）
- **スマホの縦画面が前提**（390×844 前後）。PC は、縦長の枠を中央に出すだけでよい
- **重さを落とさない。** 不要なライブラリを足さない。追加するときは `docs/tech/stack.md` に理由を書く。スマホで 60fps を保つため、描く物の数（破片を山にまとめる等）に気を配る
- **外部の音・画像・フォント・データは、ライセンスを確かめてから使う。** 出どころの分からない素材はリポジトリに置かない。使った素材と条件は [`docs/tech/credits.md`](docs/tech/credits.md) に一覧で残す。効果音は Web Audio で合成する。録音素材は割れる音だけ（CC0 など、ライセンスを確かめたもの。2026-12-07 オーナー決定）
- **API キーやトークンはリポジトリにコミットしない**（`.dev.vars`・`.env*` は `.gitignore` に入れる）。課金・個人情報を扱う実装は、事前に方針を示して確認を取る

---

## 技術スタック

選定理由の正本は [`docs/tech/stack.md`](docs/tech/stack.md)。ここには決まったものだけを書く。

- **公開先（2026-12-06 オーナー決定）**：Cloudflare。Workers（静的なファイルの配信と API）＋ D1（ランキング）
- **ブラウザ側（2026-12-06。技術選定はオーナーから一任）**：TypeScript ＋ Vite ＋ Vitest。画面のフレームワークは使わず、DOM を直接書く。3D は three.js。音は Web Audio を直接使う
- **API（2026-12-06。一任）**：Hono（Worker の中）。言語は TypeScript

## コマンド

Node 22 以上。`npm install` してから使う。

| 用途 | コマンド |
|------|----------|
| 開発サーバー（http://localhost:5173。`/api/*` も同じ口で Worker が受ける） | `npm run dev`（初回は先に `npm run db:migrate` と、`.dev.vars.example` を `.dev.vars` に写す）。同じ Wi-Fi のスマホ用の URL（`Network:`）もログに出る。共有の Wi-Fi では Mac だけで開く `npm run dev:local` |
| テスト | `npm test` |
| 型の確認 | `npm run check` |
| 本番ビルド | `npm run build` |
| スマホ幅の画面を撮って確かめる | `npm run shots`（開発サーバーを立ち上げてから。手元の Chrome を使う。画像は `tools/shots/out/`〔コミットしない〕。産地・手がかりの一覧は `node tools/shots/gallery.mjs`、50 の型と名工の作を並べた 1 枚は `node tools/shots/kinds.mjs`、注ぐ様子の一覧は `node tools/shots/pour.mjs`、2 本指で蓋の穴を押さえる確かめは `node tools/shots/hole.mjs`、割れ方は `node tools/shots/shatter.mjs`、当たりの演出は `node tools/shots/reveal.mjs`） |
| 評価項目・急須の種類・演出を一覧から選んで見る（開発用の図鑑） | 開発サーバーを立ち上げて http://localhost:5173/?catalog を開く（`src/dev/catalog.ts`。本番のビルドには入らない） |
| 重さを測る（古いスマホのつもりで CPU を 4 倍遅くして 25 秒遊ぶ） | `node tools/shots/perf.mjs`（開発サーバーを立ち上げてから。結果は `docs/tech/stack.md`「重さ」へ） |
| OGP 画像とホーム画面のアイコンを作り直す | `npm run og`（開発サーバーを立ち上げてから。`public/og.png`・`public/apple-touch-icon.png` を上書きする） |
| 本番へ出す | `npm run deploy`（**頼まれたときだけ**。手順は [`docs/tech/deploy.md`](docs/tech/deploy.md)） |

- **「動いた」と書く前に、画面で確かめる。** テストが通っても、割れ方の気持ちよさ・急須の見え方・文字の重なりは画面でしか分からない。スマホの幅（390px 前後）で見る
- **音は、AI には聞いて確かめられない。** 鳴るタイミングや回数はログで確かめ、聞こえ方はオーナーに確認を頼む。「音が良くなった」と自分で判断して書かない
- ポート 5173 が別のプロジェクトのサーバーに使われていると、Vite は黙って別のポートで立ち上がる。画面を確かめる前に、起動のログでポートを見る

## ディレクトリ構成

```
index.html          画面の入口（スマホ前提の viewport・OGP）
src/
  core/             純粋なロジック（ブラウザと Worker で共有）：乱数（rng）・数の正本（rules）・急須の生成（kyusu）・
                    ふつうの急須の型 50 種（kinds）・点数と検算（run）。テストは隣に *.test.ts
  game/             1 回の遊びの進行（時間・入力・コンボ・ラッシュ）。描画と音には「出来事」を渡すだけ
  render/           three.js：舞台と奥の壁・描画の細かさの自動調整（stage）・型ごとの形の決まり（forms）・
                    名工の作 50 点の形（master-forms）と絵付け（master-paint）・
                    急須の形の組み立て（kyusu-mesh）・急須の模様（texture）・
                    網目と破片の切り分け（geometry）・割れ方と破片の山（shatter）・
                    検品台の動き〔持つ・注ぐ・壁へ投げる・壁の跡・大当たりの見せ台〕（bench）・注いだ水（water）・
                    重さの記録と手の空いた時間の仕事（perf）
  audio/            効果音（sfx）：割れる音は public/sfx の録音、ほかは合成
  ui/               DOM の画面：タイトル・遊ぶ画面の表示・鑑定札・当たりの演出（reveal）・指の案内（coach）・結果・ランキング・共有画像
  lib/              API の呼び出し・端末への保存
  dev/              開発用の図鑑（?catalog のときだけ読み込む。本番のビルドには入らない）
  main.ts           組み立て
  styles.css        色・文字・部品の値（デザインの値の正本）
worker/             Cloudflare Worker（Hono）：API とランキングの保存（store）
migrations/         D1 のテーブル
public/             そのまま配るファイル（OGP 画像・アイコン・割れる音の録音 sfx/〔出どころは docs/tech/credits.md〕）
tools/              確かめ用の道具（スマホ幅の画面撮影など）。プロダクトのコードから読み込まない
docs/               仕様・判断・経緯の正本（地図は docs/README.md）
```

---

## このファイルの育て方

- 技術スタックや公開のしかたを決めたら「技術スタック」「コマンド」を更新する。冒頭の「現在の状態」は段階が変わったときだけ直す
- **本ファイルは、どの AI ツールでも毎回まるごと読まれる。** 長くするほど重くなり、大事なルールが埋もれる。作業のルールでないものは `docs/` に置き、ここからはリンクで指す
- 繰り返し起きた手戻りや、人から受けた指摘は、再発防止のルールとして該当節に日付付きで追記する
