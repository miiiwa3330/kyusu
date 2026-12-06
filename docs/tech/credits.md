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

## 画像

- 急須の模様・床・台の木目・アイコン・OGP 画像は、すべてこのリポジトリのコードで作ったもの（`src/render/texture.ts`・`src/render/stage.ts`・`public/icon.svg`・`tools/og.mjs`）
- 参考にした動画・ジオード割りの画像や文言は使っていない（[`../concept/README.md`](../concept/README.md)「参考にしたもの」）

## 音

割れる音だけ録音素材を使う（2026-12-07 オーナー決定：CC0 と、表記が要る CC BY なども可。商用可のもの）。ほかの効果音はすべて Web Audio で合成（`src/audio/sfx.ts`）。

使っているのは **CC0（表記不要・商用可）** の 5 本。Freesound のプレビュー（mp3）から割れる瞬間を切り出し、帯域を整えて（低い唸りを切る・7kHz から上を 4dB 下げる・350Hz を 2.5dB 上げる）、大きさをそろえ、96kbps・モノラルの mp3 にした（合計約 75KB）。表記は要らないが、出どころをここに残す。

| ファイル | 元の音 | 作者 | 切り出した位置 | ライセンス |
|----------|--------|------|----------------|------------|
| `public/sfx/smash-1.mp3` | [Clay Pottery Drop 'n' Break（#399080）](https://freesound.org/s/399080/) | Kinoton | 5.77 秒から | CC0 1.0 |
| `public/sfx/smash-2.mp3` | 同上 | Kinoton | 8.78 秒から | CC0 1.0 |
| `public/sfx/smash-3.mp3` | 同上 | Kinoton | 2.90 秒から | CC0 1.0 |
| `public/sfx/smash-4.mp3` | [Mug smash（#632337）](https://freesound.org/s/632337/) | MordinSolus | 1.14 秒から | CC0 1.0 |
| `public/sfx/smash-5.mp3` | [Ceramic_Break（#623130）](https://freesound.org/s/623130/) | Brsjak | 6.32 秒から | CC0 1.0 |

- 選ぶときは、ほかの候補（CC0 のガラス・皿の割れる音）と、音の明るさ（スペクトルの重心）を比べた。採った 5 本は 2.3〜3.6kHz、外した候補は 6kHz 以上で、ガラスのように聞こえやすい（[`../devlog/entries/2026-12-07-smash-sound.md`](../devlog/entries/2026-12-07-smash-sound.md)）
- 新しく録音素材を足すときは、ライセンス（CC0／CC BY など、商用可か・表記が要るか）を確かめ、この表に足す。表記が要るものは、画面のどこかに表記する場所を先に決める

## 名工の作（実在の人物）

絶品以上の急須に、実在の名工の名を出す（2026-12-07 オーナー決定。不良品には使わない）。作品の形や色はゲームの中で作ったもので、実物の写しではない。額もゲームの中の値。明・清の名工は真作が少なく、作の名だけが伝わることが多いので「伝」を付けた。

| 名 | 調べたこと | 出どころ |
|----|------------|----------|
| 時大彬 | 明の宜興の名工。大きな壺から、文人の茶に合う小さな壺へ作りを変えた。梨形の壺が伝わる | [搜狐「紫砂历史巨匠作品集」](https://www.sohu.com/a/799035_115990) |
| 顧景舟 | 1915–1996。宜興紫砂の大家。石瓢壺（相明石瓢など）が高値で取引される | [搜狐「紫砂界公认的20位大师」](https://www.sohu.com/a/397388694_223686)・[什么值得买「1535万落槌的顾景舟相明石瓢」](https://post.smzdm.com/p/a82lv8v0/) |
| 陳鳴遠 | 清の康熙年間の宜興の名工。瓜形壺など、自然の形をとった壺で知られる | [國立臺灣藝術大學の論文（蔡格森「試探鳴遠紫砂器」）](https://cart.ntua.edu.tw/uploads/root/%E6%88%90%E6%9E%9C%E7%99%BC%E8%A1%A8/%E5%87%BA%E7%89%88%E5%88%8A%E7%89%A9/%E8%AB%96%E6%96%87%E9%9B%86/2004%E5%95%9C%E5%A2%A8%E7%9C%8B%E8%8C%B6%E8%8C%B6%E8%88%87%E8%97%9D%E5%9C%8B%E9%9A%9B%E5%AD%B8%E8%A1%93%E7%A0%94%E8%A8%8E%E6%9C%83/C03.%E8%94%A1%E6%A0%BC%E6%A3%AE-%E5%A4%A9%E9%9B%9E%E9%82%88%E9%82%88%20%E6%9D%B3%E5%A6%82%E9%BB%83%E9%B6%B4%20%E2%94%80%20%E8%A9%A6%E6%8E%A2%E9%B3%B4%E9%81%A0%E7%B4%AB%E7%A0%82%E5%99%A8.pdf) |
| 邵大亨 | 清の道光・咸豊年間の宜興の名工。掇球と仿古の壺で知られる | [Lyon & Turnbull の図録](https://www.lyonandturnbull.com/auctions/fine-asian-works-of-art-830/lot/277) |
| 惠孟臣 | 明末清初の宜興の名工。小ぶりな壺の名手で、のちに「孟臣壺」と呼ばれた（孟臣の款がある壺の多くは本人の作ではない） | [V&A の所蔵品の解説](https://collections.vam.ac.uk/item/O94160) |
| 青木木米 | 江戸後期の京焼の名工（京焼の三名工の一人）。煎茶の器、急須を多く作った | [Japanese Wiki Corpus「Aoki Mokubei」](https://japanese-wiki-corpus.github.io/person/Mokubei%20AOKI.html)・[メトロポリタン美術館](https://metmuseum.org/art/collection/search/47250) |
| 初代 山田常山 | 1868–1942。常滑の急須作家。三代の祖父 | [国立アートリサーチセンター](https://www.nact.jp/artcommons/user/detail/32748) |
| 三代 山田常山 | 1924–2005。常滑焼（急須）で 1998 年に重要無形文化財保持者（人間国宝）。常滑で初めて | [国立アートリサーチセンター](https://www.nact.jp/artcommons/user/detail/32748)・[国立工芸館](https://www.momat.go.jp/craft-museum/en?p=24624) |
| 森有節 | 江戸後期〜明治の萬古焼の作家（有節萬古） | **出どころ未確認**（調べたが見つからなかった。萬古焼を再び興した人として一般に紹介される） |

- 英語版 Wikipedia は三代山田常山の没年を 2006 年としているが、国の美術館の記録に合わせて 2005 年とした
- 作者の遺族や所蔵者から指摘があったら、その作を表から外す（`src/core/kyusu.ts` の `MASTERWORKS`）
