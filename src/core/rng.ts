// 種（seed）から決まる乱数。遊びの結果はすべてここから引く（Math.random は使わない）

/** 文字列を 32bit の数にする（FNV-1a を 2 回混ぜたもの） */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export interface Rng {
  /** 0 以上 1 未満 */
  next(): number;
  range(min: number, max: number): number;
  int(min: number, maxInclusive: number): number;
  chance(p: number): boolean;
  pick<T>(xs: readonly T[]): T;
  /** 重み付きで 1 つ選ぶ */
  weighted<T extends { weight: number }>(xs: readonly T[]): T;
}

/** mulberry32。速く、種が同じなら必ず同じ列になる */
export function createRng(seed: number | string): Rng {
  let a = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng: Rng = {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    chance: (p) => next() < p,
    pick: (xs) => xs[Math.floor(next() * xs.length)]!,
    weighted: (xs) => {
      let total = 0;
      for (const x of xs) total += x.weight;
      let r = next() * total;
      for (const x of xs) {
        r -= x.weight;
        if (r < 0) return x;
      }
      return xs[xs.length - 1]!;
    },
  };
  return rng;
}
