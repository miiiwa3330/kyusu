// 急須の生成。種と順番だけで、出てくる急須（産地・等級・不良・手がかり・形・色）が決まる
import { createRng } from './rng';
import { KINDS, kindById, type KindFormId, type KyusuKind } from './kinds';
import {
  DEFECTS,
  GRADES,
  GRADE_BY_ID,
  gradeAtLeast,
  MAX_ACTIONS,
  POUR,
  SEAL,
  RUSH,
  SPARKLE_ODDS,
  RING_ODDS,
  FLOW_ODDS,
  type LevelOdds,
  type DefectId,
  type GradeId,
} from './rules';

export type KilnId = 'tokoname' | 'banko' | 'yixing' | 'arita' | 'bizen' | 'kyo' | 'kutani';
export type PatternId = 'plain' | 'sometsuke' | 'goma' | 'hidasuki' | 'kanna' | 'tsuru' | 'akae' | 'gosai';
/** 急須の形（断面・注ぎ口・取っ手・蓋・つまみ・足をまとめたもの）。中身は src/render/forms.ts */
/** 急須の形の id：ふつうの型か、名工の作 */
export type FormId = KindFormId | MasterworkId;

export interface Kiln {
  id: KilnId;
  name: string;
  /** 土・釉の呼び名（札に出す） */
  clays: readonly { name: string; color: number; weight: number }[];
  /** 型が模様を決めていないときに出る模様 */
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
    patterns: [
      { id: 'goma', weight: 3 },
      { id: 'hidasuki', weight: 1 },
      { id: 'plain', weight: 1 },
    ],
    gloss: 0.1,
    weight: 1,
  },
  {
    id: 'kyo',
    name: '京焼',
    clays: [
      { name: '白磁', color: 0xf0ece2, weight: 3 },
      { name: '青磁', color: 0x9cc0b0, weight: 1 },
    ],
    patterns: [
      { id: 'akae', weight: 2 },
      { id: 'sometsuke', weight: 2 },
      { id: 'plain', weight: 1 },
    ],
    gloss: 1,
    weight: 0.8,
  },
  {
    id: 'kutani',
    name: '九谷焼',
    clays: [{ name: '色絵', color: 0xf2eee4, weight: 1 }],
    patterns: [{ id: 'gosai', weight: 1 }],
    gloss: 1,
    weight: 0.6,
  },
];

/** 磁器（叩くと高く澄んだ音・内側が白い） */
export const isPorcelain = (kiln: KilnId): boolean => kiln === 'arita' || kiln === 'kyo' || kiln === 'kutani';

/**
 * 実在の名工の作（2026-12-08 オーナー決定：逸品以上はすべて実在の作で、形は本物に合わせる。著作権の切れた作だけ）。
 * 不良品には使わない。等級ごとに 1 つ選ぶ。額はゲームの中の値で、実際の評価額ではない。
 * 所蔵先・参考にした写真の出どころは docs/tech/credits.md「名工の作」
 */
/** 名工の作の id。形（render/forms の FORMS）も同じ id で引く */
export const MASTER_IDS = [
  'shidabin-guaneng',
  'shaodaheng-duozhi',
  'shidabin-sengmao',
  'chenmingyuan-songduan',
  'mansheng-hehuan',
  'shaodaheng-yuhualong',
  'mokubei-araiso',
  'huimengchen-li',
  'shidabin-yulan',
  'shidabin-yinbao',
  'xuyouquan-hudun',
  'chenmingyuan-xubian',
  'chenmingyuan-fanggu',
  'pengnian-ziye',
  'mansheng-banwa',
  'shaodaheng-sushen',
  'mokubei-koi',
  'ninnami-iroe',
  'limaolin-juhua',
  'yangfengnian-fengjuan',
  'yangfengnian-meiduan',
  'mansheng-suzhou',
  'pengnian-yanqiao',
  'huangyulin-sifang',
  'huangyulin-yuhualong',
  'chenhanwen-shanshui',
  'mokubei-fukubori',
  'mokubei-seiji',
  'shuhei-kacho',
  'rengetsu-cha',
  'koryo-rengetsu',
  'jozan-1',
  'yanglvqian-shanshui',
  'jiangdelin-hanbian',
  'shaoyuting-liufang',
  'chengshouzhen-duoqiu',
  'chengshouzhen-qunjiao',
  'yosobei-sansui',
  'rengetsu-shiro',
  'seifu3-gion',
  'seifu3-matsu',
  'seifu3-kikumon',
  'seifu3-kaido',
  'seifu3-hohin',
  'seifu3-kiku',
  'seifu3-nyoi',
  'seifu3-ran',
  'seifu3-sansui',
  'seifu4-take',
  'seifu4-yamazakura',
] as const;
export type MasterworkId = (typeof MASTER_IDS)[number];

export interface Masterwork {
  id: MasterworkId;
  /** 作者（明・清初の名工は「伝」を付ける） */
  maker: string;
  /** 作品の呼び名 */
  title: string;
  kiln: KilnId;
  /** 土・釉の名と色。台の照明で明るく見えるので、写真の色より暗めに置いて、台の上で写真に近く見えるようにした */
  clay: { name: string; color: number };
  /** つや（0〜1）。産地のつやではなく、作の写真に合わせる */
  gloss: number;
  /** この作品が出る等級 */
  grade: GradeId;
}

// 形と絵付けは render/master-forms.ts（1 点ずつ、所蔵先の写真に合わせて作った）
export const MASTERWORKS: readonly Masterwork[] = [
  // 幻
  { id: 'shidabin-guaneng', maker: '伝 時大彬', title: '瓜棱壺', kiln: 'yixing', clay: { name: '段泥', color: 0x3a2c20 }, gloss: 0.25, grade: 'maboroshi' },
  { id: 'shaodaheng-duozhi', maker: '邵大亨', title: '掇只壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x311e14 }, gloss: 0.35, grade: 'maboroshi' },
  // 国宝級
  { id: 'shidabin-sengmao', maker: '伝 時大彬', title: '蓮弁僧帽壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x281915 }, gloss: 0.25, grade: 'kokuho' },
  { id: 'chenmingyuan-songduan', maker: '伝 陳鳴遠', title: '松段壺', kiln: 'yixing', clay: { name: '段泥', color: 0x2e2620 }, gloss: 0.15, grade: 'kokuho' },
  { id: 'mansheng-hehuan', maker: '陳曼生・楊彭年', title: '合歓壺', kiln: 'yixing', clay: { name: '烏泥', color: 0x2e2c2a }, gloss: 0.3, grade: 'kokuho' },
  { id: 'shaodaheng-yuhualong', maker: '邵大亨', title: '魚化龍壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x2f1b14 }, gloss: 0.35, grade: 'kokuho' },
  { id: 'mokubei-araiso', maker: '青木木米', title: '黄釉 荒磯 急須', kiln: 'kyo', clay: { name: '黄釉', color: 0xa87a0c }, gloss: 1, grade: 'kokuho' },
  { id: 'huimengchen-li', maker: '伝 惠孟臣', title: '梨形 孟臣壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x34252f }, gloss: 0.3, grade: 'kokuho' },
  // 絶品
  { id: 'shidabin-yulan', maker: '伝 時大彬', title: '玉蘭花六弁壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x301e18 }, gloss: 0.25, grade: 'zeppin' },
  { id: 'shidabin-yinbao', maker: '伝 時大彬', title: '印包方壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x2e1a16 }, gloss: 0.25, grade: 'zeppin' },
  { id: 'xuyouquan-hudun', maker: '伝 徐友泉', title: '仿古虎錞壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x301e19 }, gloss: 0.25, grade: 'zeppin' },
  { id: 'chenmingyuan-xubian', maker: '伝 陳鳴遠', title: '虚扁壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x2a1f1a }, gloss: 0.25, grade: 'zeppin' },
  { id: 'chenmingyuan-fanggu', maker: '伝 陳鳴遠', title: '仿鼓壺', kiln: 'yixing', clay: { name: '紅泥', color: 0x3e2216 }, gloss: 0.35, grade: 'zeppin' },
  { id: 'pengnian-ziye', maker: '楊彭年・瞿子冶', title: '刻竹 石瓢壺', kiln: 'yixing', clay: { name: '紅泥', color: 0x4e3028 }, gloss: 0.25, grade: 'zeppin' },
  { id: 'mansheng-banwa', maker: '陳鴻寿・楊彭年', title: '半瓦壺', kiln: 'yixing', clay: { name: '段泥', color: 0x5a3c26 }, gloss: 0.25, grade: 'zeppin' },
  { id: 'shaodaheng-sushen', maker: '邵大亨', title: '素身 鼓腹壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x3b1e19 }, gloss: 0.35, grade: 'zeppin' },
  { id: 'mokubei-koi', maker: '青木木米', title: '荒磯 鯉 急須', kiln: 'kyo', clay: { name: '白釉', color: 0x8a5e3a }, gloss: 0.8, grade: 'zeppin' },
  { id: 'ninnami-iroe', maker: '仁阿弥道八・佐平', title: '色絵 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf0ece2 }, gloss: 1, grade: 'zeppin' },
  // 名品
  { id: 'limaolin-juhua', maker: '伝 李茂林', title: '菊花八弁壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x301e19 }, gloss: 0.25, grade: 'meihin' },
  { id: 'yangfengnian-fengjuan', maker: '楊鳳年', title: '風巻葵壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x301e18 }, gloss: 0.35, grade: 'meihin' },
  { id: 'yangfengnian-meiduan', maker: '楊鳳年', title: '梅段壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x3b261c }, gloss: 0.25, grade: 'meihin' },
  { id: 'mansheng-suzhou', maker: '陳曼生・楊彭年', title: '刻銘 曼生壺', kiln: 'yixing', clay: { name: '烏泥', color: 0x2c2a2c }, gloss: 0.25, grade: 'meihin' },
  { id: 'pengnian-yanqiao', maker: '楊彭年', title: '刻銘 円壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x321f19 }, gloss: 0.3, grade: 'meihin' },
  { id: 'huangyulin-sifang', maker: '黄玉麟', title: '四方 鋪砂壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x34202a }, gloss: 0.2, grade: 'meihin' },
  { id: 'huangyulin-yuhualong', maker: '黄玉麟', title: '魚化龍壺', kiln: 'yixing', clay: { name: '紅泥', color: 0x45200f }, gloss: 0.4, grade: 'meihin' },
  { id: 'chenhanwen-shanshui', maker: '陳漢文', title: '山水 御製詩壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x3b1c13 }, gloss: 0.35, grade: 'meihin' },
  { id: 'mokubei-fukubori', maker: '青木木米', title: '浮彫 急須', kiln: 'kyo', clay: { name: '焼き締め', color: 0x2e2622 }, gloss: 0.3, grade: 'meihin' },
  { id: 'mokubei-seiji', maker: '青木木米', title: '青磁 浮彫 急須', kiln: 'kyo', clay: { name: '青磁', color: 0x7a957c }, gloss: 0.9, grade: 'meihin' },
  { id: 'shuhei-kacho', maker: '尾形周平', title: '色絵 花鳥 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf0ece2 }, gloss: 1, grade: 'meihin' },
  { id: 'rengetsu-cha', maker: '大田垣蓮月', title: '和歌 急須', kiln: 'kyo', clay: { name: '焼き締め', color: 0x3e3226 }, gloss: 0.2, grade: 'meihin' },
  { id: 'koryo-rengetsu', maker: '黒田光良・大田垣蓮月', title: '和歌 急須', kiln: 'kyo', clay: { name: '白釉', color: 0xc9bfa6 }, gloss: 0.6, grade: 'meihin' },
  { id: 'jozan-1', maker: '初代 山田常山', title: '朱泥 急須', kiln: 'tokoname', clay: { name: '朱泥', color: 0x6a2812 }, gloss: 0.4, grade: 'meihin' },
  // 逸品
  { id: 'yanglvqian-shanshui', maker: '楊履乾', title: '泥絵 山水 円壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x312021 }, gloss: 0.3, grade: 'ippin' },
  { id: 'jiangdelin-hanbian', maker: '蒋徳林', title: '漢扁壺', kiln: 'yixing', clay: { name: '紫泥', color: 0x332724 }, gloss: 0.3, grade: 'ippin' },
  { id: 'shaoyuting-liufang', maker: '邵玉亭', title: '六方壺', kiln: 'yixing', clay: { name: '段泥', color: 0x7a4a24 }, gloss: 0.25, grade: 'ippin' },
  { id: 'chengshouzhen-duoqiu', maker: '程寿珍', title: '掇球壺', kiln: 'yixing', clay: { name: '烏泥', color: 0x2a2522 }, gloss: 0.35, grade: 'ippin' },
  { id: 'chengshouzhen-qunjiao', maker: '程寿珍', title: '山水 裙脚円壺', kiln: 'yixing', clay: { name: '紅泥', color: 0x4e3024 }, gloss: 0.25, grade: 'ippin' },
  { id: 'yosobei-sansui', maker: '水越与三兵衛', title: '染付 山水 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf0f0ec }, gloss: 1, grade: 'ippin' },
  { id: 'rengetsu-shiro', maker: '大田垣蓮月', title: '白釉 和歌 急須', kiln: 'kyo', clay: { name: '白釉', color: 0xd6d0c4 }, gloss: 0.7, grade: 'ippin' },
  { id: 'seifu3-gion', maker: '三代 清風与平', title: '祇園夜桜 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-matsu', maker: '三代 清風与平', title: '松 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-kikumon', maker: '三代 清風与平', title: '菊文 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf3f2ec }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-kaido', maker: '三代 清風与平', title: '秋海棠 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-hohin', maker: '三代 清風与平', title: '宝瓶', kiln: 'kyo', clay: { name: '白釉', color: 0xddd5bf }, gloss: 0.9, grade: 'ippin' },
  { id: 'seifu3-kiku', maker: '三代 清風与平', title: '菊 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf3f2ec }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-nyoi', maker: '三代 清風与平', title: '如意文 急須', kiln: 'kyo', clay: { name: '白釉', color: 0xd8cfb8 }, gloss: 0.9, grade: 'ippin' },
  { id: 'seifu3-ran', maker: '三代 清風与平', title: '蘭 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu3-sansui', maker: '三代 清風与平', title: '山水 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu4-take', maker: '四代 清風与平', title: '竹 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
  { id: 'seifu4-yamazakura', maker: '四代 清風与平', title: '山桜 急須', kiln: 'kyo', clay: { name: '白磁', color: 0xf2f3f0 }, gloss: 1, grade: 'ippin' },
];

const MASTERWORKS_BY_GRADE = Object.fromEntries(
  GRADES.map((g) => [g.id, MASTERWORKS.filter((m) => m.grade === g.id)]),
) as unknown as Record<GradeId, readonly Masterwork[]>;

export const masterworkById = (id: string | null): Masterwork | null => (id ? (MASTERWORKS.find((m) => m.id === id) ?? null) : null);

const KILN_BY_ID = Object.fromEntries(KILNS.map((k) => [k.id, k])) as Record<KilnId, Kiln>;
export const kilnById = (id: KilnId): Kiln => KILN_BY_ID[id];

export interface KyusuLook {
  form: FormId;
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
  /** 汚れ（縁のくっきりしたはね・点・こすれ跡）が胴の片側に付いている */
  stain: boolean;
  /** 見た目のきらめき（良いところ。0 = なし、1〜10） */
  sparkle: number;
  /** 叩いた音の響き（良いところ。0 = ふつうの澄んだ音か鈍い音、1〜10） */
  ring: number;
  /** 注ぎ終わりの雫の垂れ方（0 = すっと切れる、1 = 注ぎ口を伝ってぽたぽた垂れる） */
  drip: number;
  /** 水の筋の乱れ（0 = まっすぐ 1 本、1 = 大きく乱れる） */
  stream: number;
  /** 乱れ方：二股に割れる・ねじれる・ごぼごぼ途切れる */
  streamKind: StreamKind;
  /** 水の筋の美しさ（良いところ。0 = ふつう、1〜10。上がるほど細く金色に、8 から虹色） */
  flow: number;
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
  /** ふつうの型（KINDS の id）。名工の作は null */
  kind: KindFormId | null;
  clayName: string;
  grade: GradeId;
  /** 鑑定額（円）。不良品は 0 */
  value: number;
  defect: DefectId | null;
  cues: KyusuCues;
  look: KyusuLook;
  /** 実在の名工の作（逸品以上は必ず。MASTERWORKS の id） */
  master: string | null;
}

/** 札に出す呼び名。例：常滑焼 朱泥 横手急須、伝 時大彬 瓜棱壺 */
export function kyusuLabel(k: Kyusu): string {
  const m = masterworkById(k.master);
  if (m) return `${m.maker} ${m.title}`;
  const kind = k.kind ? kindById(k.kind) : null;
  return `${kilnById(k.kiln).name} ${k.clayName} ${kind ? kind.name : '急須'}`;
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

/** 段階 1〜10 の確率（%）から段階を引く。乱数は 1 回だけ使う */
function level(rng: ReturnType<typeof createRng>, odds: LevelOdds): number {
  let r = rng.range(0, 100);
  for (let i = 0; i < odds.length; i++) {
    r -= odds[i]!;
    if (r < 0) return i + 1;
  }
  return 0;
}

const jitter = (color: number, rng: ReturnType<typeof createRng>, amount: number): number => {
  const ch = (shift: number) => {
    const v = (color >> shift) & 0xff;
    const f = 1 + rng.range(-amount, amount);
    return Math.max(0, Math.min(255, Math.round(v * f)));
  };
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

/**
 * 型の出やすさ。産地どうしの出やすさは産地の weight で決め、その中を型の weight で分ける
 * （型の数が多い産地ばかり出ないように）
 */
const KIND_POOL: readonly { kind: KyusuKind; weight: number }[] = KINDS.map((kind) => {
  const same = KINDS.filter((x) => x.kiln === kind.kiln);
  const total = same.reduce((a, x) => a + (x.weight ?? 1), 0);
  return { kind, weight: (kilnById(kind.kiln).weight * (kind.weight ?? 1)) / total };
});

/** 型に出る土（産地の土のうち、型が決めたもの） */
function kindClays(kind: KyusuKind): Kiln['clays'] {
  const all = kilnById(kind.kiln).clays;
  if (!kind.clays) return all;
  return all.filter((c) => kind.clays!.includes(c.name));
}

/** seed の index 番目の急須 */
export function kyusuAt(seed: string, index: number): Kyusu {
  const rng = createRng(`${seed}:${index}`);
  const rush = isRush(seed, index);

  const kind = rng.weighted(KIND_POOL).kind;
  let kiln = kilnById(kind.kiln);
  let clay: { name: string; color: number } = rng.weighted(kindClays(kind));
  let pattern = rng.weighted(kind.patterns ?? kiln.patterns).id;

  const grade = rush ? GRADE_BY_ID.defect : rng.weighted(GRADES);
  const value = grade.max > 0 ? Math.round(rng.range(grade.min, grade.max) / 100) * 100 : 0;

  let defect: DefectId | null = null;
  const cues: KyusuCues = {
    crack: false,
    lidTilt: 0,
    warp: 0,
    chip: false,
    dull: false,
    stain: false,
    sparkle: 0,
    ring: 0,
    drip: 0,
    stream: 0,
    streamKind: 'split',
    flow: 0,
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
      if (rule.id === 'yogore') cues.stain = true;
    }
  }
  // 良いところの段階は、乱数を 1 回ずつだけ使う（あとの形や色の出方を変えないため）
  const sparkle = level(rng, SPARKLE_ODDS[grade.id]);
  cues.sparkle = rush ? 0 : sparkle;

  const look: KyusuLook = {
    form: kind.id,
    pattern,
    color: jitter(clay.color, rng, 0.08),
    gloss: kiln.gloss,
    width: rng.range(0.92, 1.08),
    height: rng.range(0.9, 1.1),
    spoutLength: rng.range(0.9, 1.15),
    detailSeed: rng.int(0, 0x7fffffff),
  };

  // 注いだときの手がかり（ほかの手がかりのあとに引く。形や色の出方を変えないため）
  cues.streamKind = rng.pick(STREAM_KINDS);
  // 良品は雫がすっと切れ、筋はまっすぐ、穴を押さえればピタッと止まる（まぎらわしい手がかりは 2026-12-07 オーナー決定で消した）
  if (defect === 'mizukire') cues.drip = rng.range(POUR.defect[0], POUR.defect[1]);
  const flow = level(rng, FLOW_ODDS[grade.id]);
  cues.flow = rush || defect === 'dashi' || defect === 'kake' ? 0 : flow;
  if (defect === 'dashi') cues.stream = rng.range(POUR.defect[0], POUR.defect[1]);
  else if (defect === 'kake') {
    cues.stream = rng.range(POUR.kakeStream[0], POUR.kakeStream[1]);
    cues.streamKind = 'split';
  }
  // 蓋の穴を押さえたときの止まり方
  if (defect === 'futa') cues.leak = rng.range(SEAL.defect[0], SEAL.defect[1]);
  // 叩いた音の響き（鈍い音の急須は響かない）
  const ring = level(rng, RING_ODDS[grade.id]);
  cues.ring = rush || cues.dull ? 0 : ring;

  // 逸品以上は、実在の名工の作（いちばん最後に引く。ほかの急須の出方を変えないため）
  let master: string | null = null;
  if (gradeAtLeast(grade.id, 'ippin')) {
    const pool = MASTERWORKS_BY_GRADE[grade.id];
    const m = rng.pick(pool);
    master = m.id;
    kiln = kilnById(m.kiln);
    clay = m.clay;
    // 実在の作は形の揺らぎを小さくする（本物の姿から離れないように）。絵付けは作の形の決まりが描く
    Object.assign(look, {
      form: m.id,
      pattern: 'plain',
      color: jitter(clay.color, rng, 0.02),
      gloss: m.gloss,
      width: 1 + (look.width - 1) * 0.15,
      height: 1 + (look.height - 1) * 0.15,
      spoutLength: 1 + (look.spoutLength - 1) * 0.15,
    });
  }

  return { index, rush, kiln: kiln.id, kind: master ? null : kind.id, clayName: clay.name, grade: grade.id, value, defect, cues, look, master };
}
