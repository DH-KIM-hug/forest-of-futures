import { useEffect } from 'react';
import { useGame } from '../../store/gameStore';
import { localWeekApi } from '../../net/rankingIo';
import { useUnlock } from './rankUnlock';
import { rankOffReason } from './ranking';
import { clearWeekMe, refreshWeekMe, useWeek, WEEK_CACHE_MS, weekGapLine } from './weekly';

export function WeekGapChip() {
  const unlocked = useUnlock(s => !!s.rec);
  const eligible = useGame(s => rankOffReason(s.net) === null) && unlocked && localWeekApi;
  const { me, at } = useWeek();
  useEffect(() => {
    if (!eligible) return;
    const refresh = () => { void refreshWeekMe(); };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', clearWeekMe);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', clearWeekMe);
    };
  }, [eligible]);
  useEffect(() => {
    if (!eligible || !at) return;
    const expiry = Math.min(at + WEEK_CACHE_MS, me && me.closesAt > at ? me.closesAt : Infinity);
    const timer = window.setTimeout(() => { void refreshWeekMe(); }, Math.max(0, expiry - Date.now()));
    return () => window.clearTimeout(timer);
  }, [eligible, at, me]);
  const line = eligible && Date.now() < at + WEEK_CACHE_MS && me && Date.now() < me.closesAt && weekGapLine(me, unlocked);
  return line ? <p className="rk-week-gap" role="status">{line}</p> : null;
}
