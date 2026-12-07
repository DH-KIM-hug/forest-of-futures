export const KST_MS = 9 * 3_600_000;
export const DAY_MS = 86_400_000;

export function kstDateKey(ms: number): string {
  return new Date(ms + KST_MS).toISOString().slice(0, 10);
}

export function kstDayStart(key: string): number {
  return Date.parse(key + 'T00:00:00+09:00');
}

export function kstWeekKey(ms: number): string {
  const day = Math.floor((ms + KST_MS) / DAY_MS);
  const sinceMonday = ((day + 3) % 7 + 7) % 7;
  return kstDateKey((day - sinceMonday) * DAY_MS - KST_MS);
}

export function kstWeekClose(week: string): number {
  return kstDayStart(week) + 7 * DAY_MS;
}

const HOUR_MS = 3_600_000;
const BOARD_OPEN = 8 * HOUR_MS;
const BOARD_CLOSE = 22 * HOUR_MS;

/** 다음 날 08시까지 같은 장부를 본다. */
export const kstBoardDate = (ms: number) => kstDateKey(ms - BOARD_OPEN);

export function kstBoardHours(date: string) {
  const midnight = kstDayStart(date);
  return { opensAt: midnight + BOARD_OPEN, closesAt: midnight + BOARD_CLOSE };
}

export function kstBoardForRound(entryTs: number, exitTs: number) {
  const date = kstDateKey(exitTs);
  const { opensAt, closesAt } = kstBoardHours(date);
  return opensAt <= entryTs && entryTs < exitTs && exitTs < closesAt ? { date, closesAt } : null;
}
