-- 본편에서 닫은 판의 한국 날짜별 장부
CREATE TABLE IF NOT EXISTS day_totals (
  date TEXT NOT NULL,
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  pnl REAL NOT NULL,
  margin REAL NOT NULL CHECK (margin > 0),
  rounds INTEGER NOT NULL,
  roe REAL GENERATED ALWAYS AS (pnl / margin) VIRTUAL,
  PRIMARY KEY (date, device)
);
CREATE INDEX IF NOT EXISTS day_pnl_rank ON day_totals (date, pnl DESC, device);
CREATE INDEX IF NOT EXISTS day_roe_rank ON day_totals (date, roe DESC, device);

CREATE TABLE IF NOT EXISTS day_rounds (
  device TEXT NOT NULL,
  round_id TEXT NOT NULL,
  PRIMARY KEY (device, round_id)
);
