import { create } from 'zustand';
import { getWeekRank } from '../../net/rankingIo';
import { isRankUnlocked } from './rankUnlock';
import { deviceId, type TopRow } from './ranking';

type Place = { rank: number; value: number };
export interface WeekMe {
  week: string;
  closesAt: number;
  me: (Place & { name: string }) | null;
  above: (Place & { name: string }) | null;
  bottom: Place | null;
}
export interface WeekTop { week: string; closesAt: number; final: boolean; rows: TopRow[] }
export const fetchWeekTop = (week?: string): Promise<WeekTop> =>
  getWeekRank(week ? '/week?week=' + encodeURIComponent(week) : '/week');
export const fetchWeekMe = (week?: string): Promise<WeekMe> =>
  getWeekRank('/week/me?' + new URLSearchParams({ deviceId: deviceId(), ...(week && { week }) }));

export const WEEK_CACHE_MS = 30_000;
export const useWeek = create<{ me: WeekMe | null; at: number; off: boolean }>(() => ({ me: null, at: 0, off: false }));
let pending: Promise<void> | undefined;
let version = 0;

export function clearWeekMe() {
  version++;
  pending = undefined;
  useWeek.setState({ me: null, at: 0, off: true });
}

export async function refreshWeekMe(force = false): Promise<void> {
  if (!isRankUnlocked() || globalThis.navigator?.onLine === false) return clearWeekMe();
  const { me, at } = useWeek.getState();
  const now = Date.now();
  if (!force && me && now < Math.min(at + WEEK_CACHE_MS, me.closesAt)) return;
  if (me && now >= Math.min(at + WEEK_CACHE_MS, me.closesAt)) useWeek.setState({ me: null });
  if (pending && !force) return pending;
  const request = ++version;
  pending = fetchWeekMe().then(result => {
    if (request === version) useWeek.setState({ me: result, at: Date.now(), off: false });
  }).catch(() => {
    if (request === version) useWeek.setState({ me: null, at: Date.now(), off: true });
  }).finally(() => { if (request === version) pending = undefined; });
  return pending;
}

export function weekGapLine(w: WeekMe | null, rankUnlocked: boolean): string | null {
  if (!rankUnlocked || !w || globalThis.navigator?.onLine === false) return null;
  if (w.me) return w.above
    ? `윗줄까지 ${(w.above.value - w.me.value + 1).toLocaleString('ko-KR')} 도토리`
    : '이번 주 맨 윗줄';
  return w.bottom ? `맨 아랫줄 ${w.bottom.value.toLocaleString('ko-KR')} 도토리` : '이번 주 전광판은 비어 있다';
}
