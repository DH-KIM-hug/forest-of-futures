import { DAY_MS, kstBoardDate, kstBoardForRound, kstBoardHours, kstDateKey, kstDayStart } from '../../src/engine/kst';
import type { TradeDetail } from './verify';

const GRACE_MS = 5 * 60_000;
export function dayForTrade(trade: TradeDetail, receivedAt: number) {
  const session = kstBoardForRound(trade.entryTs, trade.exitTs);
  return session && receivedAt < session.closesAt + GRACE_MS ? session.date : null;
}

export function queryDate(key: string | null, now: number) {
  if (key === null) return kstBoardDate(now);
  if (key === 'yesterday') return kstDateKey(now - DAY_MS);
  const start = kstDayStart(key);
  return /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(start) && key <= kstBoardDate(now) && kstDateKey(start) === key ? key : null;
}

export function dayPeriod(date: string, now: number) {
  const { opensAt, closesAt } = kstBoardHours(date);
  return { date, opensAt, closesAt, final: now >= closesAt };
}

export function dayWrites(db: D1Database, date: string, device: string, name: string, roundId: string, pnl: number) {
  const ranks = db.prepare(`SELECT
    1 + (SELECT COUNT(*) FROM day_session_pnl WHERE date = t.date AND pnl > t.pnl) AS rank
    FROM day_session_pnl t WHERE date = ? AND device = ?`).bind(date, device);
  // 집계와 판 번호 기록은 반드시 같은 D1 batch에서 실행한다.
  const add = db.prepare(`INSERT INTO day_session_pnl (date, device, name, pnl, rounds)
    SELECT ?1, ?2, ?3, ?4, 1 WHERE NOT EXISTS (
      SELECT 1 FROM day_session_rounds WHERE device = ?2 AND round_id = ?5)
    ON CONFLICT (date, device) DO UPDATE SET name = excluded.name,
      pnl = day_session_pnl.pnl + excluded.pnl,
      rounds = day_session_pnl.rounds + 1`).bind(date, device, name, pnl, roundId);
  const remember = db.prepare('INSERT INTO day_session_rounds (device, round_id) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(device, roundId);
  const rename = db.prepare('UPDATE day_session_pnl SET name = ?1 WHERE date = ?2 AND device = ?3 AND name <> ?1').bind(name, date, device);
  return [ranks, add, remember, ranks, rename];
}

interface DayRow { rank: number; name: string; pnl: number; rounds: number }
const columns = 'rank, name, pnl, rounds';
const ranked = `SELECT device, name, pnl, rounds, RANK() OVER (ORDER BY pnl DESC) AS rank
  FROM day_session_pnl WHERE date = ?1`;

export async function dayTop(db: D1Database, date: string, limit: number) {
  const { results } = await db.prepare(`SELECT ${columns} FROM (${ranked})
    ORDER BY pnl DESC, device LIMIT ?2`).bind(date, limit).all<DayRow>();
  return results;
}

export async function dayMe(db: D1Database, date: string, device: string) {
  const { results } = await db.prepare(`WITH places AS (
    SELECT *, LAG(device) OVER (ORDER BY pnl DESC, device) AS above FROM (${ranked})
  ) SELECT ${columns}, device = ?2 AS mine FROM places
    WHERE device = ?2 OR device = (SELECT above FROM places WHERE device = ?2)`)
    .bind(date, device).all<DayRow & { mine: number }>();
  const row = (mine: number) => {
    const found = results.find(r => r.mine === mine);
    if (!found) return null;
    const { mine: _, ...publicRow } = found;
    return publicRow;
  };
  return { me: row(1), above: row(0) };
}
