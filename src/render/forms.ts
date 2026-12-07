// 急須の形の決まり。胴の断面・断面の凹凸（角・筋・竹）・注ぎ口・取っ手・蓋・つまみ・足を、数で書く。
// 寸法の目安：胴のいちばん太い所の半径が 0.5 前後、胴の高さが 0.4〜0.6
import type { FormId } from '../core/kyusu';
import { MASTER_FORMS } from './master-forms';
import type { Paint } from './master-paint';

/** 胴を上から見た形。半径に掛ける倍率で作る */
export type Section =
  /** 瓜・南瓜・菊：縦の筋で分かれたふくらみ */
  | {
      kind: 'lobes';
      n: number;
      depth: number;
      /** 口の近くで筋を消す（蓋を丸く合わせるため） */
      fadeTop?: boolean;
      /** 筋を高さにつれてねじる（風に巻く葉・渦巻く波）。口までに回る角度（ラジアン） */
      twist?: number;
      /** 筋を胴の下の方だけに付ける（この高さ v から上は消す） */
      below?: number;
    }
  /** 楕円・角の丸い長方形（扁壺・半瓦）。注ぎ口の向き（x）が長く、z を z 倍に縮める。p は角張り（2 = 楕円、4 ほど四角い） */
  | { kind: 'oval'; z: number; p?: number }
  /** 四方・六方・八角。round = 角の丸み（0〜1） */
  | { kind: 'poly'; n: number; round?: number }
  /** 竹を束ねた形：細い筋が多く、谷が深い */
  | { kind: 'bundle'; n: number; depth: number };

export type Spout =
  /** 一弯（ふつうの曲がった注ぎ口） */
  | { kind: 'curve'; v?: number; len?: number; rise?: number; r0?: number; r1?: number }
  /** 直流（まっすぐ斜め上） */
  | { kind: 'straight'; v?: number; len?: number; rise?: number; r0?: number; r1?: number }
  /** 短い注ぎ口（宝瓶・絞り出し・西施） */
  | { kind: 'short'; v?: number; len?: number; r0?: number; r1?: number }
  /** 三弯（S 字に長く伸びる） */
  | { kind: 'swan'; v?: number; len?: number; rise?: number; r0?: number; r1?: number };

export type LoopStyle = 'round' | 'ear' | 'angle' | 'square' | 'tall';
export type Handle =
  /** 横手：注ぎ口と直角に伸びる棒。tube = 日本の急須の中空の筒（まっすぐで先が開いている）。rise = 上向きの強さ */
  | { kind: 'side'; v?: number; len?: number; r?: number; tube?: boolean; rise?: number }
  /** 後手：注ぎ口の反対の輪 */
  | { kind: 'loop'; style?: LoopStyle; r?: number; size?: number }
  /**
   * 上手：籐、焼き物（提梁）、金属の弦（鉄・真鍮。肩の耳に掛ける）。
   * nodes = 竹の節の数（焼き物の竹の持ち手）、double = 弦を 2 本にする、color = 籐・金属の色
   */
  | { kind: 'top'; mat: 'rattan' | 'clay' | 'metal'; h?: number; r?: number; nodes?: number; double?: boolean; color?: number }
  | { kind: 'none' };

export interface Lid {
  /**
   * cap：口に被せる（ふつう）。inset：口の中に落とし込み、胴と面一。
   * cut：胴の上の方を切り取った蓋（截蓋）。cut の高さ（0〜1）から上が蓋になる
   */
  kind: 'cap' | 'inset' | 'cut';
  /** 蓋のふくらみの高さ。なければ急須ごとに揺らぐ */
  dome?: number;
  /** cap のはみ出し（標準 0.02） */
  over?: number;
  cut?: number;
  /** 蓋の中ほどを一段高くする（段のある蓋）。高さと、段の半径の割合 */
  step?: number;
  stepR?: number;
  /** 円錐の蓋（透かし蓋）。中心の高さ */
  cone?: number;
}

export type KnobKind =
  | 'ball'
  | 'bead'
  | 'button'
  | 'flat'
  | 'ring'
  | 'bridge'
  | 'tall'
  | 'stem'
  /** 四角い角柱 */
  | 'block'
  /** 花びらの集まり */
  | 'flower'
  /** 桃の実と葉 */
  | 'fruit'
  /** 布の結び目（印包） */
  | 'knot'
  /** 縦の小さな輪 */
  | 'loop'
  /** うずくまる獣・龍の頭（塊の組み合わせ） */
  | 'beast';
export interface Knob {
  kind: KnobKind;
  /** 大きさの倍率 */
  s?: number;
}

export interface Feet {
  /** three：三つ足（乳足）、four：四つ足（四方の角）、ring：輪の高台 */
  kind: 'three' | 'four' | 'ring';
  h: number;
}

export interface FormSpec {
  /** 胴の高さ */
  h: number;
  /** 断面 [v（0 = 底, 1 = 口）, 半径] */
  pts: readonly [number, number][];
  section?: Section;
  /** 胴を巻く細い帯（弦紋・竹の節）の高さ v */
  bands?: readonly number[];
  spout: Spout;
  handle: Handle;
  lid: Lid;
  knob: Knob;
  feet?: Feet;
  /** 口のまわりに立つ花びらの冠（僧帽壺）。n 枚、高さ h */
  crown?: { n: number; h: number };
  /** 胴の絵付け・刻銘・浮彫（名工の作） */
  paint?: readonly Paint[];
}

// よく使う断面
const MARU: FormSpec['pts'] = [[0, 0.3], [0.06, 0.36], [0.2, 0.46], [0.42, 0.52], [0.64, 0.5], [0.82, 0.42], [0.95, 0.33], [1, 0.31]];
const HIRA: FormSpec['pts'] = [[0, 0.34], [0.08, 0.42], [0.28, 0.53], [0.48, 0.56], [0.68, 0.52], [0.86, 0.42], [1, 0.32]];

const SIDE: Handle = { kind: 'side' };
const LOOP: Handle = { kind: 'loop', style: 'round' };
const CAP: Lid = { kind: 'cap' };

export const FORMS: Record<FormId, FormSpec> = {
  // ───── 常滑焼 ─────
  'tk-maru': { h: 0.5, pts: MARU, spout: { kind: 'curve' }, handle: SIDE, lid: CAP, knob: { kind: 'ball' } },
  'tk-hira': { h: 0.38, pts: HIRA, spout: { kind: 'curve', len: 0.95 }, handle: SIDE, lid: CAP, knob: { kind: 'button' } },
  'tk-tsutsu': {
    h: 0.6,
    pts: [[0, 0.36], [0.06, 0.39], [0.3, 0.41], [0.7, 0.41], [0.88, 0.39], [0.97, 0.34], [1, 0.32]],
    spout: { kind: 'curve', v: 0.3 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'button' },
  },
  'tk-hohin': {
    h: 0.3,
    pts: [[0, 0.42], [0.1, 0.5], [0.32, 0.55], [0.56, 0.56], [0.8, 0.51], [0.95, 0.45], [1, 0.43]],
    spout: { kind: 'short', v: 0.55 },
    handle: { kind: 'none' },
    lid: { kind: 'cap', dome: 0.04 },
    knob: { kind: 'button', s: 0.85 },
  },
  // 絞り出し：浅い碗に蓋。注ぎ口は縁の小さな出っ張り
  'tk-shibori': {
    h: 0.24,
    pts: [[0, 0.3], [0.1, 0.42], [0.35, 0.52], [0.65, 0.56], [0.9, 0.57], [1, 0.57]],
    spout: { kind: 'short', v: 0.78, len: 0.55, r0: 0.06, r1: 0.03 },
    handle: { kind: 'none' },
    lid: { kind: 'cap', dome: 0.035, over: 0.01 },
    knob: { kind: 'button', s: 0.8 },
  },
  'tk-kiku': {
    h: 0.46,
    pts: MARU,
    section: { kind: 'lobes', n: 16, depth: 0.06, fadeTop: true },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'button' },
  },
  // 算盤形：胴の中ほどに鋭い稜
  'tk-soroban': {
    h: 0.44,
    pts: [[0, 0.26], [0.08, 0.33], [0.3, 0.46], [0.46, 0.555], [0.5, 0.565], [0.54, 0.555], [0.7, 0.46], [0.9, 0.34], [1, 0.3]],
    spout: { kind: 'curve', v: 0.4 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ball', s: 0.9 },
  },
  'tk-ushiro': {
    h: 0.48,
    pts: [[0, 0.3], [0.08, 0.38], [0.3, 0.49], [0.52, 0.51], [0.74, 0.45], [0.9, 0.35], [1, 0.31]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: CAP,
    knob: { kind: 'bead' },
  },
  // 腰張り：低い所が張り出す
  'tk-koshibari': {
    h: 0.5,
    pts: [[0, 0.4], [0.06, 0.5], [0.2, 0.56], [0.36, 0.52], [0.6, 0.42], [0.85, 0.34], [1, 0.31]],
    spout: { kind: 'curve', v: 0.28 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ball' },
  },
  // 太鼓形：上下の縁に帯がある低い円筒
  'tk-taiko': {
    h: 0.42,
    pts: [[0, 0.44], [0.04, 0.47], [0.2, 0.51], [0.5, 0.53], [0.8, 0.51], [0.96, 0.47], [1, 0.44]],
    bands: [0.1, 0.9],
    spout: { kind: 'curve', v: 0.4 },
    handle: SIDE,
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'flat' },
  },

  // ───── 萬古焼 ─────
  'bk-hira': {
    h: 0.34,
    pts: [[0, 0.36], [0.08, 0.45], [0.3, 0.56], [0.5, 0.58], [0.7, 0.53], [0.88, 0.42], [1, 0.32]],
    spout: { kind: 'curve', len: 0.95 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ring' },
  },
  'bk-roku': {
    h: 0.44,
    pts: [[0, 0.42], [0.05, 0.47], [0.3, 0.5], [0.7, 0.5], [0.9, 0.45], [1, 0.37]],
    section: { kind: 'poly', n: 6, round: 0.08 },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: { kind: 'inset', dome: 0.035 },
    knob: { kind: 'button' },
  },
  'bk-uri': {
    h: 0.5,
    pts: [[0, 0.3], [0.08, 0.4], [0.3, 0.51], [0.52, 0.53], [0.75, 0.47], [0.92, 0.35], [1, 0.31]],
    section: { kind: 'lobes', n: 8, depth: 0.09, fadeTop: true },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'stem' },
  },
  'bk-dobin': {
    h: 0.55,
    pts: [[0, 0.34], [0.1, 0.44], [0.35, 0.52], [0.6, 0.52], [0.85, 0.42], [1, 0.3]],
    spout: { kind: 'curve', v: 0.3, len: 1.1 },
    handle: { kind: 'top', mat: 'rattan' },
    lid: CAP,
    knob: { kind: 'ball' },
  },
  'bk-kabocha': {
    h: 0.42,
    pts: [[0, 0.34], [0.08, 0.46], [0.3, 0.56], [0.55, 0.57], [0.8, 0.48], [0.95, 0.36], [1, 0.33]],
    section: { kind: 'lobes', n: 10, depth: 0.08, fadeTop: true },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'stem' },
  },

  // ───── 宜興紫砂 ─────
  'yx-nashi': {
    h: 0.55,
    pts: [[0, 0.28], [0.06, 0.33], [0.2, 0.45], [0.38, 0.49], [0.6, 0.42], [0.8, 0.3], [0.94, 0.23], [1, 0.22]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.06 },
    knob: { kind: 'tall', s: 0.8 },
  },
  // 石瓢：裾の広い台形。まっすぐな注ぎ口、三角の取っ手、橋のつまみ、三つ足
  'yx-sekihyo': {
    h: 0.5,
    pts: [[0, 0.47], [0.04, 0.52], [0.16, 0.51], [0.4, 0.44], [0.66, 0.35], [0.88, 0.27], [1, 0.25]],
    spout: { kind: 'straight', v: 0.28 },
    handle: { kind: 'loop', style: 'angle' },
    lid: { kind: 'cap', dome: 0.025 },
    knob: { kind: 'bridge' },
    feet: { kind: 'three', h: 0.035 },
  },
  // 西施：ふっくら丸く、短い注ぎ口、耳を逆さにした取っ手、口に落とし込む蓋
  'yx-seishi': {
    h: 0.46,
    pts: [[0, 0.3], [0.06, 0.39], [0.22, 0.5], [0.45, 0.54], [0.68, 0.5], [0.86, 0.4], [0.97, 0.3], [1, 0.29]],
    spout: { kind: 'short', v: 0.4, len: 1.1 },
    handle: { kind: 'loop', style: 'ear' },
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'bead' },
  },
  // 掇球：大きな球に小さな球を重ねたよう
  'yx-tekkyu': {
    h: 0.58,
    pts: [[0, 0.33], [0.08, 0.43], [0.3, 0.53], [0.5, 0.55], [0.72, 0.5], [0.9, 0.37], [1, 0.31]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.07 },
    knob: { kind: 'ball', s: 1.4 },
  },
  // 井欄：井戸の欄干。上へすぼまる筒、縁に帯
  'yx-seiran': {
    h: 0.5,
    pts: [[0, 0.44], [0.04, 0.46], [0.3, 0.43], [0.7, 0.38], [0.9, 0.35], [1, 0.34]],
    bands: [0.93],
    spout: { kind: 'straight', v: 0.3 },
    handle: { kind: 'loop', style: 'square' },
    lid: { kind: 'cap', dome: 0.015 },
    knob: { kind: 'bridge' },
  },
  // 笠帽：笠のように大きく張り出した蓋
  'yx-ryubo': {
    h: 0.4,
    pts: [[0, 0.34], [0.1, 0.44], [0.4, 0.5], [0.75, 0.45], [1, 0.36]],
    spout: { kind: 'curve', len: 0.95 },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.06, over: 0.1 },
    knob: { kind: 'bead' },
  },
  // 仿古：低く張った胴、高い蓋に平たいつまみ
  'yx-houko': {
    h: 0.45,
    pts: [[0, 0.4], [0.05, 0.47], [0.3, 0.54], [0.55, 0.55], [0.75, 0.5], [0.88, 0.4], [1, 0.3]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.075 },
    knob: { kind: 'flat', s: 1.1 },
  },
  // 水平：小ぶりで丸い
  'yx-suihei': {
    h: 0.44,
    pts: [[0, 0.26], [0.1, 0.36], [0.4, 0.44], [0.65, 0.42], [0.88, 0.32], [1, 0.26]],
    spout: { kind: 'curve', len: 0.85 },
    handle: { kind: 'loop', style: 'round', size: 0.8 },
    lid: { kind: 'cap', dome: 0.05 },
    knob: { kind: 'bead' },
  },
  // 秦権：秤の分銅。裾が広く、肩に稜
  'yx-shinken': {
    h: 0.52,
    pts: [[0, 0.46], [0.05, 0.5], [0.25, 0.5], [0.5, 0.45], [0.62, 0.4], [0.75, 0.32], [0.9, 0.27], [1, 0.25]],
    spout: { kind: 'straight', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.06 },
    knob: { kind: 'tall' },
  },
  // 徳鐘：釣鐘
  'yx-tokusho': {
    h: 0.6,
    pts: [[0, 0.44], [0.06, 0.5], [0.3, 0.48], [0.6, 0.4], [0.85, 0.32], [1, 0.28]],
    spout: { kind: 'curve', v: 0.26, len: 1.1 },
    handle: { kind: 'loop', style: 'tall' },
    lid: { kind: 'inset', dome: 0.05 },
    knob: { kind: 'bead', s: 1.2 },
  },
  // 美人肩：背が高く、なで肩。蓋は胴を切り取った截蓋
  'yx-bijin': {
    h: 0.62,
    pts: [[0, 0.34], [0.08, 0.4], [0.4, 0.46], [0.65, 0.45], [0.82, 0.38], [0.95, 0.28], [1, 0.24]],
    spout: { kind: 'curve', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'cut', cut: 0.8, dome: 0.03 },
    knob: { kind: 'bead' },
  },
  // 半月：半球。口は小さい
  'yx-hanzuki': {
    h: 0.42,
    pts: [[0, 0.5], [0.05, 0.53], [0.25, 0.51], [0.5, 0.44], [0.75, 0.32], [0.92, 0.2], [1, 0.17]],
    spout: { kind: 'straight', v: 0.25, len: 0.9, rise: 0.85 },
    handle: LOOP,
    lid: { kind: 'inset', dome: 0.04 },
    knob: { kind: 'bead' },
  },
  // 文旦：ふっくら高く、肩が平ら
  'yx-buntan': {
    h: 0.58,
    pts: [[0, 0.34], [0.1, 0.46], [0.35, 0.54], [0.6, 0.53], [0.82, 0.46], [0.95, 0.38], [1, 0.36]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: { kind: 'inset', dome: 0.04 },
    knob: { kind: 'bead', s: 1.1 },
  },
  // 思亭：背の高い梨形、高い蓋
  'yx-shitei': {
    h: 0.64,
    pts: [[0, 0.3], [0.1, 0.38], [0.35, 0.47], [0.55, 0.46], [0.75, 0.38], [0.92, 0.27], [1, 0.25]],
    spout: { kind: 'curve', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.09 },
    knob: { kind: 'tall' },
  },
  // 漢瓦：瓦のように低く広い
  'yx-kanga': {
    h: 0.36,
    pts: [[0, 0.5], [0.05, 0.55], [0.2, 0.56], [0.4, 0.5], [0.7, 0.38], [0.9, 0.27], [1, 0.23]],
    spout: { kind: 'straight', v: 0.3, len: 0.85 },
    handle: LOOP,
    lid: { kind: 'cap', dome: 0.02 },
    knob: { kind: 'bridge' },
  },
  // 龍蛋：縦長の卵
  'yx-ryutan': {
    h: 0.6,
    pts: [[0, 0.3], [0.1, 0.4], [0.35, 0.47], [0.6, 0.46], [0.8, 0.39], [0.94, 0.3], [1, 0.27]],
    spout: { kind: 'curve', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'cut', cut: 0.84, dome: 0.04 },
    knob: { kind: 'bead' },
  },
  // 一粒珠：真珠のような球
  'yx-ichiryu': {
    h: 0.62,
    pts: [[0, 0.2], [0.08, 0.35], [0.25, 0.47], [0.5, 0.5], [0.75, 0.44], [0.92, 0.3], [1, 0.24]],
    spout: { kind: 'curve', v: 0.32 },
    handle: LOOP,
    lid: { kind: 'inset', dome: 0.04 },
    knob: { kind: 'bead' },
    feet: { kind: 'ring', h: 0.03 },
  },
  // 提梁：焼き物の持ち手が上にかかる
  'yx-teiryo': {
    h: 0.5,
    pts: [[0, 0.34], [0.1, 0.44], [0.4, 0.5], [0.7, 0.46], [0.9, 0.34], [1, 0.3]],
    spout: { kind: 'curve', v: 0.3 },
    handle: { kind: 'top', mat: 'clay', h: 0.4, r: 0.034 },
    lid: CAP,
    knob: { kind: 'ball', s: 0.8 },
  },
  'yx-roppo': {
    h: 0.52,
    pts: [[0, 0.46], [0.06, 0.5], [0.5, 0.5], [0.85, 0.46], [1, 0.34]],
    section: { kind: 'poly', n: 6, round: 0 },
    spout: { kind: 'straight', v: 0.3 },
    handle: { kind: 'loop', style: 'square' },
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'flat' },
  },
  'yx-shiho': {
    h: 0.52,
    pts: [[0, 0.42], [0.05, 0.46], [0.5, 0.47], [0.85, 0.45], [1, 0.34]],
    section: { kind: 'poly', n: 4, round: 0.05 },
    spout: { kind: 'straight', v: 0.3 },
    handle: { kind: 'loop', style: 'square' },
    lid: { kind: 'inset', dome: 0.025 },
    knob: { kind: 'bridge' },
    feet: { kind: 'four', h: 0.04 },
  },
  // 乳鼎：丸い胴に三つの乳足
  'yx-nyutei': {
    h: 0.44,
    pts: [[0, 0.36], [0.1, 0.47], [0.35, 0.53], [0.6, 0.52], [0.85, 0.42], [1, 0.33]],
    spout: { kind: 'curve' },
    handle: LOOP,
    lid: CAP,
    knob: { kind: 'bead' },
    feet: { kind: 'three', h: 0.07 },
  },
  // 竹節：竹の筒。節の帯がある
  'yx-chikusetsu': {
    h: 0.54,
    pts: [[0, 0.4], [0.04, 0.42], [0.5, 0.42], [0.96, 0.42], [1, 0.4]],
    bands: [0.14, 0.55, 0.93],
    spout: { kind: 'curve', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'inset', dome: 0.03 },
    knob: { kind: 'stem' },
  },
  // 蓮子：背の高い蓮の実
  'yx-renshi': {
    h: 0.66,
    pts: [[0, 0.28], [0.12, 0.38], [0.4, 0.44], [0.65, 0.42], [0.85, 0.34], [1, 0.26]],
    spout: { kind: 'curve', v: 0.3 },
    handle: LOOP,
    lid: { kind: 'cut', cut: 0.8, dome: 0.05 },
    knob: { kind: 'bead' },
  },

  // ───── 有田焼 ─────
  'ar-maru': { h: 0.52, pts: MARU, spout: { kind: 'curve' }, handle: { kind: 'top', mat: 'rattan' }, lid: CAP, knob: { kind: 'ball' } },
  'ar-hira': { h: 0.38, pts: HIRA, spout: { kind: 'curve', len: 0.95 }, handle: SIDE, lid: CAP, knob: { kind: 'ring' } },
  'ar-hakkaku': {
    h: 0.5,
    pts: [[0, 0.38], [0.08, 0.46], [0.4, 0.52], [0.7, 0.5], [0.9, 0.4], [1, 0.33]],
    section: { kind: 'poly', n: 8, round: 0.15 },
    spout: { kind: 'curve' },
    handle: { kind: 'top', mat: 'rattan' },
    lid: CAP,
    knob: { kind: 'button' },
  },
  'ar-rinka': {
    h: 0.46,
    pts: [[0, 0.32], [0.08, 0.42], [0.3, 0.52], [0.55, 0.54], [0.8, 0.46], [1, 0.33]],
    section: { kind: 'lobes', n: 6, depth: 0.06, fadeTop: true },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ball' },
  },

  // ───── 備前焼 ─────
  'bz-hohin': {
    h: 0.34,
    pts: [[0, 0.4], [0.1, 0.48], [0.4, 0.52], [0.7, 0.52], [0.9, 0.48], [1, 0.44]],
    spout: { kind: 'short', v: 0.58 },
    handle: { kind: 'none' },
    lid: { kind: 'cap', dome: 0.03 },
    knob: { kind: 'flat', s: 0.9 },
  },
  'bz-tsutsu': {
    h: 0.64,
    pts: [[0, 0.38], [0.05, 0.41], [0.5, 0.4], [0.9, 0.38], [1, 0.34]],
    spout: { kind: 'curve', v: 0.3 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'button' },
  },
  'bz-tsubo': {
    h: 0.55,
    pts: [[0, 0.3], [0.1, 0.4], [0.35, 0.5], [0.6, 0.52], [0.85, 0.42], [1, 0.28]],
    spout: { kind: 'curve', v: 0.34 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ball' },
  },

  // ───── 京焼 ─────
  'ky-dobin': {
    h: 0.5,
    pts: [[0, 0.36], [0.1, 0.46], [0.4, 0.53], [0.7, 0.5], [0.9, 0.38], [1, 0.3]],
    spout: { kind: 'curve', v: 0.3, len: 1.15 },
    handle: { kind: 'top', mat: 'rattan' },
    lid: CAP,
    knob: { kind: 'ball' },
  },
  'ky-kiku': {
    h: 0.46,
    pts: MARU,
    section: { kind: 'lobes', n: 12, depth: 0.07, fadeTop: true },
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'button' },
  },
  'ky-tama': {
    h: 0.56,
    pts: [[0, 0.22], [0.08, 0.36], [0.25, 0.47], [0.5, 0.5], [0.75, 0.44], [0.92, 0.32], [1, 0.27]],
    spout: { kind: 'curve', v: 0.32 },
    handle: SIDE,
    lid: { kind: 'inset', dome: 0.04 },
    knob: { kind: 'ball', s: 0.9 },
    feet: { kind: 'ring', h: 0.03 },
  },

  // ───── 九谷焼 ─────
  'kt-maru': {
    h: 0.48,
    pts: [[0, 0.32], [0.06, 0.38], [0.2, 0.47], [0.42, 0.53], [0.64, 0.51], [0.82, 0.43], [0.95, 0.34], [1, 0.32]],
    spout: { kind: 'curve' },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'ball' },
  },
  // 富士形：裾の広い円錐
  'kt-fuji': {
    h: 0.55,
    pts: [[0, 0.5], [0.05, 0.53], [0.3, 0.47], [0.6, 0.37], [0.85, 0.29], [1, 0.26]],
    spout: { kind: 'curve', v: 0.25 },
    handle: SIDE,
    lid: CAP,
    knob: { kind: 'tall' },
  },
  ...MASTER_FORMS,
};
