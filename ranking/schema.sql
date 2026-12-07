-- 선물의 숲 랭킹: 판마다 기기당 최고 기록 한 줄.
CREATE TABLE IF NOT EXISTS scores (
  board TEXT NOT NULL,           -- networth | roe | pnl
  device TEXT NOT NULL,          -- 익명 기기 번호(앱이 만든 무작위 값)
  name TEXT NOT NULL,            -- 닉네임(1~18자: 별명 12자 + 장부 번호 " #0417")
  value REAL NOT NULL,
  detail TEXT NOT NULL,          -- JSON: 거래 요약 또는 생 요약
  created_at INTEGER NOT NULL,
  PRIMARY KEY (board, device)
);
CREATE INDEX IF NOT EXISTS scores_board_value ON scores (board, value DESC);
CREATE TABLE IF NOT EXISTS submits (
  device TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL
);
-- U-59 파산 소식(「오늘 망한 자들」). 시세로 검증하지 않는 재미용 줄
CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  cause TEXT NOT NULL,           -- liq | interest | overdue | noLender
  coin TEXT, dir INTEGER, lev INTEGER,
  loss REAL NOT NULL, peak REAL NOT NULL,
  ending TEXT,                   -- 라이트 엔딩 제목
  lite INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS events_at ON events (created_at DESC);
CREATE TABLE IF NOT EXISTS event_submits (
  device TEXT PRIMARY KEY,
  last_at INTEGER NOT NULL
);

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
