// 1 回の遊びの点数。遊んでいる間の計算と、サーバーでの検算が同じ関数を通る
import { kyusuAt, kyusuLabel, type Kyusu } from './kyusu';
import {
  CLAIM_PENALTY,
  ENTER_MS,
  GRADE_BY_ID,
  MAX_ACTIONS,
  ROUND_MS,
  RUSH_ENTER_MS,
  SMASH_REWARD,
  WASTE_PENALTY,
  comboMultiplier,
  type GradeId,
} from './rules';

export type Decision = 'smash' | 'ship';

/** 送る記録の 1 件。d: 0 = 割る、1 = 出荷。t: 始まってからの時間（ms） */
export interface Action {
  d: 0 | 1;
  t: number;
}

export type Outcome = 'smash-defect' | 'smash-good' | 'ship-good' | 'ship-defect';

export interface StepResult {
  kyusu: Kyusu;
  decision: Decision;
  outcome: Outcome;
  correct: boolean;
  /** 点数の増減（円） */
  delta: number;
  combo: number;
  mul: number;
}

export interface Highlight {
  index: number;
  grade: GradeId;
  value: number;
  label: string;
  mei: string | null;
  /** 実在の名工の作なら、その id（label が「伝 顧景舟 石瓢壺」のような作者と作品の名になる） */
  master: string | null;
}

/** 名のある急須（銘か名工の作）と、出荷したか割ったか */
export interface NamedKyusu extends Highlight {
  shipped: boolean;
}

/** 結果や共有に出す呼び名：名工の作なら作者と作品、銘があれば銘、なければ産地と形 */
export const highlightName = (h: Highlight): string => (h.master ? h.label : h.mei ? `銘「${h.mei}」` : h.label);

export interface RunState {
  score: number;
  combo: number;
  maxCombo: number;
  inspected: number;
  correct: number;
  smashed: number;
  shipped: number;
  claims: number;
  /** 割ってしまった良い品の数と、その鑑定額の合計 */
  wasted: number;
  wastedValue: number;
  /** 出荷した中でいちばん高かった品 */
  bestShipped: Highlight | null;
  /** 割った中でいちばん高かった品（「もったいない」） */
  bestSmashed: Highlight | null;
  /** 判定した「名のある急須」（逸品以上の銘と、名工の作）。会った順 */
  named: NamedKyusu[];
}

export function newRunState(): RunState {
  return {
    score: 0,
    combo: 0,
    maxCombo: 0,
    inspected: 0,
    correct: 0,
    smashed: 0,
    shipped: 0,
    claims: 0,
    wasted: 0,
    wastedValue: 0,
    bestShipped: null,
    bestSmashed: null,
    named: [],
  };
}

const highlight = (k: Kyusu): Highlight => ({
  index: k.index,
  grade: k.grade,
  value: k.value,
  label: kyusuLabel(k),
  mei: k.mei,
  master: k.master,
});

/** 判定を 1 つ当てはめる（state を書き換える） */
export function applyDecision(state: RunState, kyusu: Kyusu, decision: Decision): StepResult {
  const isDefect = kyusu.grade === 'defect';
  let outcome: Outcome;
  let delta = 0;
  let correct: boolean;
  state.inspected++;
  if (kyusu.mei || kyusu.master) state.named.push({ ...highlight(kyusu), shipped: decision === 'ship' });

  if (decision === 'smash') {
    state.smashed++;
    outcome = isDefect ? 'smash-defect' : 'smash-good';
    correct = isDefect;
    if (!isDefect) {
      state.wasted++;
      state.wastedValue += kyusu.value;
      if (!state.bestSmashed || kyusu.value > state.bestSmashed.value) state.bestSmashed = highlight(kyusu);
    }
  } else {
    state.shipped++;
    outcome = isDefect ? 'ship-defect' : 'ship-good';
    correct = !isDefect;
    if (isDefect) state.claims++;
    else if (!state.bestShipped || kyusu.value > state.bestShipped.value) state.bestShipped = highlight(kyusu);
  }

  if (correct) {
    state.combo++;
    state.correct++;
    state.maxCombo = Math.max(state.maxCombo, state.combo);
  } else {
    state.combo = 0;
  }
  const mul = comboMultiplier(state.combo);
  if (outcome === 'smash-defect') delta = Math.round(SMASH_REWARD * mul);
  if (outcome === 'ship-good') delta = Math.round(kyusu.value * mul);
  if (outcome === 'ship-defect') delta = -CLAIM_PENALTY;
  if (outcome === 'smash-good') delta = -WASTE_PENALTY;
  state.score += delta;

  return { kyusu, decision, outcome, correct, delta, combo: state.combo, mul };
}

/** 記録から点数を計算し直す（サーバーの検算用） */
export function replayRun(seed: string, actions: readonly Action[]): RunState {
  const state = newRunState();
  actions.forEach((a, i) => applyDecision(state, kyusuAt(seed, i), a.d === 0 ? 'smash' : 'ship'));
  return state;
}

export interface ValidateOptions {
  /** 券を出してから送られてくるまでの実際の時間（ms）。遊びの時間より短ければ、早送りした記録 */
  elapsedMs?: number;
}

/** 記録の形と速さを確かめる。おかしければ理由を返す */
export function validateActions(seed: string, actions: unknown, opts: ValidateOptions = {}): string | null {
  if (!Array.isArray(actions)) return 'actions が配列ではない';
  if (actions.length > MAX_ACTIONS) return '判定の数が多すぎる';
  let prev = 0;
  for (let i = 0; i < actions.length; i++) {
    const a = actions[i] as Partial<Action> | null;
    if (!a || typeof a !== 'object') return `${i} 番目の形がおかしい`;
    if (a.d !== 0 && a.d !== 1) return `${i} 番目の判定がおかしい`;
    if (typeof a.t !== 'number' || !Number.isFinite(a.t)) return `${i} 番目の時間がおかしい`;
    if (a.t < 0 || a.t > ROUND_MS + 250) return `${i} 番目が時間の外`;
    if (i > 0) {
      // 入ってくる動きより速く判定はできない（少しのずれは許す）
      const min = (kyusuAt(seed, i).rush ? RUSH_ENTER_MS : ENTER_MS) * 0.8;
      if (a.t - prev < min) return `${i} 番目が速すぎる`;
    }
    prev = a.t;
  }
  if (opts.elapsedMs !== undefined && actions.length > 0) {
    const last = (actions[actions.length - 1] as Action).t;
    if (opts.elapsedMs + 3_000 < last) return '遊びの時間より早く届いた';
  }
  return null;
}

export const gradeName = (id: GradeId): string => GRADE_BY_ID[id].name;
