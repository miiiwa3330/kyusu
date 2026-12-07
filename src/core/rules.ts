// 遊びの数の正本。ブラウザ（遊び）と Worker（ランキングの検算）が同じ値を使う。
// 意味と決めた理由は docs/product/game.md。ここを変えたら docs の表も直す

/** 1 回の遊びの長さ */
export const ROUND_MS = 30_000;

/** 判定してから次の急須を判定できるまでの最短（入ってくる動きの長さ）。検算でもこの値で確かめる */
export const ENTER_MS = 170;
export const RUSH_ENTER_MS = 60;

/** 1 回で判定できる急須の上限（検算用。30 秒をすべてラッシュの速さで割っても届かない数） */
export const MAX_ACTIONS = 1000;

export type GradeId =
  | 'defect'
  | 'nami'
  | 'ryo'
  | 'jouhin'
  | 'ippin'
  | 'meihin'
  | 'zeppin'
  | 'kokuho'
  | 'maboroshi';

export interface Grade {
  id: GradeId;
  name: string;
  /** 出る重み（合計 100） */
  weight: number;
  /** 鑑定額の幅（円）。不良は 0 */
  min: number;
  max: number;
}

/**
 * 等級。上の等級ほど「出やすさ × 額」がおおむね同じかそれ以上になるようにし、
 * 引いた人がランキングの上に来る（運の柱。2026-12-07 オーナー決定「ほどよく当たる」）
 */
export const GRADES: readonly Grade[] = [
  { id: 'defect', name: '不良品', weight: 44, min: 0, max: 0 },
  { id: 'nami', name: '並品', weight: 32.005, min: 1_000, max: 3_000 },
  { id: 'ryo', name: '良品', weight: 15, min: 5_000, max: 12_000 },
  { id: 'jouhin', name: '上品', weight: 6, min: 15_000, max: 30_000 },
  { id: 'ippin', name: '逸品', weight: 2.2, min: 40_000, max: 80_000 },
  { id: 'meihin', name: '名品', weight: 0.6, min: 150_000, max: 300_000 },
  { id: 'zeppin', name: '絶品', weight: 0.15, min: 600_000, max: 1_200_000 },
  { id: 'kokuho', name: '国宝級', weight: 0.04, min: 5_000_000, max: 10_000_000 },
  { id: 'maboroshi', name: '幻', weight: 0.005, min: 100_000_000, max: 100_000_000 },
];

/** 等級の高さ（不良品 = 0 … 幻 = 8）。演出の強さを決める */
export const GRADE_RANK = Object.fromEntries(GRADES.map((g, i) => [g.id, i])) as Record<GradeId, number>;

/** 等級が target 以上か */
export const gradeAtLeast = (id: GradeId, target: GradeId): boolean => GRADE_RANK[id] >= GRADE_RANK[target];

/**
 * 出荷して大当たり（絶品以上）を引いたとき、演出のあいだ遊びの時計を止める長さ（ms）。
 * 止めている間は判定できないので、検算（記録の時刻は遊びの時計）には影響しない（2026-12-07 オーナー決定）
 */
export const REVEAL_FREEZE_MS: Partial<Record<GradeId, number>> = {
  zeppin: 3_000,
  kokuho: 4_500,
  maboroshi: 6_500,
};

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

export type DefectId = 'hibi' | 'futa' | 'yugami' | 'kake' | 'yogore' | 'mizukire' | 'dashi';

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
  // 汚れ：胴の片側に、縁のくっきりした釉や土のはね・黒い点・こすれ跡。表面だけなので音は良品と同じ
  // （2026-12-07 オーナー決定。見える確率 0.85 は AI の仮）
  { id: 'yogore', name: '汚れ', weight: 16, visible: 0.85, dull: 0.06 },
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
};

/**
 * 蓋の穴を押さえたときの水の止まり方（leak：0 = ピタッと止まる、1 = 止まらずに漏れ続ける）。
 * 蓋の合わせ不良は、すき間から空気が入るので止まらない（2026-12-07 オーナー決定）
 */
export const SEAL = {
  /** 蓋の合わせ不良の漏れの強さ */
  defect: [0.45, 1] as const,
};

/**
 * 良いところの段階（0 = ふつう、1〜10 = 良さの段階。10 がいちばん良い）。
 * 等級ごとに、段階 1〜10 が出る確率（%）を並べる。残りは 0（ふつう）。
 * 3 つとも 2026-12-07 オーナー決定で 10 段階にした（はじめは 5 段階）。確率は AI の仮（docs/product/game.md「良いところ」）
 */
export const GOOD_LEVELS = 10;
export type LevelOdds = readonly number[];

/** 見た目のきらめき（胴のまわりの光。上の段階は後光・光の柱まで出る） */
export const SPARKLE_ODDS: Record<GradeId, LevelOdds> = {
  defect: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  nami: [5, 2, 0, 0, 0, 0, 0, 0, 0, 0],
  ryo: [8, 5, 2, 0, 0, 0, 0, 0, 0, 0],
  jouhin: [10, 10, 6, 3, 1, 0, 0, 0, 0, 0],
  ippin: [5, 10, 15, 15, 8, 3, 1, 0, 0, 0],
  meihin: [0, 3, 7, 12, 20, 20, 12, 5, 1, 0],
  zeppin: [0, 0, 0, 5, 10, 20, 25, 20, 10, 2],
  kokuho: [0, 0, 0, 0, 0, 5, 15, 30, 30, 20],
  maboroshi: [0, 0, 0, 0, 0, 0, 0, 0, 0, 100],
};

/** 叩いた音の響き（長く澄んで残るほど上。上の段階は鐘のような和音になる）。鈍い音の急須は 0 */
export const RING_ODDS: Record<GradeId, LevelOdds> = {
  defect: [5, 1, 0, 0, 0, 0, 0, 0, 0, 0],
  nami: [15, 5, 1, 0, 0, 0, 0, 0, 0, 0],
  ryo: [18, 12, 5, 2, 0, 0, 0, 0, 0, 0],
  jouhin: [12, 15, 12, 6, 2, 0, 0, 0, 0, 0],
  ippin: [5, 10, 15, 18, 15, 8, 3, 1, 0, 0],
  meihin: [0, 3, 7, 12, 18, 20, 15, 8, 2, 0],
  zeppin: [0, 0, 0, 3, 8, 15, 25, 25, 15, 4],
  kokuho: [0, 0, 0, 0, 0, 5, 10, 25, 35, 25],
  maboroshi: [0, 0, 0, 0, 0, 0, 0, 0, 0, 100],
};

/** 注いだ水の筋の美しさ（細く・金色に・虹色に光るほど上）。筋の乱れる不良（水の出・欠け）は 0 */
export const FLOW_ODDS: Record<GradeId, LevelOdds> = {
  defect: [3, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  nami: [6, 3, 1, 0, 0, 0, 0, 0, 0, 0],
  ryo: [10, 8, 4, 1, 0, 0, 0, 0, 0, 0],
  jouhin: [10, 12, 10, 6, 2, 0, 0, 0, 0, 0],
  ippin: [4, 8, 14, 16, 14, 8, 3, 1, 0, 0],
  meihin: [0, 0, 4, 8, 15, 22, 22, 15, 6, 1],
  zeppin: [0, 0, 0, 0, 5, 12, 25, 28, 20, 5],
  kokuho: [0, 0, 0, 0, 0, 0, 10, 25, 35, 30],
  maboroshi: [0, 0, 0, 0, 0, 0, 0, 0, 0, 100],
};

/** 割り放題（B品の山）：最初の何個目から、何個おきに、何個続くか */
export const RUSH = {
  firstAfter: [10, 14] as const,
  gap: [14, 20] as const,
  length: [10, 14] as const,
};
