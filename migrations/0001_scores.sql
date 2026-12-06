-- ランキングの記録。点数はサーバーで遊びを再計算した値（docs/tech/api.md）
CREATE TABLE scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_id TEXT NOT NULL UNIQUE,      -- 遊びの券の番号。同じ券で 2 回は載せない
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  day TEXT NOT NULL,                -- 日本時間の日付（YYYY-MM-DD）。「今日」のランキングに使う
  inspected INTEGER NOT NULL,       -- 判定した数
  max_combo INTEGER NOT NULL,
  best TEXT,                        -- 出荷したいちばん高い品の呼び名
  created_at INTEGER NOT NULL       -- ミリ秒
);
CREATE INDEX scores_day_score ON scores (day, score DESC);
CREATE INDEX scores_score ON scores (score DESC);
