// 遊びの数の正本。ブラウザ（遊び）と Worker（ランキングの検算）が同じ値を使う。
// 意味と決めた理由は docs/product/game.md。ここを変えたら docs の表も直す

/** 1 回の遊びの長さ */
export const ROUND_MS = 60_000;

/** 判定してから次の急須を判定できるまでの最短（入ってくる動きの長さ）。検算でもこの値で確かめる */
export const ENTER_MS = 170;
export const RUSH_ENTER_MS = 60;

/** 1 回で判定できる急須の上限（検算用。60 秒をすべてラッシュの速さで割っても届かない数） */
export const MAX_ACTIONS = 1000;

export type GradeId = 'defect' | 'nami' | 'ryo' | 'ippin' | 'meihin' | 'kokuho';

export interface Grade {
  id: GradeId;
  name: string;
  /** 出る重み（合計 100） */
  weight: number;
  /** 鑑定額の幅（円）。不良は 0 */
  min: number;
  max: number;
}

export const GRADES: readonly Grade[] = [
  { id: 'defect', name: '不良品', weight: 44, min: 0, max: 0 },
  { id: 'nami', name: '並品', weight: 36, min: 1_000, max: 3_000 },
  { id: 'ryo', name: '良品', weight: 14, min: 5_000, max: 12_000 },
  { id: 'ippin', name: '逸品', weight: 5, min: 30_000, max: 60_000 },
  { id: 'meihin', name: '名品', weight: 0.9, min: 150_000, max: 300_000 },
  { id: 'kokuho', name: '国宝級', weight: 0.1, min: 1_000_000, max: 1_000_000 },
];

export const GRADE_BY_ID = Object.fromEntries(GRADES.map((g) => [g.id, g])) as Record<GradeId, Grade>;

/** 不良品を割ったときの「割り賞」（コンボの倍率がかかる） */
export const SMASH_REWARD = 2_000;
/** 不良品を出荷してしまったときのクレーム（倍率はかからない） */
export const CLAIM_PENALTY = 20_000;
/**
 * 良品を割ってしまったときの「もったいない」（倍率はかからない）。
 * これがないと、何も見ずに「割る」を連打するのがいちばん稼げてしまう（2026-12-06 に確かめた。docs/devlog）
 */
export const WASTE_PENALTY = 5_000;

/** コンボ（続けて正しく判定した数）→ 倍率 */
export const COMBO_STEPS: readonly { at: number; mul: number }[] = [
  { at: 0, mul: 1 },
  { at: 5, mul: 1.5 },
  { at: 10, mul: 2 },
  { at: 20, mul: 3 },
];

export function comboMultiplier(combo: number): number {
  let mul = 1;
  for (const s of COMBO_STEPS) if (combo >= s.at) mul = s.mul;
  return mul;
}

export type DefectId = 'hibi' | 'futa' | 'yugami' | 'kake' | 'mizukire' | 'dashi';

export interface DefectRule {
  id: DefectId;
  name: string;
  weight: number;
  /** 見た目に出る確率 */
  visible: number;
  /** 叩いて鈍い音がする確率 */
  dull: number;
}

/**
 * 不良の種類と、手がかりの出やすさ。見た目にも音にも出ない不良がある（運）。
 * 水切れ・水の出の不良は、見た目にも音にも出ず、注いだときだけ分かる（2026-12-07 オーナー決定）
 */
export const DEFECTS: readonly DefectRule[] = [
  { id: 'hibi', name: 'ひび', weight: 32, visible: 0.45, dull: 0.9 },
  // 蓋の傾きが見えるのは 4 割。見えなくても、注ぎながら蓋の穴を押さえると水が止まらないので分かる（2026-12-07）
  { id: 'futa', name: '蓋の合わせ不良', weight: 16, visible: 0.4, dull: 0.25 },
  { id: 'yugami', name: '胴の歪み', weight: 16, visible: 0.7, dull: 0.2 },
  { id: 'kake', name: '注ぎ口の欠け', weight: 16, visible: 0.8, dull: 0.15 },
  { id: 'mizukire', name: '水切れ不良', weight: 10, visible: 0, dull: 0.06 },
  { id: 'dashi', name: '水の出の乱れ', weight: 10, visible: 0, dull: 0.06 },
];

/**
 * 注いだときの手がかりの強さ（0〜1）。
 * drip：注ぎ終わりに注ぎ口を伝って垂れる雫。stream：水の筋の乱れ（二股・ねじれ・途切れ）
 */
export const POUR = {
  /** 不良（水切れ不良・水の出の乱れ）の強さの幅 */
  defect: [0.55, 1] as const,
  /** 注ぎ口の欠けは、水の筋も少し乱れる（欠けが見えなくても、注げば分かることがある） */
  kakeStream: [0.4, 0.75] as const,
  /** 良い急須でも、雫が 1 滴垂れる・筋が少し揺れる確率と強さ（まぎらわしさ） */
  goodDrip: 0.08,
  goodStream: 0.08,
  goodRange: [0.1, 0.28] as const,
};

/**
 * 蓋の穴を押さえたときの水の止まり方（leak：0 = ピタッと止まる、1 = 止まらずに漏れ続ける）。
 * 蓋の合わせ不良は、すき間から空気が入るので止まらない（2026-12-07 オーナー決定）
 */
export const SEAL = {
  /** 蓋の合わせ不良の漏れの強さ */
  defect: [0.45, 1] as const,
  /** 良い急須でも、止まるまで少しかかる確率と強さ（まぎらわしさ。止まりはする） */
  goodSlow: 0.06,
  goodRange: [0.1, 0.25] as const,
};

/** 水の筋が特に細くまっすぐで、金色にきらめく確率（良い品の気配。注いだときだけ見える） */
export const FINE_STREAM: Record<GradeId, number> = {
  defect: 0,
  nami: 0,
  ryo: 0.03,
  ippin: 0.35,
  meihin: 0.9,
  kokuho: 1,
};

/** 良い急須でも鈍い音がする確率（まぎらわしさ） */
export const GOOD_DULL = 0.06;
/** 窯変（焼きむら）の模様が出る確率。不良ではない。まぎらわしさ */
export const KILN_SPOTS = 0.18;
/** きらめき（良い品の気配）が出る確率 */
export const SPARKLE: Record<GradeId, number> = {
  defect: 0.02,
  nami: 0.02,
  ryo: 0.06,
  ippin: 0.3,
  meihin: 0.6,
  kokuho: 0.85,
};

/** 割り放題（B品の山）：最初の何個目から、何個おきに、何個続くか */
export const RUSH = {
  firstAfter: [10, 14] as const,
  gap: [14, 20] as const,
  length: [10, 14] as const,
};
