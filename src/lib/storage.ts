// 端末に残すもの（名前・音のオンオフ・自己ベスト・遊んだ回数）。ほかは何も残さない
const K = {
  name: 'kyusu.name',
  muted: 'kyusu.muted',
  best: 'kyusu.best',
  plays: 'kyusu.plays',
} as const;

const get = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

const set = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* 保存できない端末（プライベートモードなど）でも遊べるようにする */
  }
};

export const storage = {
  get name(): string | null {
    return get(K.name);
  },
  set name(v: string | null) {
    if (v) set(K.name, v);
  },
  get muted(): boolean {
    return get(K.muted) === '1';
  },
  set muted(v: boolean) {
    set(K.muted, v ? '1' : '0');
  },
  get best(): number {
    return Number(get(K.best) ?? 0) || 0;
  },
  set best(v: number) {
    set(K.best, String(Math.round(v)));
  },
  get plays(): number {
    return Number(get(K.plays) ?? 0) || 0;
  },
  set plays(v: number) {
    set(K.plays, String(v));
  },
};
