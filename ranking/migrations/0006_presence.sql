-- 숲 단타방: 지금 판을 든 손님(재미 확장 5단계, src/presence.ts). 손님 한 명에 한 줄, 거래 이력은 쌓지 않는다.
CREATE TABLE IF NOT EXISTS position_presence (
  owner_hash TEXT PRIMARY KEY,     -- 게시 중에만 쓰는 비밀값의 SHA-256(비밀값은 저장하지 않는다)
  alias TEXT NOT NULL,             -- 서버가 붙인 숲 별명(닫으면 비운다)
  market TEXT NOT NULL,
  dir INTEGER NOT NULL,            -- 1 | -1 (닫으면 0)
  lev INTEGER NOT NULL,
  held_sec INTEGER NOT NULL,       -- 게임 시계로 든 시간(초)
  last_seen_ms INTEGER NOT NULL,   -- 서버가 받은 시각. 수명은 이것으로만 잰다
  seq INTEGER NOT NULL,            -- 늦게 온 요청이 줄을 되살리지 못하게 하는 순번
  closed INTEGER NOT NULL DEFAULT 0,
  win_start_ms INTEGER NOT NULL,   -- 1분 한도의 창
  win_n INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS position_presence_open ON position_presence (closed, last_seen_ms DESC);
