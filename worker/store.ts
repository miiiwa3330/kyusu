// ランキングの保存先。API はこの形にだけ頼る（テストではメモリの版を使う）
export interface ScoreRow {
  runId: string;
  name: string;
  score: number;
  day: string;
  inspected: number;
  maxCombo: number;
  best: string | null;
  createdAt: number;
}

export interface Store {
  /** 同じ runId がすでにあれば 'duplicate' */
  insert(row: ScoreRow): Promise<'ok' | 'duplicate'>;
  /** day が null なら全期間 */
  top(day: string | null, limit: number): Promise<ScoreRow[]>;
  /** その点数が何位か（同点は同じ順位） */
  rank(day: string | null, score: number): Promise<number>;
}

interface DbRow {
  run_id: string;
  name: string;
  score: number;
  day: string;
  inspected: number;
  max_combo: number;
  best: string | null;
  created_at: number;
}

const fromDb = (r: DbRow): ScoreRow => ({
  runId: r.run_id,
  name: r.name,
  score: r.score,
  day: r.day,
  inspected: r.inspected,
  maxCombo: r.max_combo,
  best: r.best,
  createdAt: r.created_at,
});

export class D1Store implements Store {
  constructor(private db: D1Database) {}

  async insert(row: ScoreRow): Promise<'ok' | 'duplicate'> {
    const res = await this.db
      .prepare(
        `INSERT INTO scores (run_id, name, score, day, inspected, max_combo, best, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(run_id) DO NOTHING`,
      )
      .bind(row.runId, row.name, row.score, row.day, row.inspected, row.maxCombo, row.best, row.createdAt)
      .run();
    return res.meta.changes > 0 ? 'ok' : 'duplicate';
  }

  async top(day: string | null, limit: number): Promise<ScoreRow[]> {
    const stmt = day
      ? this.db.prepare('SELECT * FROM scores WHERE day = ? ORDER BY score DESC, created_at ASC LIMIT ?').bind(day, limit)
      : this.db.prepare('SELECT * FROM scores ORDER BY score DESC, created_at ASC LIMIT ?').bind(limit);
    const { results } = await stmt.all<DbRow>();
    return results.map(fromDb);
  }

  async rank(day: string | null, score: number): Promise<number> {
    const stmt = day
      ? this.db.prepare('SELECT COUNT(*) AS n FROM scores WHERE day = ? AND score > ?').bind(day, score)
      : this.db.prepare('SELECT COUNT(*) AS n FROM scores WHERE score > ?').bind(score);
    const row = await stmt.first<{ n: number }>();
    return (row?.n ?? 0) + 1;
  }
}

export class MemoryStore implements Store {
  rows: ScoreRow[] = [];
  async insert(row: ScoreRow) {
    if (this.rows.some((r) => r.runId === row.runId)) return 'duplicate' as const;
    this.rows.push(row);
    return 'ok' as const;
  }
  async top(day: string | null, limit: number) {
    return this.rows
      .filter((r) => !day || r.day === day)
      .sort((a, b) => b.score - a.score || a.createdAt - b.createdAt)
      .slice(0, limit);
  }
  async rank(day: string | null, score: number) {
    return this.rows.filter((r) => (!day || r.day === day) && r.score > score).length + 1;
  }
}
