
-- 주간 전광판: 기기마다 한 주에 한 판 최고 수익금
CREATE TABLE IF NOT EXISTS weekly_pnl (
  week TEXT NOT NULL,
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  value REAL NOT NULL,
  detail TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (week, device)
);
CREATE INDEX IF NOT EXISTS weekly_pnl_rank ON weekly_pnl (week, value DESC, created_at ASC);
