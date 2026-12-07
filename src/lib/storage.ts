// 端末に残すもの（名前・音のオンオフ・自己ベスト・遊んだ回数・注いだ回数・穴を押さえた回数）。ほかは何も残さない
const K = {
  name: 'kyusu.name',
  muted: 'kyusu.muted',
  best: 'kyusu.best',
  plays: 'kyusu.plays',
  holeTaught: 'kyusu.holeTaught',
  pourTaught: 'kyusu.pourTaught',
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
  /** 蓋の穴を押さえた回数（「もう 1 本の指で穴を押さえる」の案内を、慣れるまで出すため） */
  get holeTaught(): number {
    return Number(get(K.holeTaught) ?? 0) || 0;
  },
  set holeTaught(v: number) {
    set(K.holeTaught, String(v));
  },
  /** 傾けて注いだ回数（指の案内に「注ぐ」を入れるのを、慣れるまでにするため） */
  get pourTaught(): number {
    return Number(get(K.pourTaught) ?? 0) || 0;
  },
  set pourTaught(v: number) {
    set(K.pourTaught, String(v));
  },
};
