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

逸品以上の急須は、すべて実在の名工の作として出る（2026-12-07 オーナー決定で絶品以上に作家名を出し、2026-12-08 オーナー決定で逸品以上の 50 点に広げた。不良品には使わない）。表は [`../product/game.md`](../product/game.md)「名工の作」。

- **著作権の切れた作だけ**（2026-12-08 オーナー決定）。明・清の名工と、亡くなって久しい江戸〜明治の作家。顧景舟（1996 年没）・三代 山田常山（2005 年没）は外した
- **形は写真を見て合わせたが、写真そのものはリポジトリにも画面にも使っていない**（2026-12-08 オーナー決定：美術館・Commons の写真は「形を見るためだけ」に見てよい）。写真は手元の作業用フォルダで見ただけで、コミットしていない
- 刻銘・和歌・御製詩は、読める字を写さず、筆の跡の形だけを描いた
- 作者の遺族や所蔵者から指摘があったら、その作を表から外す（`src/core/kyusu.ts` の `MASTER_IDS`・`MASTERWORKS` と `src/render/master-forms.ts`）

### 作者を調べた出どころ

| 名 | 調べたこと | 出どころ |
|----|------------|----------|
| 時大彬 | 明の宜興の名工。大きな壺から、文人の茶に合う小さな壺へ作りを変えた | [搜狐「紫砂历史巨匠作品集」](https://www.sohu.com/a/799035_115990) |
| 徐友泉・李茂林 | 明末の宜興の名工（時大彬の弟子・同時代） | 香港茶具文物館の展示の札（Commons の写真に写ったもの） |
| 陳鳴遠 | 清の康熙年間の宜興の名工。松段・瓜など自然の形をとった壺で知られる | [國立臺灣藝術大學の論文（蔡格森「試探鳴遠紫砂器」）](https://cart.ntua.edu.tw/uploads/root/%E6%88%90%E6%9E%9C%E7%99%BC%E8%A1%A8/%E5%87%BA%E7%89%88%E5%88%8A%E7%89%A9/%E8%AB%96%E6%96%87%E9%9B%86/2004%E5%95%9C%E5%A2%A8%E7%9C%8B%E8%8C%B6%E8%8C%B6%E8%88%87%E8%97%9D%E5%9C%8B%E9%9A%9B%E5%AD%B8%E8%A1%93%E7%A0%94%E8%A8%8E%E6%9C%83/C03.%E8%94%A1%E6%A0%BC%E6%A3%AE-%E5%A4%A9%E9%9B%9E%E9%82%88%E9%82%88%20%E6%9D%B3%E5%A6%82%E9%BB%83%E9%B6%B4%20%E2%94%80%20%E8%A9%A6%E6%8E%A2%E9%B3%B4%E9%81%A0%E7%B4%AB%E7%A0%82%E5%99%A8.pdf) |
| 邵大亨 | 清の道光・咸豊年間の宜興の名工。掇只（掇球）と仿古の壺で知られる | [Lyon & Turnbull の図録](https://www.lyonandturnbull.com/auctions/fine-asian-works-of-art-830/lot/277) |
| 惠孟臣 | 明末清初の宜興の名工。小ぶりな壺の名手（孟臣の款がある壺の多くは本人の作ではない） | [V&A の所蔵品の解説](https://collections.vam.ac.uk/item/O94160) |
| 陳鴻寿（曼生）・楊彭年・瞿子冶・楊鳳年 | 清の嘉慶・道光年間。曼生が形と銘を考え、楊彭年が作った「曼生壺」。楊鳳年は彭年の妹 | 各館の展示の札・Commons の写真の説明 |
| 黄玉麟・陳漢文・楊履乾・蒋徳林・邵玉亭・程寿珍 | 清の中期〜末の宜興の作家 | 各館の展示の札・Commons とクリーブランド美術館の説明 |
| 青木木米 | 1767–1833。江戸後期の京焼の名工。煎茶の器、急須を多く作った | [Japanese Wiki Corpus「Aoki Mokubei」](https://japanese-wiki-corpus.github.io/person/Mokubei%20AOKI.html)・東京国立博物館とメトロポリタン美術館の作品の説明 |
| 仁阿弥道八・尾形周平 | 江戸後期の京焼の作家（周平は道八の弟） | 東京国立博物館の作品の説明（Commons の写真に写った札） |
| 大田垣蓮月・黒田光良 | 蓮月は 1791–1875 の歌人・陶工。光良（1822–1894）は蓮月の歌を彫った急須を作った | シンシナティ美術館・ウォルターズ美術館の作品の説明 |
| 初代 山田常山 | 1868–1942。常滑の急須作家 | [国立アートリサーチセンター](https://www.nact.jp/artcommons/user/detail/32748) |
| 水越与三兵衛 | 京焼の作家 | 愛知県陶磁美術館の展示の札（Commons の写真に写ったもの） |
| 三代・四代 清風与平 | 京焼の作家。三代は帝室技芸員 | [クリーブランド美術館の作品の説明](https://www.clevelandart.org/art/2022.165) |

- 英語版 Wikipedia は三代山田常山の没年を 2006 年としているが、国の美術館の記録では 2005 年（どちらにしても著作権が切れていないので外した）
- 前の表にいた森有節（萬古焼）は、形の分かる、使ってよい写真が見つからなかったので外した

### 形を合わせるのに見た写真

写真は見ただけで、使っていない。後で確かめられるよう、どの写真を見たかを残す。

| 作（id） | 見た写真 | 撮影・提供 | ライセンス |
|----------|----------|------------|------------|
| `shidabin-guaneng` | [メトロポリタン美術館（Commons「MET DP342745」）](https://commons.wikimedia.org/wiki/File:MET_DP342745.jpg) | The Met | CC0 |
| `shaodaheng-duozhi` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:20140110%E5%AE%9C%E5%85%B4_DSC0902-HD_(11943768404).jpg) | DvYang | CC BY-SA 2.0 |
| `chenmingyuan-songduan` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E6%9D%BE%E6%AE%B5%E5%A3%B6%E3%80%8B,_%E9%99%88%E9%B8%A3%E8%BF%9C%EF%BC%8C%E6%B8%85%E4%BB%A3%E3%80%82_Teapot_in_sharp_of_pine_stake,_Chen_Mingyuan,_Qing_Dynasty_(11943766864).jpg) | DvYang | CC BY-SA 2.0 |
| `mansheng-hehuan` | [Commons「陈曼生合欢紫砂壶」](https://commons.wikimedia.org/wiki/File:%E9%99%88%E6%9B%BC%E7%94%9F%E5%90%88%E6%AC%A2%E7%B4%AB%E7%A0%82%E5%A3%B6_0559.jpg) | Cangminzho | CC BY-SA 4.0 |
| `shaodaheng-yuhualong` | [香港芸術館の展示（Commons「… Chinese Antiquities Gallery 101」）](https://commons.wikimedia.org/wiki/File:HK_%E5%B0%96%E6%B2%99%E5%92%80_TST_HKMOA_%E9%A6%99%E6%B8%AF%E8%97%9D%E8%A1%93%E9%A4%A8_Hong_Kong_Museum_of_Art_January_2020_SS2_Chinese_Antiquities_Gallery_101.jpg) | MD SMARKA | CC BY-SA 4.0 |
| `shaodaheng-sushen` | [香港芸術館の展示（Commons「… Gallery 100」）](https://commons.wikimedia.org/wiki/File:HK_%E5%B0%96%E6%B2%99%E5%92%80_TST_HKMOA_%E9%A6%99%E6%B8%AF%E8%97%9D%E8%A1%93%E9%A4%A8_Hong_Kong_Museum_of_Art_January_2020_SS2_Chinese_Antiquities_Gallery_100.jpg) | MD SMARKA | CC BY-SA 4.0 |
| `mokubei-araiso` | [東京国立博物館の展示（Commons「… DSC08963」）](https://commons.wikimedia.org/wiki/File:Teapot_with_rough_waves_design,_by_Aoki_Mokubei,_Japan,_Edo_period,_1800s_AD,_ceramic,_yellow_glaze_-_Tokyo_National_Museum_-_Tokyo,_Japan_-_DSC08963.jpg) | Daderot | パブリックドメイン |
| `mokubei-koi` | [東京国立博物館の展示（Commons「… DSC06060」）](https://commons.wikimedia.org/wiki/File:Teapot_with_relief_design_of_carp_among_rough_waves,_by_Aoki_Mokubei_(1767-1833),_Edo_period,_19th_century_-_Tokyo_National_Museum_-_DSC06060.JPG) | Daderot | CC0 |
| `ninnami-iroe` | [東京国立博物館の展示（Commons「… DSC09356」）](https://commons.wikimedia.org/wiki/File:Teapot_by_Nin%27ami_Dohachi_and_Sahei_(Aoki_Mokubei),_Edo_period,_1800s,_AD,_porcelain,_overglaze_enamel_-_Tokyo_National_Museum_-_Tokyo,_Japan_-_DSC09356.jpg) | Daderot | パブリックドメイン |
| `shuhei-kacho` | [東京国立博物館の展示（Commons「… DSC09360」）](https://commons.wikimedia.org/wiki/File:Teapot_with_flower_and_bird_design,_by_Ogata_Shuhei,_Edo_period,_1800s_AD,_porcelain,_overglaze_enamel_-_Tokyo_National_Museum_-_Tokyo,_Japan_-_DSC09360.jpg) | Daderot | パブリックドメイン |
| `chenmingyuan-xubian` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E5%AE%9C%E5%85%B4%E7%B4%AB%E7%A0%82%E5%A3%B6_(11944145736).jpg) | DvYang | CC BY-SA 2.0 |
| `chenmingyuan-fanggu` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:20140110%E5%AE%9C%E5%85%B4_DSC0904-HD_(11943599863).jpg) | DvYang | CC BY-SA 2.0 |
| `mansheng-banwa` | [ロイヤル・オンタリオ博物館の展示（Commons「… DSC03858」）](https://commons.wikimedia.org/wiki/File:Yixing_teapot,_China,_Chen_Hongshou,_Yang_Pengnian,_Qing_dynasty,_c._1800-1835,_stoneware_-_Royal_Ontario_Museum_-_DSC03858.JPG) | Daderot | CC0 |
| `pengnian-yanqiao` | [ロイヤル・オンタリオ博物館の展示（Commons「… DSC03855」）](https://commons.wikimedia.org/wiki/File:Yixing_teapot,_China,_Yanqiao,_Yang_Pengnian,_Qing_dynasty,_c._1800-1835,_stoneware_-_Royal_Ontario_Museum_-_DSC03855.JPG) | Daderot | CC0 |
| `mansheng-suzhou` | [蘇州博物館の展示（Commons「Man Sheng teapot」）](https://commons.wikimedia.org/wiki/File:Man_Sheng_teapot.JPG) | 风之清扬 | CC BY-SA 3.0 |
| `yangfengnian-fengjuan` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E9%A3%8E%E5%8D%B7%E8%91%B5%E5%A3%B6%E3%80%8B%E6%B8%85%E4%BB%A3%EF%BC%8C%E6%9D%A8%E5%87%A4%E5%B9%B4_Teapot_with_design_of_blown_sunflower_leaves,_Qing_Dynasty,_Yang_fengnian_(11943599703).jpg) | DvYang | CC BY-SA 2.0 |
| `yangfengnian-meiduan` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:Plum-stump_Teapot,_Yang_Fengnian(Qing_Dynasty)_%E3%80%8A%E6%A2%85%E6%AE%B5%E5%A3%B6%E3%80%8B%EF%BC%8C%E6%9D%A8%E5%87%A4%E5%B9%B4%EF%BC%88%E6%B8%85%E6%9C%9D%EF%BC%89_(11943598873).jpg) | DvYang | CC BY-SA 2.0 |
| `huangyulin-sifang` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E5%9B%9B%E6%96%B9%E9%93%BA%E7%A0%82%E5%A3%B6%E3%80%8B%E9%BB%84%E7%8E%89%E9%BA%9F%EF%BC%8C_Square_Teapot_with_sandy_surface_(11943765774).jpg) | DvYang | CC BY-SA 2.0 |
| `huangyulin-yuhualong` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E9%B1%BC%E5%8C%96%E9%BE%99%E5%A3%B6%E3%80%8B%EF%BC%8C%E9%BB%84%E7%8E%89%E9%BA%9F%EF%BC%88%E6%B8%85%EF%BC%89_Teapot_Sybolizing_Fish_changed_to_Dragon,_HUang_Yulin,_Qing_Dynasty_(11943596763).jpg) | DvYang | CC BY-SA 2.0 |
| `jiangdelin-hanbian` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E6%B1%89%E6%89%81%E5%A3%B6%E3%80%8B%E8%92%8B%E5%BE%B7%E6%9E%97_%EF%BC%88%E6%B8%85%EF%BC%89_Han-style_Flat_Teapot,_Jiang_Delin_(Qing_Dynasty)_(11944163986).jpg) | DvYang | CC BY-SA 2.0 |
| `chengshouzhen-duoqiu` | [宜興陶磁博物館の展示（Commons）](https://commons.wikimedia.org/wiki/File:%E3%80%8A%E6%8E%87%E7%90%83%E5%A3%B6%E3%80%8B_(11943322955).jpg) | DvYang | CC BY-SA 2.0 |
| `shaoyuting-liufang` | [ポートランド美術館の展示（Commons「… DSC08422」）](https://commons.wikimedia.org/wiki/File:Hexagonal_teapot_with_stamped_inscription_and_landscape_design,_by_Shao_Yuting,_Yixing_ware,_China,_late_1700s_AD,_stoneware_-_Portland_Art_Museum_-_Portland,_Oregon_-_DSC08422.jpg) | Daderot | パブリックドメイン |
| `mokubei-fukubori` | [メトロポリタン美術館（Commons「MET 54921」）](https://commons.wikimedia.org/wiki/File:MET_54921.jpg) | The Met | CC0 |
| `mokubei-seiji` | [メトロポリタン美術館（Commons「MET 54922」）](https://commons.wikimedia.org/wiki/File:MET_54922.jpg) | The Met | CC0 |
| `rengetsu-cha` | [シンシナティ美術館の展示（Commons）](https://commons.wikimedia.org/wiki/File:Teapot_made_by_Rengetsu_%C5%8Ctsagaki,_c._1875,_Cincinnati_Art_Museum.jpg) | Hiart | CC0 |
| `rengetsu-shiro` | [シンシナティ美術館の展示（Commons）](https://commons.wikimedia.org/wiki/File:White_teapot_made_by_Rengetsu_%C5%8Ctsagaki,_c._1875,_Cincinnati_Art_Museum.jpg) | Hiart | CC0 |
| `koryo-rengetsu` | [ウォルターズ美術館（Commons「Walters 49891」）](https://commons.wikimedia.org/wiki/File:Kuroda_Koryo_-_Teapot_for_Steeped_Tea_-_Walters_49891_-_Profile.jpg) | Walters Art Museum | パブリックドメイン |
| `jozan-1` | [愛知県陶磁美術館の展示（Commons「… (75)」）](https://commons.wikimedia.org/wiki/File:Aichi_Prefectural_Ceramic_Museum_(75).jpg) | Gryffindor | CC0 |
| `yosobei-sansui` | [愛知県陶磁美術館の展示（Commons「… 2018 (135)」）](https://commons.wikimedia.org/wiki/File:Aichi_Prefectural_Ceramic_Museum_2018_(135).jpg) | Gryffindor | CC0 |
| `chenhanwen-shanshui` | [クリーブランド美術館 1980.27](https://www.clevelandart.org/art/1980.27) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-gion` | [クリーブランド美術館 2022.165](https://www.clevelandart.org/art/2022.165) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-matsu` | [クリーブランド美術館 2022.162](https://www.clevelandart.org/art/2022.162) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-kikumon` | [クリーブランド美術館 2022.167](https://www.clevelandart.org/art/2022.167) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-kaido` | [クリーブランド美術館 2022.168](https://www.clevelandart.org/art/2022.168) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-kiku` | [クリーブランド美術館 2022.166](https://www.clevelandart.org/art/2022.166) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-ran` | [クリーブランド美術館 2022.170.1.a](https://www.clevelandart.org/art/2022.170.1.a) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-sansui` | [クリーブランド美術館 2022.171.1](https://www.clevelandart.org/art/2022.171.1) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-hohin` | [クリーブランド美術館 2022.174](https://www.clevelandart.org/art/2022.174) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu3-nyoi` | [クリーブランド美術館 2022.176](https://www.clevelandart.org/art/2022.176) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu4-take` | [クリーブランド美術館 2022.203](https://www.clevelandart.org/art/2022.203) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `seifu4-yamazakura` | [クリーブランド美術館 2022.201](https://www.clevelandart.org/art/2022.201) | Cleveland Museum of Art（オープンアクセス） | CC0 |
| `shidabin-sengmao`・`shidabin-yulan`・`shidabin-yinbao`・`xuyouquan-hudun`・`limaolin-juhua`・`huimengchen-li`・`pengnian-ziye`・`yanglvqian-shanshui`・`chengshouzhen-qunjiao` | 香港茶具文物館（旗杆屋）の展示。Commons の「[HK Park 香港茶具文物館 Museum of Tea ware 旗杆屋 Flagstaff House July 2022 Px3](https://commons.wikimedia.org/wiki/File:HK_Park_%E9%A6%99%E6%B8%AF%E8%8C%B6%E5%85%B7%E6%96%87%E7%89%A9%E9%A4%A8_Museum_of_Tea_ware_%E6%97%97%E6%9D%86%E5%B1%8B_Flagstaff_House_July_2022_Px3_29.jpg)」の 17・19・23・28・29・38・39・56 番と、「[Yixing-teujoj fare de Ŝi Dabin en ekspozicio en Flagstaff House](https://commons.wikimedia.org/wiki/File:Yixing-teujoj_fare_de_%C5%9Ci_Dabin_en_ekspozicio_en_Flagstaff_House.jpg)」から、ケースの中の 1 点ずつを切り出して見た | NAU JAG 202 HWOAM・RG72 | CC BY-SA 4.0 |

- 1 枚に何点も並んだ展示の写真では、札と壺の並びが合わないことがあった。印包方壺と仿古虎錞壺は、札の文と形から判断した（[`../devlog/entries/2026-12-08-masterworks.md`](../devlog/entries/2026-12-08-masterworks.md)）
- メトロポリタン美術館・シカゴ美術館の API と、ColBase（国立博物館の所蔵品データベース）は、手元からは使えなかった（Met は 410、シカゴは Cloudflare の確認画面、ColBase は API キーが要る）。Commons とクリーブランド美術館のオープンアクセス（CC0）で代えた
