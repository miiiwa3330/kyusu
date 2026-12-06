import { describe, expect, it } from 'vitest';
import { createApp } from './app';
import { MemoryStore } from './store';
import { kyusuAt } from '../src/core/kyusu';
import type { Action } from '../src/core/run';
import type { RankingResponse, RunStartResponse, ScoreSubmitResponse } from '../src/core/api';

const env = { RUN_SECRET: 'test-secret' } as unknown as Env;

function setup() {
  const store = new MemoryStore();
  let clock = Date.UTC(2026, 11, 6, 3, 0, 0);
  const app = createApp({ store: () => store, now: () => clock });
  const post = (path: string, body: unknown) =>
    app.request(path, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }, env);
  return { app, store, post, advance: (ms: number) => (clock += ms) };
}

/** 不良品だけを割り、良い品は出荷する、正しい記録 */
const perfectActions = (seed: string, n: number): Action[] =>
  Array.from({ length: n }, (_, i) => ({ d: kyusuAt(seed, i).grade === 'defect' ? 0 : 1, t: 1000 + i * 400 }) as Action);

describe('API', () => {
  it('券をもらい、記録を送るとサーバーが計算した点数で載る', async () => {
    const { post, app, advance } = setup();
    const run = (await (await post('/api/runs', {})).json()) as RunStartResponse;
    expect(run.seed).toMatch(/^[0-9a-f]{16}$/);
    advance(62_000);
    const res = await post('/api/scores', { token: run.token, name: '  たろう\u0000  ', actions: perfectActions(run.seed, 30) });
    const body = (await res.json()) as ScoreSubmitResponse;
    expect(body.accepted).toBe(true);
    expect(body.score).toBeGreaterThan(0);
    expect(body.rankToday).toBe(1);

    const ranking = (await (await app.request('/api/ranking?period=today', {}, env)).json()) as RankingResponse;
    expect(ranking.entries[0]!.name).toBe('たろう');
    expect(ranking.entries[0]!.score).toBe(body.score);
  });

  it('同じ券では 2 回載らない', async () => {
    const { post, advance } = setup();
    const run = (await (await post('/api/runs', {})).json()) as RunStartResponse;
    advance(62_000);
    const actions = perfectActions(run.seed, 20);
    await post('/api/scores', { token: run.token, name: 'a', actions });
    const again = (await (await post('/api/scores', { token: run.token, name: 'a', actions })).json()) as ScoreSubmitResponse;
    expect(again.accepted).toBe(false);
  });

  it('書き換えた券・早すぎる記録・古い券は受け付けない', async () => {
    const { post, advance } = setup();
    const run = (await (await post('/api/runs', {})).json()) as RunStartResponse;
    const actions = perfectActions(run.seed, 30);
    // 遊びの時間が経つ前に届いた
    expect((await post('/api/scores', { token: run.token, name: 'a', actions })).status).toBe(400);
    advance(62_000);
    const forged = run.token.replace(/^./, (c) => (c === 'e' ? 'f' : 'e'));
    expect((await post('/api/scores', { token: forged, name: 'a', actions })).status).toBe(400);
    advance(20 * 60_000);
    const old = (await (await post('/api/scores', { token: run.token, name: 'a', actions })).json()) as ScoreSubmitResponse;
    expect(old.accepted).toBe(false);
  });

  it('全期間と今日のランキングが分かれる', async () => {
    const { post, app, advance } = setup();
    for (let i = 0; i < 2; i++) {
      const run = (await (await post('/api/runs', {})).json()) as RunStartResponse;
      advance(62_000);
      await post('/api/scores', { token: run.token, name: `p${i}`, actions: perfectActions(run.seed, 25) });
      advance(24 * 3600_000);
    }
    const today = (await (await app.request('/api/ranking?period=today', {}, env)).json()) as RankingResponse;
    const all = (await (await app.request('/api/ranking?period=all', {}, env)).json()) as RankingResponse;
    expect(today.entries.length).toBe(0);
    expect(all.entries.length).toBe(2);
  });
});
