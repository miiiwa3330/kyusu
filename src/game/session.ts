// 1 回の遊び（30 秒）の進行。描画・音・画面には hooks で出来事を渡すだけ
import { isRushStart, kyusuAt, type Kyusu } from '../core/kyusu';
import { applyDecision, newRunState, type Action, type Decision, type RunState, type StepResult } from '../core/run';
import { ENTER_MS, ROUND_MS, RUSH_ENTER_MS } from '../core/rules';

/** 割ると決めて（投げて）から次の急須を入れ始めるまで（ms）。速く感じる長さに抑える */
export const SMASH_GAP_MS = 90;
export const RUSH_SMASH_GAP_MS = 30;

export interface SessionHooks {
  /** 急須が台に入り始める。enterMs かけて入る */
  present(k: Kyusu, enterMs: number, rushStart: boolean): void;
  decided(r: StepResult): void;
  end(state: RunState, actions: Action[]): void;
}

export class Session {
  readonly state: RunState = newRunState();
  readonly actions: Action[] = [];
  index = 0;
  ended = false;
  private startedAt = 0;
  private pausedTotal = 0;
  private pausedAt: number | null = null;
  /** 大当たりの演出で時計を止めている（始めた時刻と長さ） */
  private freezeAt: number | null = null;
  private freezeMs = 0;
  /** いまの急須を判定できるようになる時刻（遊びの時計） */
  private readyAt = 0;
  private queued: Decision | null = null;
  private pendingPresent: { at: number; k: Kyusu; enterMs: number } | null = null;
  private onVis = () => this.visibility();

  constructor(
    readonly seed: string,
    private hooks: SessionHooks,
  ) {}

  /** 遊びの時計（ms）。画面を離れている間と、大当たりの演出の間は進まない */
  now(): number {
    const t = performance.now();
    const p = this.pausedAt !== null ? t - this.pausedAt : 0;
    const f = this.freezeAt !== null ? Math.min(t - this.freezeAt, this.freezeMs) : 0;
    return t - this.startedAt - this.pausedTotal - p - f;
  }

  /**
   * 演出のあいだ時計を止める。止めている間は判定を受け付けず、次の急須も入ってこない。
   * 記録の時刻は遊びの時計なので、サーバーの検算はそのまま通る（docs/tech/api.md）
   */
  freeze(ms: number) {
    if (this.ended || ms <= 0) return;
    this.settleFreeze(true);
    this.freezeAt = performance.now();
    this.freezeMs = ms;
    this.queued = null;
  }

  /** 止めた時計を、いますぐ動かす（演出を飛ばしたとき） */
  unfreeze() {
    this.settleFreeze(true);
  }

  get frozen(): boolean {
    return this.freezeAt !== null && performance.now() - this.freezeAt < this.freezeMs;
  }

  /** 止めていた分を、画面を離れていた分と同じ扱いでまとめる。force ならまだ途中でも打ち切る */
  private settleFreeze(force = false) {
    if (this.freezeAt === null) return;
    const el = performance.now() - this.freezeAt;
    if (!force && el < this.freezeMs) return;
    this.pausedTotal += Math.min(el, this.freezeMs);
    this.freezeAt = null;
    this.freezeMs = 0;
  }

  get remainingMs() {
    return Math.max(0, ROUND_MS - this.now());
  }

  get current(): Kyusu | null {
    return this.ended || this.pendingPresent ? null : kyusuAt(this.seed, this.index);
  }

  start() {
    this.startedAt = performance.now();
    document.addEventListener('visibilitychange', this.onVis);
    const k = kyusuAt(this.seed, 0);
    const enterMs = k.rush ? RUSH_ENTER_MS : ENTER_MS;
    this.readyAt = enterMs;
    this.hooks.present(k, enterMs, isRushStart(this.seed, 0));
  }

  /** 判定する。入ってくる途中なら、入り終わったときに 1 回分だけ受け付ける */
  decide(d: Decision) {
    if (this.ended || this.frozen) return;
    const t = this.now();
    if (t < this.readyAt || this.pendingPresent) {
      this.queued = d;
      return;
    }
    this.exec(d, t);
  }

  /** 毎フレーム呼ぶ */
  update() {
    this.settleFreeze();
    if (this.ended || this.pausedAt !== null || this.freezeAt !== null) return;
    const t = this.now();
    if (t >= ROUND_MS) {
      this.finish();
      return;
    }
    if (this.pendingPresent && t >= this.pendingPresent.at) {
      const p = this.pendingPresent;
      this.pendingPresent = null;
      this.hooks.present(p.k, p.enterMs, isRushStart(this.seed, p.k.index));
    }
    if (this.queued && !this.pendingPresent && t >= this.readyAt) {
      const d = this.queued;
      this.queued = null;
      this.exec(d, t);
    }
  }

  private exec(d: Decision, t: number) {
    const k = kyusuAt(this.seed, this.index);
    const r = applyDecision(this.state, k, d);
    this.actions.push({ d: d === 'smash' ? 0 : 1, t: Math.round(t) });
    this.hooks.decided(r);
    this.index++;
    const next = kyusuAt(this.seed, this.index);
    const gap = d === 'smash' ? (k.rush ? RUSH_SMASH_GAP_MS : SMASH_GAP_MS) : 0;
    const enterMs = next.rush ? RUSH_ENTER_MS : ENTER_MS;
    this.readyAt = t + gap + enterMs;
    this.pendingPresent = { at: t + gap, k: next, enterMs };
    if (gap === 0) this.update();
  }

  private finish() {
    if (this.ended) return;
    this.ended = true;
    this.queued = null;
    this.pendingPresent = null;
    document.removeEventListener('visibilitychange', this.onVis);
    this.hooks.end(this.state, this.actions);
  }

  /** 途中でやめる（タイトルへ戻る） */
  abort() {
    this.ended = true;
    document.removeEventListener('visibilitychange', this.onVis);
  }

  private visibility() {
    // 演出の途中で画面を離れたら、演出の止めはそこで終える（時計を二重に止めて巻き戻さないため）
    this.settleFreeze(true);
    if (document.hidden) {
      if (this.pausedAt === null) this.pausedAt = performance.now();
    } else if (this.pausedAt !== null) {
      this.pausedTotal += performance.now() - this.pausedAt;
      this.pausedAt = null;
    }
  }
}
