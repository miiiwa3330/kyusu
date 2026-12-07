// 当たりの演出（パチンコの「昇格」と「確定」の見せ方を借りる。docs/design/README.md「当たりの演出」）
// ・鑑定札の色が 白 → 青 → 緑 → 赤 → 金 → 虹 と一段ずつ上がる（出荷したあと。鑑定の答えには影響しない）
// ・絶品以上は、遊びの時計を止めて画面いっぱいに見せる
// ・小判が売上へ飛んでいく
// 揺らぎ（上がりかけて上がらない予告など）には Math.random を使う。遊びの結果には関わらない
import { masterworkById, kyusuLabel, type Kyusu } from '../core/kyusu';
import { GRADES, GRADE_BY_ID, GRADE_RANK, REVEAL_FREEZE_MS } from '../core/rules';
import { esc, yen } from '../lib/format';

/** 鑑定札の色の段（等級の高さ → 色の段）。並品 1 …幻 8 */
export const tierOf = (k: Kyusu): number => GRADE_RANK[k.grade];

/** 演出から呼ぶ音と振動（main で Sfx につなぐ） */
export interface RevealFx {
  upgrade(step: number): void;
  fake(): void;
  blackout(): void;
  heartbeat(): void;
  charge(ms: number): void;
  coin(): void;
  jackpot(rank: number): void;
  vibrate(p: number | number[]): void;
  shake(amount: number): void;
  flash(strength: number, color: string): void;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * 鑑定札の色を、並品の色から一段ずつ上げる。高い等級ほど 1 段の間を長くして「まだ上がるか」を見せる。
 * 最後に、ときどき次の色へ上がりかけて上がらない（はずれの予告。気持ちを揺らす）
 */
export async function climbTag(el: HTMLElement, tier: number, fx: RevealFx) {
  const stamp = el.querySelector<HTMLElement>('.stamp');
  const amount = el.querySelector<HTMLElement>('.amount');
  // 額は上がりきってから出す（先に見えると、色が上がる楽しみがなくなる）
  const finalAmount = amount?.innerHTML ?? '';
  if (amount && tier >= 2) amount.innerHTML = '<small>鑑定中</small>…';
  const setTier = (t: number) => {
    for (let i = 1; i <= 8; i++) el.classList.toggle(`g${i}`, i === t);
    if (stamp) stamp.textContent = GRADES[t]?.name ?? '';
  };
  setTier(1);
  for (let t = 2; t <= tier; t++) {
    await sleep(t <= 3 ? 80 : 150);
    if (!el.isConnected) return;
    setTier(t);
    el.classList.remove('up');
    void el.offsetWidth;
    el.classList.add('up');
    fx.upgrade(t - 1);
    if (t >= 4) fx.vibrate(8 * (t - 2));
  }
  if (amount) amount.innerHTML = finalAmount;
  if (tier >= 2 && tier <= 4 && Math.random() < 0.22) {
    await sleep(160);
    if (!el.isConnected) return;
    el.style.setProperty('--try', `var(--g${tier + 1})`);
    el.classList.add('try');
    fx.fake();
    setTimeout(() => el.classList.remove('try'), 520);
  }
}

/** 札が上がりきるまでの時間（ms）。売上の数字を動かす時刻に使う */
export const climbMs = (tier: number): number => {
  let ms = 0;
  for (let t = 2; t <= tier; t++) ms += t <= 3 ? 80 : 150;
  return ms;
};

export type MoneyKind = 'coin' | 'bill' | 'bundle';

/** 一度に飛ばす数の上限（多すぎると古いスマホで重くなる） */
const MONEY_MAX: Record<MoneyKind, number> = { coin: 24, bill: 16, bundle: 12 };

/**
 * お金を、画面の点から売上の数字へ飛ばす。届くたびに onArrive。
 * 小判：くるくる回ってすっと吸い込まれる。札：ひらひら舞ってから吸い込まれる。札束：重く弧を描いて、どさっと入る
 * （2026-12-07 オーナー指定で、小判に札と札束を足した）
 */
export function flyMoney(
  host: HTMLElement,
  from: { x: number; y: number },
  to: HTMLElement,
  counts: Partial<Record<MoneyKind, number>>,
  onArrive: (kind: MoneyKind) => void,
) {
  const hr = host.getBoundingClientRect();
  const tr = to.getBoundingClientRect();
  const tx = tr.left + tr.width * 0.5 - hr.left;
  const ty = tr.top + tr.height * 0.5 - hr.top;
  const fly = (kind: MoneyKind, i: number) => {
    const c = document.createElement('i');
    c.className = kind;
    host.appendChild(c);
    const sx = from.x - hr.left + (Math.random() - 0.5) * 60;
    const sy = from.y - hr.top + (Math.random() - 0.5) * 30;
    let frames: Keyframe[];
    let duration: number;
    let delay: number;
    if (kind === 'coin') {
      // 一度ふわっと散ってから、売上へ吸い込まれる
      const mx = sx + (Math.random() - 0.5) * 160;
      const my = sy - 60 - Math.random() * 90;
      frames = [
        { transform: `translate(${sx}px, ${sy}px) scale(0.4) rotateY(0deg)`, opacity: 0 },
        { transform: `translate(${mx}px, ${my}px) scale(1.1) rotateY(360deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${tx}px, ${ty}px) scale(0.5) rotateY(900deg)`, opacity: 1 },
      ];
      duration = 620 + Math.random() * 120;
      delay = i * 28;
    } else if (kind === 'bill') {
      // 高く舞い上がり、左右に揺れながらひらひら落ちかけて、売上へ吸い込まれる
      const mx = sx + (Math.random() - 0.5) * 220;
      const my = sy - 110 - Math.random() * 120;
      const sw = (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 30);
      const r0 = (Math.random() - 0.5) * 60;
      frames = [
        { transform: `translate(${sx}px, ${sy}px) scale(0.5) rotate(${r0}deg) rotateX(0deg)`, opacity: 0 },
        { transform: `translate(${mx}px, ${my}px) scale(1.15) rotate(${r0 + sw}deg) rotateX(180deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${mx + sw}px, ${my + 30}px) scale(1.1) rotate(${r0 - sw}deg) rotateX(320deg)`, opacity: 1, offset: 0.62 },
        { transform: `translate(${tx}px, ${ty}px) scale(0.45) rotate(${r0}deg) rotateX(540deg)`, opacity: 1 },
      ];
      duration = 950 + Math.random() * 200;
      delay = 90 + i * 55;
    } else {
      // 札束：重いので低く大きな弧。最後に売上の上でどさっと沈む
      const mx = (sx + tx) / 2 + (Math.random() - 0.5) * 120;
      // 弧の頂点は、出る所と売上の間（画面の上の外へ出ないように）
      const my = Math.max(30, (sy + ty) / 2 - 40 - Math.random() * 60);
      const r = (Math.random() - 0.5) * 50;
      frames = [
        { transform: `translate(${sx}px, ${sy}px) scale(0.6) rotate(${r}deg)`, opacity: 0 },
        { transform: `translate(${mx}px, ${my}px) scale(1.35) rotate(${-r}deg)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${tx}px, ${ty - 10}px) scale(0.9) rotate(${r * 0.3}deg)`, opacity: 1, offset: 0.88 },
        { transform: `translate(${tx}px, ${ty}px) scale(0.55) rotate(0deg)`, opacity: 1 },
      ];
      duration = 820 + Math.random() * 160;
      delay = 200 + i * 110;
    }
    const a = c.animate(frames, { duration, delay, easing: 'cubic-bezier(.5,0,.75,.5)', fill: 'backwards' });
    a.onfinish = () => {
      c.remove();
      onArrive(kind);
    };
  };
  for (const kind of ['coin', 'bill', 'bundle'] as const) {
    const n = Math.min(MONEY_MAX[kind], counts[kind] ?? 0);
    for (let i = 0; i < n; i++) fly(kind, i);
  }
}

/** 紙吹雪（大当たりの確定のとき） */
function confetti(host: HTMLElement, n: number, colors: readonly string[]) {
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i');
    p.className = 'confetto';
    p.style.background = colors[i % colors.length]!;
    host.appendChild(p);
    const x = (Math.random() - 0.5) * 360;
    const y = 280 + Math.random() * 420;
    const r = (Math.random() - 0.5) * 1440;
    p.animate(
      [
        { transform: `translate(-50%, -50%) translate(0, 0) rotate(0deg)`, opacity: 1 },
        { transform: `translate(-50%, -50%) translate(${x * 0.7}px, ${-120 - Math.random() * 160}px) rotate(${r * 0.4}deg)`, opacity: 1, offset: 0.3 },
        { transform: `translate(-50%, -50%) translate(${x}px, ${y}px) rotate(${r}deg)`, opacity: 0 },
      ],
      { duration: 1600 + Math.random() * 900, easing: 'cubic-bezier(.2,.6,.4,1)' },
    ).onfinish = () => p.remove();
  }
}

const RAINBOW = ['#ff5a5a', '#ffb347', '#ffe66b', '#6be38a', '#5ac8ff', '#8c7bff', '#ff7ad9'];
const GOLD = ['#ffe08a', '#e6b955', '#fff3c4', '#c8902e'];

/**
 * 絶品以上の大当たり：画面を暗くし、札の色を段々に上げ、溜めてから等級を大きく出す。
 * 長さは REVEAL_FREEZE_MS（その間、遊びの時計は止まる）。タップで飛ばせる（1.2 秒たってから）
 */
export class BigReveal {
  private el = document.querySelector<HTMLElement>('#reveal')!;
  private card = this.el.querySelector<HTMLElement>('.rv-card')!;
  private gradeEl = this.el.querySelector<HTMLElement>('.rv-grade')!;
  private masterEl = this.el.querySelector<HTMLElement>('.rv-master')!;
  private valueEl = this.el.querySelector<HTMLElement>('.rv-value')!;
  private fxHost = this.el.querySelector<HTMLElement>('.rv-fx')!;
  private skipping = false;
  private startedAt = 0;
  private finalShown = false;
  active = false;

  constructor() {
    this.el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (performance.now() - this.startedAt > 1200) this.skipping = true;
    });
  }

  /** 途中でやめる（タイトルへ戻ったとき） */
  cancel() {
    if (this.active) this.skipping = true;
  }

  /** 演出を流す。終わったら（飛ばしたときも）resolve */
  async play(k: Kyusu, amount: number, mul: number, fx: RevealFx): Promise<void> {
    const tier = tierOf(k);
    const total = REVEAL_FREEZE_MS[k.grade] ?? 3000;
    const grade = GRADE_BY_ID[k.grade];
    this.active = true;
    this.skipping = false;
    this.finalShown = false;
    this.startedAt = performance.now();
    const end = this.startedAt + total;
    // 飛ばしたら待たない
    const wait = async (ms: number) => {
      const until = performance.now() + ms;
      while (!this.skipping && performance.now() < until) await sleep(Math.min(40, until - performance.now()));
    };
    const el = this.el;
    el.className = `t${tier}`;
    el.hidden = false;
    this.card.className = 'rv-card g1';
    this.card.innerHTML = '<span>鑑定中</span>';
    this.gradeEl.textContent = '';
    this.masterEl.textContent = '';
    this.valueEl.textContent = '';
    el.classList.add('dark');
    fx.blackout();
    fx.vibrate(30);

    // 幻：真っ暗なまま、心臓の音だけ
    if (tier >= 8) {
      this.card.classList.add('hidden-card');
      fx.heartbeat();
      await wait(700);
      fx.heartbeat();
      await wait(500);
      this.card.classList.remove('hidden-card');
    } else await wait(260);

    // 札の色が段々に上がる（虹まで）
    const stepMs = tier >= 8 ? 190 : tier >= 7 ? 210 : 250;
    const top = Math.min(6, tier);
    for (let t = 2; t <= top && !this.skipping; t++) {
      this.card.className = `rv-card g${t} up`;
      fx.upgrade(t);
      fx.vibrate(10 + t * 6);
      fx.shake(0.02 * t);
      await wait(stepMs);
    }

    // 国宝級・幻：溜め
    if (tier >= 7 && !this.skipping) {
      el.classList.add('charge');
      this.card.classList.add('tremble');
      const ms = tier >= 8 ? 1100 : 700;
      fx.charge(ms);
      await wait(ms);
      el.classList.remove('charge');
    }

    this.showFinal(k, mul, fx, tier, grade.name);
    // 額を数え上げる
    const countMs = this.skipping ? 200 : tier >= 8 ? 1400 : 900;
    const t0 = performance.now();
    const value = amount;
    let lastTick = 0;
    while (performance.now() - t0 < countMs) {
      const kk = (performance.now() - t0) / countMs;
      this.valueEl.textContent = `${yen(value * (1 - Math.pow(1 - kk, 3)))}円`;
      if (performance.now() - lastTick > 45) {
        fx.coin();
        lastTick = performance.now();
      }
      await sleep(16);
    }
    this.valueEl.textContent = `${yen(value)}円`;
    const left = this.skipping ? 500 : end - performance.now() - 260;
    await wait(Math.max(300, left));
    el.classList.add('out');
    await sleep(240);
    el.hidden = true;
    el.classList.remove('out', 'dark');
    this.fxHost.innerHTML = '';
    this.active = false;
  }

  private showFinal(k: Kyusu, mul: number, fx: RevealFx, tier: number, name: string) {
    // 札は「確定」に変え、等級は大きな文字で出す
    if (this.finalShown) return;
    this.finalShown = true;
    this.card.className = `rv-card g${Math.min(8, tier)} final`;
    this.card.innerHTML = '<span>確定</span>';
    this.el.classList.add('final');
    this.gradeEl.innerHTML = tier >= 8 ? '幻' : esc(name);
    const m = masterworkById(k.master);
    this.masterEl.innerHTML = m
      ? `<small>${esc(m.maker)}</small>${esc(m.title)}${k.mei ? `<em>銘「${esc(k.mei)}」</em>` : ''}`
      : esc(kyusuLabel(k));
    this.valueEl.textContent = '0円';
    if (mul > 1) this.valueEl.dataset.mul = `×${mul}`;
    else delete this.valueEl.dataset.mul;
    fx.jackpot(tier);
    fx.vibrate(tier >= 8 ? [60, 40, 60, 40, 200] : [40, 30, 40, 30, 120]);
    fx.shake(tier >= 8 ? 0.3 : 0.2);
    fx.flash(0.6, tier >= 8 ? '#e9dcff' : '#ffe6a8');
    confetti(this.fxHost, tier >= 8 ? 70 : tier >= 7 ? 54 : 36, tier >= 6 ? RAINBOW : GOLD);
  }
}
