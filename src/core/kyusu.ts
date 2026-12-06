// 急須の生成。種と順番だけで、出てくる急須（産地・等級・不良・手がかり・形・色）が決まる
import { createRng } from './rng';
import {
  DEFECTS,
  FINE_STREAM,
  GOOD_DULL,
  GRADES,
  GRADE_BY_ID,
  KILN_SPOTS,
  MAX_ACTIONS,
  POUR,
  SEAL,
  RUSH,
  SPARKLE,
  type DefectId,
  type GradeId,
} from './rules';

export type KilnId = 'tokoname' | 'banko' | 'yixing' | 'arita' | 'bizen';
export type HandleType = 'side' | 'back' | 'top';
export type ShapeId = 'maru' | 'hira' | 'tsutsu' | 'nashi';
export type PatternId = 'plain' | 'sometsuke' | 'goma' | 'hidasuki' | 'kanna' | 'tsuru';
export type KnobId = 'ball' | 'button' | 'ring';

export interface Kiln {
  id: KilnId;
  name: string;
  /** 土・釉の呼び名（札に出す） */
  clays: readonly { name: string; color: number; weight: number }[];
  handles: readonly { type: HandleType; weight: number }[];
  shapes: readonly { id: ShapeId; weight: number }[];
  patterns: readonly { id: PatternId; weight: number }[];
  /** 0 = 焼き締め（つやなし）、1 = 磁器の釉（よく光る） */
  gloss: number;
  weight: number;
}

export const KILNS: readonly Kiln[] = [
  {
    id: 'tokoname',
    name: '常滑焼',
    clays: [
      { name: '朱泥', color: 0xb4532c, weight: 6 },
      { name: '黒泥', color: 0x2e2724, weight: 2 },
      { name: '藻掛け', color: 0x9a4a2c, weight: 1 },
    ],
    handles: [
      { type: 'side', weight: 8 },
      { type: 'back', weight: 2 },
    ],
    shapes: [
      { id: 'maru', weight: 4 },
      { id: 'hira', weight: 3 },
      { id: 'tsutsu', weight: 1 },
    ],
    patterns: [
      { id: 'plain', weight: 6 },
      { id: 'kanna', weight: 2 },
    ],
    gloss: 0.25,
    weight: 1,
  },
  {
    id: 'banko',
    name: '萬古焼',
    clays: [
      { name: '紫泥', color: 0x5b3a31, weight: 6 },
      { name: '黒泥', color: 0x332a27, weight: 2 },
    ],
    handles: [{ type: 'side', weight: 1 }],
    shapes: [
      { id: 'maru', weight: 3 },
      { id: 'hira', weight: 3 },
    ],
    patterns: [
      { id: 'plain', weight: 5 },
      { id: 'tsuru', weight: 2 },
    ],
    gloss: 0.3,
    weight: 1,
  },
  {
    id: 'yixing',
    name: '宜興紫砂',
    clays: [
      { name: '紫泥', color: 0x6a3a2b, weight: 5 },
      { name: '朱泥', color: 0xa2462a, weight: 3 },
      { name: '段泥', color: 0xb99a68, weight: 2 },
    ],
    handles: [{ type: 'back', weight: 1 }],
    shapes: [
      { id: 'maru', weight: 3 },
      { id: 'nashi', weight: 3 },
      { id: 'tsutsu', weight: 1 },
    ],
    patterns: [{ id: 'plain', weight: 1 }],
    gloss: 0.35,
    weight: 1,
  },
  {
    id: 'arita',
    name: '有田焼',
    clays: [
      { name: '白磁', color: 0xf1efe8, weight: 3 },
      { name: '青磁', color: 0x9fbcae, weight: 1 },
    ],
    handles: [
      { type: 'top', weight: 5 },
      { type: 'side', weight: 3 },
    ],
    shapes: [
      { id: 'maru', weight: 3 },
      { id: 'nashi', weight: 1 },
      { id: 'hira', weight: 1 },
    ],
    patterns: [
      { id: 'sometsuke', weight: 4 },
      { id: 'plain', weight: 1 },
    ],
    gloss: 1,
    weight: 1,
  },
  {
    id: 'bizen',
    name: '備前焼',
    clays: [
      { name: '焼き締め', color: 0x5a3a26, weight: 5 },
      { name: '緋襷', color: 0xc8a27a, weight: 2 },
    ],
    handles: [
      { type: 'side', weight: 3 },
      { type: 'back', weight: 1 },
    ],
    shapes: [
      { id: 'maru', weight: 2 },
      { id: 'tsutsu', weight: 2 },
      { id: 'hira', weight: 1 },
    ],
    patterns: [
      { id: 'goma', weight: 3 },
      { id: 'hidasuki', weight: 1 },
      { id: 'plain', weight: 1 },
    ],
    gloss: 0.1,
    weight: 1,
  },
];

const KILN_BY_ID = Object.fromEntries(KILNS.map((k) => [k.id, k])) as Record<KilnId, Kiln>;
export const kilnById = (id: KilnId): Kiln => KILN_BY_ID[id];

export const SHAPE_NAME: Record<ShapeId, string> = { maru: '丸形', hira: '平形', tsutsu: '筒形', nashi: '梨形' };
export const HANDLE_NAME: Record<HandleType, string> = { side: '横手', back: '後手', top: '上手' };

/** 良い品につく銘（ゲームの中の架空の名前） */
const MEI = [
  '春霞', '月影', '松風', '夕凪', '初雪', '朧', '鶴鳴', '山桜', '秋水', '千鳥',
  '雪月', '玉響', '蛍火', '星霜', '若葉', '時雨', '白露', '花筏', '残照', '暁',
] as const;

export interface KyusuLook {
  shape: ShapeId;
  handle: HandleType;
  knob: KnobId;
  pattern: PatternId;
  /** 色（0xRRGGBB） */
  color: number;
  /** 0〜1 のつや */
  gloss: number;
  /** 胴の幅・高さ（1 が標準） */
  width: number;
  height: number;
  spoutLength: number;
  /** 見た目の揺らぎの種（模様の位置など） */
  detailSeed: number;
}

export interface KyusuCues {
  /** ひびの線が見える */
  crack: boolean;
  /** 蓋の傾き（度）。0 なら正しく座っている */
  lidTilt: number;
  /** 胴の歪みの大きさ。0 ならまっすぐ */
  warp: number;
  /** 注ぎ口の先が欠けて見える */
  chip: boolean;
  /** 叩いたときに鈍い音がする */
  dull: boolean;
  /** 窯変（焼きむら）の模様。不良ではない */
  spots: boolean;
  /** きらめき（良い品の気配） */
  sparkle: boolean;
  /** 注ぎ終わりの雫の垂れ方（0 = すっと切れる、1 = 注ぎ口を伝ってぽたぽた垂れる） */
  drip: number;
  /** 水の筋の乱れ（0 = まっすぐ 1 本、1 = 大きく乱れる） */
  stream: number;
  /** 乱れ方：二股に割れる・ねじれる・ごぼごぼ途切れる */
  streamKind: StreamKind;
  /** 水の筋が特に細くまっすぐで、きらめく（良い品の気配） */
  fineStream: boolean;
  /** 注ぎながら蓋の穴を押さえたときの漏れ（0 = ピタッと止まる、0.3 未満 = 少し遅れて止まる、それ以上 = 止まらない） */
  leak: number;
}

export type StreamKind = 'split' | 'twist' | 'sputter';
const STREAM_KINDS: readonly StreamKind[] = ['split', 'twist', 'sputter'];

// 割り放題は「見れば分かる」不良だけにする
const VISIBLE_DEFECTS = DEFECTS.filter((d) => d.visible > 0);

export interface Kyusu {
  index: number;
  /** 割り放題（B品の山）の 1 個 */
  rush: boolean;
  kiln: KilnId;
  clayName: string;
  grade: GradeId;
  /** 鑑定額（円）。不良品は 0 */
  value: number;
  defect: DefectId | null;
  cues: KyusuCues;
  look: KyusuLook;
  /** 銘（逸品以上だけ） */
  mei: string | null;
}

/** 札に出す呼び名。例：常滑焼 朱泥 横手急須 */
export function kyusuLabel(k: Kyusu): string {
  return `${kilnById(k.kiln).name} ${k.clayName} ${HANDLE_NAME[k.look.handle]}急須`;
}

// 割り放題の位置は、種ごとに一度だけ計算して覚えておく
const rushCache = new Map<string, Uint8Array>();

function rushMask(seed: string): Uint8Array {
  const hit = rushCache.get(seed);
  if (hit) return hit;
  const mask = new Uint8Array(MAX_ACTIONS + 1);
  const rng = createRng(`${seed}:rush`);
  let i = rng.int(RUSH.firstAfter[0], RUSH.firstAfter[1]);
  while (i < mask.length) {
    const len = rng.int(RUSH.length[0], RUSH.length[1]);
    for (let j = i; j < Math.min(mask.length, i + len); j++) mask[j] = 1;
    i += len + rng.int(RUSH.gap[0], RUSH.gap[1]);
  }
  if (rushCache.size > 32) rushCache.clear();
  rushCache.set(seed, mask);
  return mask;
}

export function isRush(seed: string, index: number): boolean {
  return rushMask(seed)[index] === 1;
}

/** 割り放題が始まる位置か（演出のため） */
export function isRushStart(seed: string, index: number): boolean {
  return isRush(seed, index) && (index === 0 || !isRush(seed, index - 1));
}

const jitter = (color: number, rng: ReturnType<typeof createRng>, amount: number): number => {
  const ch = (shift: number) => {
    const v = (color >> shift) & 0xff;
    const f = 1 + rng.range(-amount, amount);
    return Math.max(0, Math.min(255, Math.round(v * f)));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/** seed の index 番目の急須 */
export function kyusuAt(seed: string, index: number): Kyusu {
  const rng = createRng(`${seed}:${index}`);
  const rush = isRush(seed, index);

  const kiln = rng.weighted(KILNS);
  const clay = rng.weighted(kiln.clays);
  const handle = rng.weighted(kiln.handles).type;
  const shape = rng.weighted(kiln.shapes).id;
  const pattern = rng.weighted(kiln.patterns).id;

  const grade = rush ? GRADE_BY_ID.defect : rng.weighted(GRADES);
  const value = grade.max > 0 ? Math.round(rng.range(grade.min, grade.max) / 100) * 100 : 0;

  let defect: DefectId | null = null;
  const cues: KyusuCues = {
    crack: false,
    lidTilt: 0,
    warp: 0,
    chip: false,
    dull: false,
    spots: false,
    sparkle: false,
    drip: 0,
    stream: 0,
    streamKind: 'split',
    fineStream: false,
    leak: 0,
  };
  if (grade.id === 'defect') {
    const rule = rng.weighted(rush ? VISIBLE_DEFECTS : DEFECTS);
    defect = rule.id;
    const visible = rng.chance(rule.visible) || rush;
    cues.dull = rng.chance(rule.dull);
    if (visible) {
      if (rule.id === 'hibi') cues.crack = true;
      if (rule.id === 'futa') cues.lidTilt = rng.range(7, 12) * (rng.chance(0.5) ? 1 : -1);
      if (rule.id === 'yugami') cues.warp = rng.range(0.1, 0.16);
      if (rule.id === 'kake') cues.chip = true;
    }
  } else {
    cues.dull = rng.chance(GOOD_DULL);
  }
  cues.spots = rng.chance(KILN_SPOTS);
  cues.sparkle = !rush && rng.chance(SPARKLE[grade.id]);

  const knob: KnobId = rng.pick(['ball', 'button', 'ring'] as const);
  const look: KyusuLook = {
    shape,
    handle,
    knob,
    pattern,
    color: jitter(clay.color, rng, 0.08),
    gloss: kiln.gloss,
    width: rng.range(0.92, 1.08),
    height: rng.range(0.9, 1.1),
    spoutLength: rng.range(0.9, 1.15),
    detailSeed: rng.int(0, 0x7fffffff),
  };

  const mei = grade.id === 'ippin' || grade.id === 'meihin' || grade.id === 'kokuho' ? rng.pick(MEI) : null;

  // 注いだときの手がかり（ほかの手がかりのあとに引く。形や色の出方を変えないため）
  cues.streamKind = rng.pick(STREAM_KINDS);
  const goodRange = () => rng.range(POUR.goodRange[0], POUR.goodRange[1]);
  if (defect === 'mizukire') cues.drip = rng.range(POUR.defect[0], POUR.defect[1]);
  else if (rng.chance(POUR.goodDrip)) cues.drip = goodRange();
  cues.fineStream = rng.chance(FINE_STREAM[grade.id]);
  if (defect === 'dashi') cues.stream = rng.range(POUR.defect[0], POUR.defect[1]);
  else if (defect === 'kake') {
    cues.stream = rng.range(POUR.kakeStream[0], POUR.kakeStream[1]);
    cues.streamKind = 'split';
  } else if (!cues.fineStream && rng.chance(POUR.goodStream)) cues.stream = goodRange();
  // 蓋の穴を押さえたときの止まり方
  if (defect === 'futa') cues.leak = rng.range(SEAL.defect[0], SEAL.defect[1]);
  else if (rng.chance(SEAL.goodSlow)) cues.leak = rng.range(SEAL.goodRange[0], SEAL.goodRange[1]);

  return { index, rush, kiln: kiln.id, clayName: clay.name, grade: grade.id, value, defect, cues, look, mei };
}
