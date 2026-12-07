-- 08시 개장 이후에 들어가 22시 전에 닫은 본편 거래의 순손익.
CREATE TABLE IF NOT EXISTS day_session_pnl (
  date TEXT NOT NULL,
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  pnl REAL NOT NULL,
  rounds INTEGER NOT NULL,
  PRIMARY KEY (date, device)
);
CREATE INDEX IF NOT EXISTS day_session_rank ON day_session_pnl (date, pnl DESC, device);

CREATE TABLE IF NOT EXISTS day_session_rounds (
  device TEXT NOT NULL,
  round_id TEXT NOT NULL,
  PRIMARY KEY (device, round_id)
);

-- 이전 합계에는 판별 진입/정리 시각이 없어 새 장으로 이월할 수 없다.
DROP TABLE IF EXISTS day_totals;
DROP TABLE IF EXISTS day_rounds;
