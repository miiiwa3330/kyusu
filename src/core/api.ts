// ブラウザと Worker がやりとりする形（API の正本は docs/tech/api.md）
import type { Action } from './run';

export const NAME_MAX = 12;
export const DEFAULT_NAME = '名無しの検品係';
export const RANKING_LIMIT = 50;
/** 券を出してから、記録を受け付ける長さ */
export const TICKET_TTL_MS = 15 * 60_000;

export interface RunStartResponse {
  token: string;
  seed: string;
}

export interface ScoreSubmitRequest {
  token: string;
  name: string;
  actions: Action[];
}

export interface ScoreSubmitResponse {
  accepted: boolean;
  /** 受け付けなかった理由（accepted が false のとき） */
  reason?: string;
  score?: number;
  rankToday?: number;
  rankAll?: number;
}

export type RankingPeriod = 'today' | 'all';

export interface RankingEntry {
  rank: number;
  name: string;
  score: number;
  inspected: number;
  maxCombo: number;
  best: string | null;
}

export interface RankingResponse {
  period: RankingPeriod;
  day: string;
  entries: RankingEntry[];
}

/** 名前を整える：全角半角をそろえ、制御文字を除き、長さを切る。空なら既定の名前 */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_NAME;
  const s = raw
    .normalize('NFKC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  const chars = [...s].slice(0, NAME_MAX).join('');
  return chars || DEFAULT_NAME;
}

/** 日本時間の日付（YYYY-MM-DD） */
export function jstDay(ms: number): string {
  return new Date(ms + 9 * 3600_000).toISOString().slice(0, 10);
}
