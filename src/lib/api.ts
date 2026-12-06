// API の呼び出し。つながらなくても遊びは続けられるよう、失敗は null で返す
import type {
  RankingPeriod,
  RankingResponse,
  RunStartResponse,
  ScoreSubmitRequest,
  ScoreSubmitResponse,
} from '../core/api';

interface Reply<T> {
  ok: boolean;
  status: number;
  body: T | null;
}

async function call<T>(path: string, init?: RequestInit, timeoutMs = 5000): Promise<Reply<T>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, { ...init, signal: ctrl.signal, headers: { 'content-type': 'application/json' } });
    const body = (await res.json().catch(() => null)) as T | null;
    return { ok: res.ok, status: res.status, body };
  } catch {
    return { ok: false, status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}

export async function startRun(): Promise<RunStartResponse | null> {
  const r = await call<RunStartResponse>('/api/runs', { method: 'POST', body: '{}' }, 3500);
  return r.ok && r.body?.token ? r.body : null;
}

export async function submitScore(req: ScoreSubmitRequest): Promise<ScoreSubmitResponse> {
  const r = await call<ScoreSubmitResponse & { error?: string }>('/api/scores', { method: 'POST', body: JSON.stringify(req) });
  if (r.ok && r.body) return r.body;
  if (r.status === 0) return { accepted: false, reason: 'つながらなかった' };
  return { accepted: false, reason: r.body?.error ?? `受け付けられなかった（${r.status}）` };
}

export async function fetchRanking(period: RankingPeriod): Promise<RankingResponse | null> {
  const r = await call<RankingResponse>(`/api/ranking?period=${period}`);
  return r.ok ? r.body : null;
}
