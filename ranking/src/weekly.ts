import { DAY_MS, kstDayStart, kstWeekClose, kstWeekKey } from '../../src/engine/kst';
import type { Submit } from './verify';

export const WEEK = { graceMs: 5 * 60_000, keepWeeks: 12, topMax: 100 };

export function weekForTrade(exitTs: number, now: number): string | null {
  if (!Number.isFinite(exitTs)) return null;
  const week = kstWeekKey(exitTs);
  return kstDayStart(week) <= now && now < kstWeekClose(week) + WEEK.graceMs ? week : null;
}

/** 바로 앞에 붙은 물리적 줄. 공동 순위에서도 줄의 순서는 있다. */
export function aboveOf(rows: { value: number; at: number }[], mine: number | null) {
  if (mine === null || mine < 1 || mine >= rows.length) return null;
  return { index: mine - 1, gap: rows[mine - 1].value - rows[mine].value + 1 };
}

export function parseWeek(key: string | null, now: number): string | null {
  if (key === null) return kstWeekKey(now);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return null;
  const start = kstDayStart(key);
  return Number.isFinite(start) && kstWeekKey(start) === key ? key : null;
}

const rankedRow = `SELECT name, value, 1 + (
  SELECT COUNT(*) FROM weekly_pnl WHERE week = w.week AND value > w.value
) AS rank FROM weekly_pnl w WHERE week = ?1`;

export function weeklyWrites(db: D1Database, week: string, s: Submit, now: number) {
  const mine = db.prepare(rankedRow + ' AND device = ?2').bind(week, s.deviceId);
  const write = db.prepare(`INSERT INTO weekly_pnl (week, device, name, value, detail, created_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(week, device) DO UPDATE SET
    name = excluded.name, value = excluded.value, detail = excluded.detail, created_at = excluded.created_at
    WHERE excluded.value > weekly_pnl.value`).bind(week, s.deviceId, s.name, s.value, JSON.stringify(s.detail), now);
  return [mine, write, mine];
}

export async function weekTop(db: D1Database, week: string, limit: number, now: number) {
  const { results } = await db.prepare(`SELECT RANK() OVER (ORDER BY value DESC) AS rank,
    name, value, detail, created_at AS at FROM weekly_pnl WHERE week = ?
    ORDER BY value DESC, created_at ASC, device ASC LIMIT ?`).bind(week, limit)
    .all<{ rank: number; name: string; value: number; detail: string; at: number }>();
  const closesAt = kstWeekClose(week);
  return { week, closesAt, final: now >= closesAt + WEEK.graceMs, rows: results.map(r => ({ ...r, detail: JSON.parse(r.detail) })) };
}

export async function weekMe(db: D1Database, week: string, device: string) {
  const mine = 'SELECT value FROM weekly_pnl WHERE week = ?1 AND device = ?2';
  const [me, above, bottom] = await db.batch<{ rank: number; name: string; value: number }>([
    db.prepare(rankedRow + ' AND device = ?2').bind(week, device),
    db.prepare(rankedRow + ` AND value > (${mine}) ORDER BY value ASC, created_at DESC, device DESC LIMIT 1`).bind(week, device),
    db.prepare(rankedRow + ` AND NOT EXISTS (${mine}) ORDER BY value ASC, created_at DESC, device DESC LIMIT 1`).bind(week, device),
  ]);
  const last = bottom.results[0];
  return { week, closesAt: kstWeekClose(week), me: me.results[0] ?? null, above: above.results[0] ?? null,
    bottom: last ? { rank: last.rank, value: last.value } : null };
}

export function pruneWeeks(db: D1Database, now: number) {
  return db.prepare('DELETE FROM weekly_pnl WHERE week < ?').bind(kstWeekKey(now - WEEK.keepWeeks * 7 * DAY_MS));
}
