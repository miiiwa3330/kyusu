// 名工の作 50 点の形と絵付け。1 点ずつ、所蔵先の写真（出どころは docs/tech/credits.md「名工の作」）と並べて合わせた。
// 写真から写したのは形・寸法の比・色・図柄の種類と置き場所だけで、画像は使っていない。
// 胴の高さと幅の比は写真で測った（ふつうの型より背が高いものが多い）。
// 絵付けの u：0 = 注ぎ口の向き、0.25 / 0.75 = 後手の急須の正面と裏、横手の急須は 0.75 が取っ手の側
import type { MasterworkId } from '../core/kyusu';
import type { FormSpec, Handle } from './forms';

/** 日本の横手急須の、中空でまっすぐな筒の取っ手 */
const TUBE: Handle = { kind: 'side', tube: true, v: 0.58, len: 0.3, r: 0.045, rise: 0.45 };
/** 京焼の短くまっすぐな注ぎ口 */
const JP_SPOUT: FormSpec['spout'] = { kind: 'straight', v: 0.5, len: 0.55, rise: 0.95, r0: 0.07, r1: 0.038 };

// 刻銘の色（土に刻んだ溝）
const CUT = 'rgba(12, 6, 4, 0.6)';
const BLUE = 'rgba(38, 66, 150, 0.92)';

/** 丸い磁器の横手急須（清風与平・水越与三兵衛。写真ではほぼ同じ姿で、絵だけが違う）。台のカメラは上から見るので、写真より少し低めにした */
const ROUND: FormSpec['pts'] = [[0, 0.27], [0.06, 0.34], [0.25, 0.42], [0.5, 0.44], [0.75, 0.42], [0.92, 0.34], [1, 0.29]];
const seifuRound = (paint: FormSpec['paint'], pts: FormSpec['pts'] = ROUND, h = 0.68): FormSpec => ({
  h,
  pts,
  spout: JP_SPOUT,
  handle: TUBE,
  lid: { kind: 'cap', dome: 0.05, over: 0.01 },
  knob: { kind: 'ball', s: 0.85 },
  paint,
});

export const MASTER_FORMS: Record<MasterworkId, FormSpec> = {
  // ───── 幻 ─────
  // 時大彬 瓜棱壺（メトロポリタン美術館）：八つの筋の瓜形。高さは幅の 0.7 倍。蓋も筋に沿う。灰茶の砂っぽい土
  'shidabin-guaneng': {
    h: 0.66,
    pts: [[0, 0.3], [0.08, 0.38], [0.3, 0.46], [0.55, 0.47], [0.78, 0.41], [0.93, 0.32], [1, 0.29]],
    section: { kind: 'lobes', n: 8, depth: 0.09 },
    spout: { kind: 'curve', v: 0.45, len: 0.7, r0: 0.08, r1: 0.032 },
    handle: { kind: 'loop', style: 'round', size: 0.85 },
    lid: { kind: 'cap', dome: 0.05 },
    knob: { kind: 'bead', s: 1.3 },
    paint: [{ kind: 'speckle', color: 'rgba(190, 170, 140, 0.35)', n: 700 }],
  },
  // 邵大亨 掇只壺（宜興陶磁博物館）：高さが幅の 0.7 倍の丸い胴に、二段の蓋と玉のつまみ
  'shaodaheng-duozhi': {
    h: 0.66,
    pts: [[0, 0.28], [0.1, 0.38], [0.35, 0.47], [0.55, 0.47], [0.78, 0.39], [0.95, 0.29], [1, 0.27]],
    spout: { kind: 'curve', v: 0.38, len: 0.85, r0: 0.09 },
    handle: { kind: 'loop', style: 'round', size: 1 },
    lid: { kind: 'cap', dome: 0.04, step: 0.055, stepR: 0.75 },
    knob: { kind: 'ball', s: 1.15 },
  },

  // ───── 国宝級 ─────
  // 時大彬 蓮弁僧帽壺（香港茶具文物館）：くびれた六角の胴、口に蓮弁の冠、鴨の嘴の注ぎ口
  'shidabin-sengmao': {
    h: 0.6,
    pts: [[0, 0.36], [0.1, 0.38], [0.3, 0.4], [0.48, 0.34], [0.62, 0.38], [0.85, 0.4], [1, 0.37]],
    section: { kind: 'poly', n: 6, round: 0.1 },
    spout: { kind: 'straight', v: 0.9, len: 0.85, rise: 1.12, r0: 0.07, r1: 0.04 },
    handle: { kind: 'loop', style: 'ear', size: 0.9 },
    lid: { kind: 'cap', dome: 0.03 },
    knob: { kind: 'bead', s: 1.3 },
    crown: { n: 6, h: 0.15 },
  },
  // 陳鳴遠 松段壺（宜興陶磁博物館）：裾の広い松の切り株。枝の注ぎ口と取っ手、蓋に栗鼠
  'chenmingyuan-songduan': {
    h: 0.66,
    pts: [[0, 0.48], [0.08, 0.46], [0.4, 0.42], [0.85, 0.4], [1, 0.39]],
    section: { kind: 'lobes', n: 9, depth: 0.05 },
    spout: { kind: 'curve', v: 0.35, len: 0.65, r0: 0.08, r1: 0.045 },
    handle: { kind: 'loop', style: 'angle', size: 0.75, r: 0.045 },
    lid: { kind: 'inset', dome: 0.012 },
    knob: { kind: 'beast', s: 1.9 },
    paint: [{ kind: 'bark', color: 'rgba(18, 12, 8, 0.6)' }],
  },
  // 陳曼生・楊彭年 合歓壺：二つの碗を合わせた平たい胴（高さは幅の 0.35 倍）。中ほどに稜。刻銘
  'mansheng-hehuan': {
    h: 0.38,
    pts: [[0, 0.3], [0.12, 0.44], [0.35, 0.54], [0.47, 0.57], [0.58, 0.54], [0.8, 0.44], [1, 0.35]],
    spout: { kind: 'curve', v: 0.45, len: 0.7 },
    handle: { kind: 'loop', style: 'round', size: 0.8 },
    lid: { kind: 'cap', dome: 0.03, over: 0.015 },
    knob: { kind: 'bridge', s: 1.4 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 9, v: [0.35, 0.7], color: 'rgba(10, 10, 10, 0.55)', incised: true, size: 6 }],
  },
  // 邵大亨 魚化龍壺（香港芸術館）：丸い胴を波が斜めに巻き、蓋に龍の頭。高さは幅の 0.75 倍
  'shaodaheng-yuhualong': {
    h: 0.7,
    pts: [[0, 0.3], [0.1, 0.4], [0.35, 0.48], [0.6, 0.47], [0.82, 0.4], [1, 0.3]],
    section: { kind: 'lobes', n: 5, depth: 0.05, twist: 1.3, fadeTop: true },
    spout: { kind: 'curve', v: 0.42, len: 0.8 },
    handle: { kind: 'loop', style: 'round', size: 0.95 },
    lid: { kind: 'cap', dome: 0.06 },
    knob: { kind: 'beast', s: 1.7 },
    paint: [{ kind: 'swirl', color: 'rgba(10, 4, 2, 0.6)', n: 5, light: 'rgba(200, 160, 140, 0.25)' }],
  },
  // 青木木米 黄釉 荒磯 急須（東京国立博物館）：高さが幅の 0.8 倍の丸い胴、筒の注ぎ口と筒の取っ手、荒磯の浮彫に鯉
  'mokubei-araiso': {
    h: 0.62,
    pts: [[0, 0.32], [0.1, 0.4], [0.35, 0.46], [0.6, 0.45], [0.85, 0.38], [1, 0.3]],
    spout: { kind: 'straight', v: 0.65, len: 0.6, rise: 1.25, r0: 0.065, r1: 0.05 },
    handle: { kind: 'side', tube: true, v: 0.65, len: 0.34, r: 0.05, rise: 0.8 },
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'flower', s: 0.9 },
    paint: [
      { kind: 'waves', color: 'rgba(90, 55, 5, 0.6)', light: 'rgba(255, 240, 160, 0.5)' },
      { kind: 'carp', u: [0.25, 0.5, 0.82], color: 'rgba(90, 55, 5, 0.7)', light: 'rgba(255, 240, 160, 0.5)' },
    ],
  },
  // 惠孟臣 梨形 孟臣壺（香港茶具文物館）：裾の広い梨形。蓋が胴の線を続けて高く盛り上がる
  'huimengchen-li': {
    h: 0.48,
    pts: [[0, 0.32], [0.1, 0.44], [0.3, 0.5], [0.5, 0.46], [0.75, 0.34], [1, 0.25]],
    spout: { kind: 'straight', v: 0.35, len: 0.55, rise: 0.85, r0: 0.08, r1: 0.05 },
    handle: { kind: 'loop', style: 'round', size: 0.85 },
    lid: { kind: 'cap', dome: 0.17, over: 0.004 },
    knob: { kind: 'bead', s: 1.4 },
  },

  // ───── 絶品 ─────
  // 時大彬 玉蘭花六弁壺（香港茶具文物館）：深い六弁の低い胴、花のつまみ、まっすぐな注ぎ口
  'shidabin-yulan': {
    h: 0.5,
    pts: [[0, 0.38], [0.1, 0.48], [0.3, 0.54], [0.55, 0.53], [0.8, 0.44], [1, 0.3]],
    section: { kind: 'lobes', n: 6, depth: 0.14 },
    spout: { kind: 'straight', v: 0.45, len: 0.75, rise: 1.08 },
    handle: { kind: 'loop', style: 'ear', size: 0.9 },
    lid: { kind: 'cap', dome: 0.07 },
    knob: { kind: 'flower', s: 1.9 },
  },
  // 時大彬 印包方壺（香港茶具文物館）：四角い箱を布で包んで、上で結んだ形
  'shidabin-yinbao': {
    h: 0.6,
    pts: [[0, 0.46], [0.45, 0.46], [0.7, 0.43], [0.88, 0.33], [1, 0.22]],
    section: { kind: 'poly', n: 4, round: 0.35 },
    spout: { kind: 'straight', v: 0.62, len: 0.45, rise: 0.82 },
    handle: { kind: 'loop', style: 'round', size: 0.75 },
    lid: { kind: 'cap', dome: 0.05, over: 0.005 },
    knob: { kind: 'knot', s: 2.3 },
  },
  // 徐友泉 仿古虎錞壺（香港茶具文物館）：銅の錞于を写した、裾の開いた背の高い胴と肩の稜、段の蓋
  'xuyouquan-hudun': {
    h: 0.74,
    pts: [[0, 0.44], [0.1, 0.42], [0.4, 0.36], [0.68, 0.35], [0.74, 0.41], [0.8, 0.39], [0.92, 0.32], [1, 0.27]],
    bands: [0.735],
    spout: { kind: 'straight', v: 0.78, len: 0.6, rise: 1.02 },
    handle: { kind: 'loop', style: 'square', size: 0.8 },
    lid: { kind: 'cap', dome: 0.03, step: 0.045, stepR: 0.6 },
    knob: { kind: 'button', s: 1.1 },
  },
  // 陳鳴遠 虚扁壺（宜興陶磁博物館）：とても平たい円盤の胴（高さは幅の 0.22 倍）、段の蓋
  'chenmingyuan-xubian': {
    h: 0.26,
    pts: [[0, 0.38], [0.15, 0.5], [0.4, 0.57], [0.6, 0.55], [0.85, 0.45], [1, 0.32]],
    spout: { kind: 'short', v: 0.5, len: 0.8, r0: 0.07, r1: 0.04 },
    handle: { kind: 'loop', style: 'round', size: 0.65 },
    lid: { kind: 'cap', dome: 0.015, step: 0.025, stepR: 0.65 },
    knob: { kind: 'button', s: 0.8 },
  },
  // 陳鳴遠 仿鼓壺（宜興陶磁博物館）：太鼓のように張った低い胴（高さは幅の 0.47 倍）、平らな蓋
  'chenmingyuan-fanggu': {
    h: 0.52,
    pts: [[0, 0.42], [0.12, 0.5], [0.4, 0.55], [0.65, 0.54], [0.88, 0.46], [1, 0.42]],
    spout: { kind: 'curve', v: 0.45, len: 0.75 },
    handle: { kind: 'loop', style: 'ear', size: 0.85 },
    lid: { kind: 'cap', dome: 0.015, step: 0.02, stepR: 0.8 },
    knob: { kind: 'button', s: 1 },
  },
  // 楊彭年・瞿子冶 刻竹 石瓢壺（香港茶具文物館）：裾の広い三角の胴、橋のつまみ、竹と銘の刻み
  'pengnian-ziye': {
    h: 0.5,
    pts: [[0, 0.54], [0.12, 0.53], [0.5, 0.44], [0.8, 0.33], [1, 0.26]],
    spout: { kind: 'straight', v: 0.3, len: 0.8, rise: 0.95 },
    handle: { kind: 'loop', style: 'angle', size: 0.85 },
    lid: { kind: 'cap', dome: 0.04 },
    knob: { kind: 'bridge', s: 1.3 },
    paint: [
      { kind: 'script', u: [0.75], cols: 6, v: [0.15, 0.7], color: CUT, incised: true, size: 8 },
      { kind: 'bamboo', u: [0.25], color: 'rgba(20, 8, 4, 0.45)' },
    ],
  },
  // 陳鴻寿・楊彭年 半瓦壺（ロイヤル・オンタリオ博物館）：半円の平たい胴（瓦を半分に割った形）、面に刻銘
  'mansheng-banwa': {
    h: 0.72,
    pts: [[0, 0.5], [0.3, 0.48], [0.55, 0.42], [0.75, 0.33], [0.9, 0.2], [1, 0.13]],
    section: { kind: 'oval', z: 0.48, p: 4 },
    spout: { kind: 'curve', v: 0.55, len: 0.6 },
    handle: { kind: 'loop', style: 'round', size: 0.8 },
    lid: { kind: 'cap', dome: 0.02 },
    knob: { kind: 'loop', s: 1.1 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 5, v: [0.1, 0.62], color: CUT, incised: true, size: 10 }],
  },
  // 邵大亨 素身 鼓腹壺（香港芸術館）：飾りのない丸い胴（高さは幅の 0.7 倍）に、縁の広い平たい蓋
  'shaodaheng-sushen': {
    h: 0.66,
    pts: [[0, 0.32], [0.1, 0.42], [0.35, 0.5], [0.6, 0.5], [0.82, 0.43], [1, 0.36]],
    spout: { kind: 'curve', v: 0.45, len: 0.7 },
    handle: { kind: 'loop', style: 'round', size: 0.95 },
    lid: { kind: 'cap', dome: 0.03, over: 0.03, step: 0.025, stepR: 0.55 },
    knob: { kind: 'bead', s: 1.3 },
  },
  // 青木木米 荒磯 鯉 急須（東京国立博物館）：荒磯 急須と同じ姿で、淡い橙の釉
  'mokubei-koi': {
    h: 0.62,
    pts: [[0, 0.32], [0.1, 0.4], [0.35, 0.46], [0.6, 0.45], [0.85, 0.38], [1, 0.3]],
    spout: { kind: 'straight', v: 0.65, len: 0.6, rise: 1.25, r0: 0.065, r1: 0.05 },
    handle: { kind: 'side', tube: true, v: 0.65, len: 0.34, r: 0.05, rise: 0.8 },
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'flower', s: 0.9 },
    paint: [
      { kind: 'waves', color: 'rgba(140, 80, 50, 0.55)', light: 'rgba(255, 235, 215, 0.5)' },
      { kind: 'carp', u: [0.25, 0.5, 0.82], color: 'rgba(120, 80, 130, 0.7)', light: 'rgba(255, 235, 215, 0.5)' },
    ],
  },
  // 仁阿弥道八・佐平 色絵 急須（石川県立伝統産業工芸館）：高さが幅ほどの丸い胴に赤絵の網目と窓
  'ninnami-iroe': {
    h: 0.7,
    pts: [[0, 0.3], [0.08, 0.37], [0.3, 0.43], [0.6, 0.43], [0.85, 0.38], [1, 0.32]],
    spout: { kind: 'straight', v: 0.42, len: 0.55, rise: 0.85, r0: 0.065, r1: 0.05 },
    handle: TUBE,
    lid: { kind: 'cap', dome: 0.05 },
    knob: { kind: 'flower', s: 0.8 },
    paint: [{ kind: 'akaeNet' }],
  },

  // ───── 名品 ─────
  // 李茂林 菊花八弁壺（香港茶具文物館）：細かな筋の菊の胴（高さは幅の 0.8 倍）に、小さな足
  'limaolin-juhua': {
    h: 0.68,
    pts: [[0, 0.36], [0.1, 0.41], [0.4, 0.44], [0.7, 0.43], [0.9, 0.39], [1, 0.37]],
    section: { kind: 'lobes', n: 16, depth: 0.06 },
    spout: { kind: 'curve', v: 0.45, len: 0.8 },
    handle: { kind: 'loop', style: 'ear', size: 0.85 },
    lid: { kind: 'cap', dome: 0.05 },
    knob: { kind: 'flower', s: 0.9 },
    feet: { kind: 'three', h: 0.04 },
  },
  // 楊鳳年 風巻葵壺（宜興陶磁博物館）：風に巻かれた葵の葉が重なる、平たい胴（高さは幅の 0.45 倍）
  'yangfengnian-fengjuan': {
    h: 0.48,
    pts: [[0, 0.36], [0.12, 0.5], [0.35, 0.56], [0.55, 0.55], [0.8, 0.44], [1, 0.32]],
    section: { kind: 'lobes', n: 5, depth: 0.09, twist: 1.6 },
    spout: { kind: 'curve', v: 0.45, len: 0.7 },
    handle: { kind: 'loop', style: 'round', size: 0.8 },
    lid: { kind: 'cap', dome: 0.07 },
    knob: { kind: 'stem', s: 2.2 },
    paint: [{ kind: 'swirl', color: 'rgba(10, 4, 2, 0.55)', n: 5, light: 'rgba(200, 160, 140, 0.25)' }],
  },
  // 楊鳳年 梅段壺（宜興陶磁博物館）：梅の切り株（高さは幅の 0.68 倍）。枝の取っ手とつまみ、梅の花の浮彫
  'yangfengnian-meiduan': {
    h: 0.62,
    pts: [[0, 0.47], [0.1, 0.48], [0.5, 0.47], [0.9, 0.46], [1, 0.45]],
    section: { kind: 'lobes', n: 7, depth: 0.03 },
    spout: { kind: 'curve', v: 0.4, len: 0.65, r0: 0.08, r1: 0.045 },
    handle: { kind: 'loop', style: 'angle', size: 0.75, r: 0.045 },
    lid: { kind: 'inset', dome: 0.01 },
    knob: { kind: 'bridge', s: 1.5 },
    paint: [
      { kind: 'bark', color: 'rgba(16, 8, 4, 0.5)' },
      { kind: 'plum', u: [0.25, 0.75], color: 'rgba(16, 8, 4, 0.85)', flower: 'rgba(140, 95, 75, 0.95)' },
    ],
  },
  // 陳曼生・楊彭年 刻銘 曼生壺（蘇州博物館）：裾の開いた台に、くびれて肩の張る灰色の胴。刻銘
  'mansheng-suzhou': {
    h: 0.6,
    pts: [[0, 0.52], [0.06, 0.49], [0.2, 0.38], [0.45, 0.34], [0.75, 0.38], [0.9, 0.39], [1, 0.3]],
    spout: { kind: 'curve', v: 0.6, len: 0.9 },
    handle: { kind: 'loop', style: 'angle', size: 0.85 },
    lid: { kind: 'cap', dome: 0.03 },
    knob: { kind: 'button', s: 0.9 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 6, v: [0.3, 0.85], color: 'rgba(10, 10, 12, 0.55)', incised: true, size: 8 }],
  },
  // 楊彭年 刻銘 円壺（ロイヤル・オンタリオ博物館）：肩の張った筒形（高さは幅の 0.55 倍）、大きく盛り上がる蓋、刻銘
  'pengnian-yanqiao': {
    h: 0.56,
    pts: [[0, 0.3], [0.1, 0.43], [0.3, 0.51], [0.6, 0.53], [0.85, 0.52], [1, 0.46]],
    spout: { kind: 'curve', v: 0.5, len: 0.6 },
    handle: { kind: 'loop', style: 'round', size: 0.95 },
    lid: { kind: 'cap', dome: 0.1 },
    knob: { kind: 'button', s: 1.2 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 6, v: [0.3, 0.8], color: CUT, incised: true, size: 9 }],
  },
  // 黄玉麟 四方 鋪砂壺（宜興陶磁博物館）：四角錐を切った胴（高さは底の幅の 0.5 倍）に金の砂粒、角柱のつまみ
  'huangyulin-sifang': {
    h: 0.58,
    pts: [[0, 0.58], [0.5, 0.46], [1, 0.33]],
    section: { kind: 'poly', n: 4, round: 0 },
    spout: { kind: 'straight', v: 0.4, len: 0.6, rise: 0.98, r0: 0.08, r1: 0.05 },
    handle: { kind: 'loop', style: 'angle', size: 0.85 },
    lid: { kind: 'cap', dome: 0.004, over: 0.0 },
    knob: { kind: 'block', s: 1.2 },
    paint: [{ kind: 'speckle', color: 'rgba(225, 190, 120, 0.85)', n: 1800 }],
  },
  // 黄玉麟 魚化龍壺（宜興陶磁博物館）：丸い胴（高さは幅の 0.73 倍）を斜めの波が巻き、龍の浮彫と龍の頭のつまみ
  'huangyulin-yuhualong': {
    h: 0.7,
    pts: [[0, 0.3], [0.1, 0.4], [0.35, 0.49], [0.6, 0.48], [0.82, 0.4], [1, 0.29]],
    section: { kind: 'lobes', n: 4, depth: 0.05, twist: 1.4, fadeTop: true },
    spout: { kind: 'curve', v: 0.42, len: 0.8 },
    handle: { kind: 'loop', style: 'round', size: 1 },
    lid: { kind: 'cap', dome: 0.06 },
    knob: { kind: 'beast', s: 1.3 },
    paint: [
      { kind: 'swirl', color: 'rgba(25, 8, 4, 0.55)', n: 4, light: 'rgba(220, 150, 120, 0.25)' },
      { kind: 'dragon', u: [0.25, 0.75], color: 'rgba(25, 8, 4, 0.7)', light: 'rgba(220, 150, 120, 0.3)' },
    ],
  },
  // 陳漢文 山水 御製詩壺（クリーブランド美術館）：低く張った胴（高さは幅の 0.62 倍）に金の山水
  'chenhanwen-shanshui': {
    h: 0.6,
    pts: [[0, 0.36], [0.12, 0.47], [0.35, 0.53], [0.6, 0.53], [0.85, 0.48], [1, 0.42]],
    spout: { kind: 'curve', v: 0.5, len: 0.6 },
    handle: { kind: 'loop', style: 'round', size: 0.85 },
    lid: { kind: 'cap', dome: 0.02, step: 0.03, stepR: 0.7 },
    knob: { kind: 'button', s: 0.8 },
    paint: [
      { kind: 'landscape', u: [0.25, 0.75], color: 'rgba(224, 180, 80, 0.95)', fill: 'rgba(200, 150, 60, 0.18)', v: [0.3, 0.85], w: 120 },
      { kind: 'script', u: [0.5], cols: 4, v: [0.4, 0.85], color: 'rgba(224, 180, 80, 0.9)', size: 7 },
    ],
  },
  // 青木木米 浮彫 急須（メトロポリタン美術館）：全体を浮彫が覆う丸い胴（高さは幅ほど）、透かしの円錐の蓋、長い筒の取っ手
  'mokubei-fukubori': {
    h: 0.7,
    pts: [[0, 0.32], [0.1, 0.38], [0.4, 0.43], [0.7, 0.41], [0.9, 0.33], [1, 0.28]],
    spout: { kind: 'straight', v: 0.6, len: 0.85, rise: 1.15, r0: 0.06, r1: 0.048 },
    handle: { kind: 'side', tube: true, v: 0.66, len: 0.5, r: 0.05, rise: 0.55 },
    lid: { kind: 'cap', cone: 0.15, over: 0.01 },
    knob: { kind: 'bead', s: 0.6 },
    paint: [{ kind: 'relief', color: 'rgba(8, 4, 2, 0.7)', light: 'rgba(200, 180, 160, 0.35)' }],
  },
  // 青木木米 青磁 浮彫 急須（メトロポリタン美術館）：裾の張った洋梨の胴（高さは幅ほど）、透かしの円錐の蓋、長い筒の取っ手
  'mokubei-seiji': {
    h: 0.76,
    pts: [[0, 0.3], [0.1, 0.39], [0.35, 0.44], [0.6, 0.4], [0.85, 0.3], [1, 0.25]],
    spout: { kind: 'straight', v: 0.55, len: 0.8, rise: 1.1, r0: 0.06, r1: 0.048 },
    handle: { kind: 'side', tube: true, v: 0.62, len: 0.5, r: 0.05, rise: 0.55 },
    lid: { kind: 'cap', cone: 0.16, over: 0.01 },
    knob: { kind: 'bead', s: 0.6 },
    paint: [{ kind: 'waves', color: 'rgba(40, 70, 50, 0.5)', light: 'rgba(230, 250, 235, 0.4)', v: [0.1, 0.8] }],
  },
  // 尾形周平 色絵 花鳥 急須（石川県立伝統産業工芸館）：丸い胴（高さは幅の 0.95 倍）に赤い花と鳥、筒の取っ手
  'shuhei-kacho': {
    h: 0.7,
    pts: [[0, 0.3], [0.08, 0.39], [0.35, 0.45], [0.65, 0.44], [0.88, 0.37], [1, 0.33]],
    spout: { kind: 'straight', v: 0.45, len: 0.55, rise: 0.9, r0: 0.07, r1: 0.055 },
    handle: TUBE,
    lid: { kind: 'cap', dome: 0.04, step: 0.02, stepR: 0.6 },
    knob: { kind: 'flower', s: 0.8 },
    paint: [{ kind: 'kacho' }],
  },
  // 大田垣蓮月 和歌 急須（シンシナティ美術館）：焼き締めの南瓜形、竹の持ち手、桃のつまみ、釘彫りの和歌
  'rengetsu-cha': {
    h: 0.56,
    pts: [[0, 0.34], [0.1, 0.43], [0.35, 0.49], [0.65, 0.48], [0.88, 0.43], [1, 0.4]],
    section: { kind: 'lobes', n: 10, depth: 0.045, fadeTop: true },
    spout: { kind: 'straight', v: 0.6, len: 0.55, rise: 0.95, r0: 0.07, r1: 0.045 },
    handle: { kind: 'top', mat: 'clay', h: 0.48, r: 0.03, nodes: 4 },
    lid: { kind: 'cap', dome: 0.04, over: 0.01 },
    knob: { kind: 'fruit', s: 1.9 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 4, v: [0.25, 0.78], color: 'rgba(20, 10, 4, 0.6)', incised: true, size: 11 }],
  },
  // 黒田光良・大田垣蓮月 和歌 急須（ウォルターズ美術館）：白い釉、下の方に筋、焼き物の高い持ち手、蓮月の和歌
  'koryo-rengetsu': {
    h: 0.48,
    pts: [[0, 0.4], [0.1, 0.46], [0.35, 0.5], [0.65, 0.48], [0.9, 0.44], [1, 0.42]],
    section: { kind: 'lobes', n: 9, depth: 0.08, below: 0.45 },
    spout: { kind: 'straight', v: 0.6, len: 0.5, rise: 0.95, r0: 0.065, r1: 0.04 },
    handle: { kind: 'top', mat: 'clay', h: 0.6, r: 0.026 },
    lid: { kind: 'cap', dome: 0.02, over: 0.01 },
    knob: { kind: 'flat', s: 1 },
    paint: [
      { kind: 'script', u: [0.25, 0.75], cols: 5, v: [0.4, 0.88], color: 'rgba(90, 70, 50, 0.75)', size: 8 },
      { kind: 'lines', v: [0.02, 0.06, 0.1], color: 'rgba(150, 120, 90, 0.5)', w: 7 },
    ],
  },
  // 初代 山田常山 朱泥 急須（愛知県陶磁美術館）：高さが幅の 0.9 倍の卵形の朱泥、後手、輪のつまみ
  'jozan-1': {
    h: 0.66,
    pts: [[0, 0.3], [0.06, 0.37], [0.3, 0.42], [0.6, 0.42], [0.85, 0.37], [1, 0.3]],
    spout: { kind: 'curve', v: 0.42, len: 0.85 },
    handle: { kind: 'loop', style: 'round', size: 0.9 },
    lid: { kind: 'cap', dome: 0.05, over: 0.012 },
    knob: { kind: 'loop', s: 1.2 },
  },

  // ───── 逸品 ─────
  // 楊履乾 泥絵 山水 円壺（香港茶具文物館）：丸い胴（高さは幅の 0.63 倍）、段の蓋。明るい土で描いた絵
  'yanglvqian-shanshui': {
    h: 0.62,
    pts: [[0, 0.32], [0.1, 0.42], [0.35, 0.49], [0.6, 0.49], [0.82, 0.43], [1, 0.36]],
    spout: { kind: 'curve', v: 0.42, len: 0.85 },
    handle: { kind: 'loop', style: 'round', size: 0.95 },
    lid: { kind: 'cap', dome: 0.04, step: 0.03, stepR: 0.7 },
    knob: { kind: 'bead', s: 1.3 },
    paint: [{ kind: 'landscape', u: [0.25, 0.75], color: 'rgba(150, 105, 95, 0.55)', v: [0.35, 0.85], w: 90 }],
  },
  // 蒋徳林 漢扁壺（宜興陶磁博物館）：低く広い胴（高さは幅の 0.43 倍）、大きな平たい蓋、長い注ぎ口
  'jiangdelin-hanbian': {
    h: 0.48,
    pts: [[0, 0.3], [0.12, 0.45], [0.35, 0.55], [0.55, 0.56], [0.8, 0.5], [1, 0.44]],
    spout: { kind: 'curve', v: 0.32, len: 1.0 },
    handle: { kind: 'loop', style: 'round', size: 0.85 },
    lid: { kind: 'cap', dome: 0.04, over: 0.03, step: 0.015, stepR: 0.4 },
    knob: { kind: 'button', s: 1.3 },
  },
  // 邵玉亭 六方壺（ポートランド美術館）：明るい土の六角（高さは幅の 0.68 倍）、肩が落ちる。印で押した山水
  'shaoyuting-liufang': {
    h: 0.62,
    pts: [[0, 0.45], [0.8, 0.46], [0.9, 0.42], [1, 0.34]],
    section: { kind: 'poly', n: 6, round: 0 },
    spout: { kind: 'straight', v: 0.6, len: 0.7, rise: 1.02 },
    handle: { kind: 'loop', style: 'ear', size: 0.85 },
    lid: { kind: 'cap', dome: 0.02, step: 0.03, stepR: 0.5 },
    knob: { kind: 'block', s: 1 },
    paint: [{ kind: 'landscape', u: [0.25, 0.75], color: 'rgba(60, 30, 12, 0.75)', v: [0.3, 0.8], w: 70 }],
  },
  // 程寿珍 掇球壺（宜興陶磁博物館）：大小の球を重ねた姿（胴は高さが幅の 0.7 倍・高い蓋・玉のつまみ）
  'chengshouzhen-duoqiu': {
    h: 0.66,
    pts: [[0, 0.28], [0.1, 0.39], [0.35, 0.47], [0.6, 0.46], [0.82, 0.37], [1, 0.27]],
    spout: { kind: 'curve', v: 0.42, len: 0.85 },
    handle: { kind: 'loop', style: 'round', size: 1.05 },
    lid: { kind: 'cap', dome: 0.11, step: 0.02, stepR: 0.92 },
    knob: { kind: 'ball', s: 1.2 },
  },
  // 程寿珍 山水 裙脚円壺（香港茶具文物館）：裾の開いた胴に尖ったつまみ、刻銘
  'chengshouzhen-qunjiao': {
    h: 0.6,
    pts: [[0, 0.5], [0.08, 0.5], [0.13, 0.46], [0.6, 0.4], [0.9, 0.34], [1, 0.3]],
    spout: { kind: 'straight', v: 0.5, len: 0.7, rise: 1.0 },
    handle: { kind: 'loop', style: 'round', size: 0.85 },
    lid: { kind: 'cap', dome: 0.02 },
    knob: { kind: 'tall', s: 0.9 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 6, v: [0.2, 0.75], color: CUT, incised: true, size: 8 }],
  },
  // 水越与三兵衛 染付 山水 急須（愛知県陶磁美術館）：丸い磁器、染付の山水と線、筒の取っ手
  'yosobei-sansui': {
    ...seifuRound([
      { kind: 'landscape', u: [0.25, 0.5, 0.82], color: BLUE, fill: 'rgba(60, 100, 180, 0.4)', v: [0.35, 0.9], w: 100 },
      { kind: 'lines', v: [0.06, 0.1], color: BLUE },
    ]),
    knob: { kind: 'bead', s: 1 },
  },
  // 大田垣蓮月 白釉 和歌 急須（シンシナティ美術館）：白い釉の低い胴、焼き物の耳に掛けた籐の持ち手、和歌
  'rengetsu-shiro': {
    h: 0.58,
    pts: [[0, 0.38], [0.1, 0.46], [0.35, 0.52], [0.65, 0.51], [0.88, 0.45], [1, 0.4]],
    section: { kind: 'lobes', n: 7, depth: 0.035, fadeTop: true },
    spout: { kind: 'straight', v: 0.6, len: 0.5, rise: 0.95, r0: 0.07, r1: 0.045 },
    handle: { kind: 'top', mat: 'rattan', h: 0.48, r: 0.022 },
    lid: { kind: 'cap', dome: 0.05, over: 0.01 },
    knob: { kind: 'loop', s: 1.1 },
    paint: [{ kind: 'script', u: [0.25, 0.75], cols: 4, v: [0.3, 0.85], color: 'rgba(40, 32, 28, 0.9)', size: 14 }],
  },
  // 三代 清風与平（クリーブランド美術館）：丸い白磁の横手急須に、作ごとの絵
  'seifu3-gion': seifuRound([{ kind: 'shidare', u: [0.25, 0.5, 0.82] }]),
  'seifu3-matsu': seifuRound([{ kind: 'pine', u: [0.25, 0.5, 0.82], color: BLUE }], [[0, 0.27], [0.06, 0.35], [0.25, 0.43], [0.45, 0.45], [0.7, 0.41], [0.9, 0.32], [1, 0.27]], 0.64),
  'seifu3-kikumon': seifuRound([{ kind: 'roundels', n: 10 }], [[0, 0.3], [0.06, 0.38], [0.25, 0.46], [0.45, 0.48], [0.7, 0.44], [0.9, 0.34], [1, 0.29]], 0.66),
  'seifu3-kaido': seifuRound([{ kind: 'begonia', u: [0.25, 0.5, 0.82], color: BLUE }], ROUND, 0.72),
  // 宝瓶（手で持つ急須）：浅い碗（高さは幅の 0.72 倍）に平たい蓋、取っ手なし。象牙色の釉
  'seifu3-hohin': {
    h: 0.58,
    pts: [[0, 0.3], [0.15, 0.4], [0.45, 0.47], [0.8, 0.49], [1, 0.49]],
    spout: { kind: 'short', v: 0.8, len: 0.5, r0: 0.06, r1: 0.04 },
    handle: { kind: 'none' },
    lid: { kind: 'cap', dome: 0.03, over: 0.012 },
    knob: { kind: 'button', s: 0.9 },
  },
  'seifu3-kiku': seifuRound([{ kind: 'chrysanthemum', u: [0.25, 0.5, 0.82] }], [[0, 0.3], [0.06, 0.38], [0.25, 0.46], [0.45, 0.48], [0.7, 0.44], [0.9, 0.34], [1, 0.29]], 0.68),
  // 如意文 急須：象牙色の丸い胴、2 本の鉄の弦
  'seifu3-nyoi': {
    h: 0.66,
    pts: [[0, 0.3], [0.06, 0.38], [0.3, 0.45], [0.55, 0.46], [0.8, 0.41], [0.95, 0.33], [1, 0.3]],
    spout: JP_SPOUT,
    handle: { kind: 'top', mat: 'metal', h: 0.5, r: 0.008, double: true, color: 0x2a2622 },
    lid: { kind: 'cap', dome: 0.03, over: 0.01 },
    knob: { kind: 'bead', s: 1 },
  },
  // 蘭 急須：平たく張った胴（高さは幅の 0.7 倍）に、染付の蘭
  'seifu3-ran': seifuRound([{ kind: 'orchid', u: [0.25, 0.5, 0.82], color: BLUE }], [[0, 0.3], [0.08, 0.4], [0.3, 0.5], [0.55, 0.51], [0.8, 0.45], [1, 0.36]], 0.6),
  // 山水 急須：背の高い卵形（高さは幅ほど）
  'seifu3-sansui': seifuRound(
    [{ kind: 'landscape', u: [0.25, 0.5, 0.82], color: BLUE, fill: 'rgba(50, 85, 170, 0.45)', v: [0.3, 0.85], w: 100 }],
    [[0, 0.26], [0.08, 0.35], [0.3, 0.42], [0.55, 0.42], [0.8, 0.36], [0.95, 0.28], [1, 0.25]],
    0.72,
  ),
  // 四代 清風与平 竹 急須：丸い胴に染付の竹、真鍮の弦
  'seifu4-take': {
    h: 0.66,
    pts: [[0, 0.3], [0.06, 0.38], [0.3, 0.44], [0.55, 0.45], [0.8, 0.41], [0.95, 0.33], [1, 0.3]],
    spout: JP_SPOUT,
    handle: { kind: 'top', mat: 'metal', h: 0.5, r: 0.009, color: 0x8a6a34 },
    lid: { kind: 'cap', dome: 0.03, over: 0.01 },
    knob: { kind: 'bead', s: 1 },
    paint: [{ kind: 'bamboo', u: [0.25, 0.75, 0.5], color: BLUE }],
  },
  // 四代 清風与平 山桜 急須：裾の張った胴（高さは幅の 0.8 倍）に染付の桜
  'seifu4-yamazakura': seifuRound(
    [{ kind: 'sakura', u: [0.25, 0.5, 0.82], color: BLUE }],
    [[0, 0.32], [0.08, 0.42], [0.3, 0.47], [0.55, 0.44], [0.8, 0.36], [0.95, 0.29], [1, 0.27]],
    0.64,
  ),
};
