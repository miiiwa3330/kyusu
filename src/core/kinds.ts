// ふつうの急須の型（50 種）。型ごとに産地・形（FormId）・呼び名が決まり、土の色と模様は運で選ぶ。
// 形の中身（断面・注ぎ口・取っ手・蓋・つまみ・足）は描画の src/render/forms.ts にある
import type { KilnId, PatternId } from './kyusu';

/** ふつうの急須の型の形 */
export const KIND_FORMS = [
  // 常滑焼
  'tk-maru', 'tk-hira', 'tk-tsutsu', 'tk-hohin', 'tk-shibori', 'tk-kiku', 'tk-soroban', 'tk-ushiro', 'tk-koshibari', 'tk-taiko',
  // 萬古焼
  'bk-hira', 'bk-roku', 'bk-uri', 'bk-dobin', 'bk-kabocha',
  // 宜興紫砂
  'yx-nashi', 'yx-sekihyo', 'yx-seishi', 'yx-tekkyu', 'yx-seiran', 'yx-ryubo', 'yx-houko', 'yx-suihei', 'yx-shinken', 'yx-tokusho',
  'yx-bijin', 'yx-hanzuki', 'yx-buntan', 'yx-shitei', 'yx-kanga', 'yx-ryutan', 'yx-ichiryu', 'yx-teiryo', 'yx-roppo', 'yx-shiho',
  'yx-nyutei', 'yx-chikusetsu', 'yx-renshi',
  // 有田焼
  'ar-maru', 'ar-hira', 'ar-hakkaku', 'ar-rinka',
  // 備前焼
  'bz-hohin', 'bz-tsutsu', 'bz-tsubo',
  // 京焼
  'ky-dobin', 'ky-kiku', 'ky-tama',
  // 九谷焼
  'kt-maru', 'kt-fuji',
] as const;
export type KindFormId = (typeof KIND_FORMS)[number];

export interface KyusuKind {
  /** 型の id（形の id と同じ） */
  id: KindFormId;
  kiln: KilnId;
  /** 札に出す呼び名（産地と土の名のあと）。例：石瓢壺・平形 横手急須・宝瓶 */
  name: string;
  /** 出る土（産地の土の名から選ぶ）。なければ産地の土すべて */
  clays?: readonly string[];
  /** 出る模様。なければ産地の模様 */
  patterns?: readonly { id: PatternId; weight: number }[];
  /** 産地の中での出やすさ（1 が標準） */
  weight?: number;
}

export const KINDS: readonly KyusuKind[] = [
  { id: 'tk-maru', kiln: 'tokoname', name: '丸形 横手急須', weight: 2 },
  { id: 'tk-hira', kiln: 'tokoname', name: '平形 横手急須', weight: 1.5 },
  { id: 'tk-tsutsu', kiln: 'tokoname', name: '筒形 横手急須' },
  { id: 'tk-hohin', kiln: 'tokoname', name: '宝瓶' },
  { id: 'tk-shibori', kiln: 'tokoname', name: '絞り出し', weight: 0.6 },
  { id: 'tk-kiku', kiln: 'tokoname', name: '菊割 横手急須', patterns: [{ id: 'plain', weight: 1 }] },
  { id: 'tk-soroban', kiln: 'tokoname', name: '算盤形 横手急須' },
  { id: 'tk-ushiro', kiln: 'tokoname', name: '丸形 後手急須', clays: ['朱泥'] },
  { id: 'tk-koshibari', kiln: 'tokoname', name: '腰張り 横手急須' },
  { id: 'tk-taiko', kiln: 'tokoname', name: '太鼓形 横手急須', weight: 0.7 },

  { id: 'bk-hira', kiln: 'banko', name: '平形 横手急須', weight: 1.5 },
  { id: 'bk-roku', kiln: 'banko', name: '六角 横手急須', patterns: [{ id: 'plain', weight: 1 }] },
  { id: 'bk-uri', kiln: 'banko', name: '瓜形 横手急須', patterns: [{ id: 'plain', weight: 1 }] },
  { id: 'bk-dobin', kiln: 'banko', name: '土瓶' },
  { id: 'bk-kabocha', kiln: 'banko', name: '南瓜形 横手急須', patterns: [{ id: 'plain', weight: 1 }] },

  { id: 'yx-nashi', kiln: 'yixing', name: '梨形壺', weight: 1.5 },
  { id: 'yx-sekihyo', kiln: 'yixing', name: '石瓢壺', weight: 1.5 },
  { id: 'yx-seishi', kiln: 'yixing', name: '西施壺', weight: 1.5 },
  { id: 'yx-tekkyu', kiln: 'yixing', name: '掇球壺', weight: 1.2 },
  { id: 'yx-seiran', kiln: 'yixing', name: '井欄壺' },
  { id: 'yx-ryubo', kiln: 'yixing', name: '笠帽壺' },
  { id: 'yx-houko', kiln: 'yixing', name: '仿古壺', weight: 1.2 },
  { id: 'yx-suihei', kiln: 'yixing', name: '水平壺' },
  { id: 'yx-shinken', kiln: 'yixing', name: '秦権壺' },
  { id: 'yx-tokusho', kiln: 'yixing', name: '徳鐘壺' },
  { id: 'yx-bijin', kiln: 'yixing', name: '美人肩壺' },
  { id: 'yx-hanzuki', kiln: 'yixing', name: '半月壺' },
  { id: 'yx-buntan', kiln: 'yixing', name: '文旦壺' },
  { id: 'yx-shitei', kiln: 'yixing', name: '思亭壺' },
  { id: 'yx-kanga', kiln: 'yixing', name: '漢瓦壺' },
  { id: 'yx-ryutan', kiln: 'yixing', name: '龍蛋壺' },
  { id: 'yx-ichiryu', kiln: 'yixing', name: '一粒珠壺' },
  { id: 'yx-teiryo', kiln: 'yixing', name: '提梁壺' },
  { id: 'yx-roppo', kiln: 'yixing', name: '六方壺', weight: 0.8 },
  { id: 'yx-shiho', kiln: 'yixing', name: '四方壺', weight: 0.8 },
  { id: 'yx-nyutei', kiln: 'yixing', name: '乳鼎壺' },
  { id: 'yx-chikusetsu', kiln: 'yixing', name: '竹節壺', clays: ['段泥', '紫泥'] },
  { id: 'yx-renshi', kiln: 'yixing', name: '蓮子壺' },

  { id: 'ar-maru', kiln: 'arita', name: '丸形 上手急須', weight: 1.5 },
  { id: 'ar-hira', kiln: 'arita', name: '平形 横手急須' },
  { id: 'ar-hakkaku', kiln: 'arita', name: '八角 上手急須' },
  { id: 'ar-rinka', kiln: 'arita', name: '輪花 横手急須' },

  { id: 'bz-hohin', kiln: 'bizen', name: '宝瓶' },
  { id: 'bz-tsutsu', kiln: 'bizen', name: '筒形 横手急須' },
  { id: 'bz-tsubo', kiln: 'bizen', name: '壺形 横手急須' },

  { id: 'ky-dobin', kiln: 'kyo', name: '土瓶' },
  { id: 'ky-kiku', kiln: 'kyo', name: '菊形 横手急須' },
  { id: 'ky-tama', kiln: 'kyo', name: '玉形 横手急須' },

  { id: 'kt-maru', kiln: 'kutani', name: '丸形 横手急須', weight: 1.5 },
  { id: 'kt-fuji', kiln: 'kutani', name: '富士形 横手急須' },
];

const KIND_BY_ID = Object.fromEntries(KINDS.map((k) => [k.id, k])) as Record<KindFormId, KyusuKind>;
export const kindById = (id: KindFormId): KyusuKind => KIND_BY_ID[id];
