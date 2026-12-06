// API。点数はブラウザの言い値を使わず、券の種と判定の記録から計算し直して保存する
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import {
  RANKING_LIMIT,
  TICKET_TTL_MS,
  jstDay,
  sanitizeName,
  type RankingResponse,
  type RunStartResponse,
  type ScoreSubmitResponse,
} from '../src/core/api';
import { kyusuLabel, kyusuAt } from '../src/core/kyusu';
import { replayRun, validateActions } from '../src/core/run';
import { randomHex, signTicket, verifyTicket } from './token';
import type { Store } from './store';

export interface AppDeps {
  store: (env: Env) => Store;
  now?: () => number;
}

type Ctx = { Bindings: Env };

const clientIp = (req: Request) => req.headers.get('cf-connecting-ip') ?? 'local';

async function limited(limiter: RateLimit | undefined, key: string): Promise<boolean> {
  if (!limiter) return false;
  const { success } = await limiter.limit({ key });
  return !success;
}

export function createApp(deps: AppDeps) {
  const now = deps.now ?? (() => Date.now());
  const app = new Hono<Ctx>().basePath('/api');

  app.post('/runs', async (c) => {
    if (!c.env.RUN_SECRET) return c.json({ error: 'RUN_SECRET が設定されていない' }, 503);
    if (await limited(c.env.RUN_LIMITER, clientIp(c.req.raw))) return c.json({ error: '少し待ってから' }, 429);
    const ticket = { id: randomHex(12), seed: randomHex(8), iat: now() };
    const token = await signTicket(ticket, c.env.RUN_SECRET);
    return c.json<RunStartResponse>({ token, seed: ticket.seed });
  });

  app.post('/scores', bodyLimit({ maxSize: 64 * 1024 }), async (c) => {
    if (!c.env.RUN_SECRET) return c.json({ error: 'RUN_SECRET が設定されていない' }, 503);
    if (await limited(c.env.SCORE_LIMITER, clientIp(c.req.raw))) return c.json({ error: '少し待ってから' }, 429);
    const body = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return c.json({ error: 'JSON ではない' }, 400);

    const ticket = await verifyTicket(body.token, c.env.RUN_SECRET);
    if (!ticket) return c.json({ error: '券が正しくない' }, 400);
    const t = now();
    const elapsed = t - ticket.iat;
    if (elapsed < 0 || elapsed > TICKET_TTL_MS) {
      return c.json<ScoreSubmitResponse>({ accepted: false, reason: '時間が経ちすぎた記録は載せられない' });
    }
    const invalid = validateActions(ticket.seed, body.actions, { elapsedMs: elapsed });
    if (invalid) return c.json({ error: `記録がおかしい：${invalid}` }, 400);

    const actions = body.actions as Parameters<typeof replayRun>[1];
    const state = replayRun(ticket.seed, actions);
    if (state.score <= 0) {
      return c.json<ScoreSubmitResponse>({ accepted: false, reason: '0円以下の記録は載せない', score: state.score });
    }
    const day = jstDay(t);
    const best = state.bestShipped ? kyusuLabel(kyusuAt(ticket.seed, state.bestShipped.index)) : null;
    const store = deps.store(c.env);
    const res = await store.insert({
      runId: ticket.id,
      name: sanitizeName(body.name),
      score: state.score,
      day,
      inspected: state.inspected,
      maxCombo: state.maxCombo,
      best,
      createdAt: t,
    });
    if (res === 'duplicate') return c.json<ScoreSubmitResponse>({ accepted: false, reason: 'この回はもう載っている' });
    const [rankToday, rankAll] = await Promise.all([store.rank(day, state.score), store.rank(null, state.score)]);
    return c.json<ScoreSubmitResponse>({ accepted: true, score: state.score, rankToday, rankAll });
  });

  app.get('/ranking', async (c) => {
    const period = c.req.query('period') === 'all' ? 'all' : 'today';
    const day = jstDay(now());
    const rows = await deps.store(c.env).top(period === 'all' ? null : day, RANKING_LIMIT);
    // 同点は同じ順位
    let rank = 0;
    let prev = Number.NaN;
    const entries = rows.map((r, i) => {
      if (r.score !== prev) rank = i + 1;
      prev = r.score;
      return { rank, name: r.name, score: r.score, inspected: r.inspected, maxCombo: r.maxCombo, best: r.best };
    });
    c.header('Cache-Control', 'public, max-age=10');
    return c.json<RankingResponse>({ period, day, entries });
  });

  app.notFound((c) => c.json({ error: 'not found' }, 404));
  return app;
}
