import { useEffect, useState } from 'react';
import { DAY_MS, kstBoardDate, kstBoardHours, kstDateKey } from '../../engine/kst';
import { getLocalRank, localRankingApi } from '../../net/rankingIo';
import { deviceId, useRank } from './ranking';

interface DayRow { rank: number; name: string; rounds: number; pnl: number }
interface DayTop { date: string; opensAt: number; final: boolean; rows: DayRow[] }
interface DayPage extends DayTop { archive: boolean; me: DayRow | null }

/** 탭을 열기 전에도 로컬 워커가 오늘 장부를 읽을 수 있는지 확인한다. */
export function useDayBoard(open: boolean, selected: boolean) {
  const [available, setAvailable] = useState(false);
  const [yesterday, setYesterday] = useState(false);
  const [page, setPage] = useState<DayPage | null>(null);
  const posts = useRank(s => selected ? s.posts : 0);

  useEffect(() => {
    if (!open || !localRankingApi) {
      setAvailable(false);
      setPage(null);
      setYesterday(false);
      return;
    }
    let request = 0;
    let timer: number;
    const hide = () => {
      setAvailable(false);
      setPage(null);
      if (useRank.getState().tab === 'day') useRank.setState({ tab: 'pnl' });
    };
    const offline = () => {
      request++;
      window.clearTimeout(timer);
      hide();
    };
    async function load() {
      window.clearTimeout(timer);
      const current = ++request;
      if (navigator.onLine === false) return hide();
      const now = Date.now();
      try {
        const currentBoard = await getLocalRank<DayTop>(selected && !yesterday ? '/day' : '/day?limit=1');
        if (current !== request) return;
        if (currentBoard.final && yesterday) {
          setYesterday(false);
          return;
        }
        if (selected) {
          const top = yesterday
            ? await getLocalRank<DayTop>('/day?date=' + kstDateKey(currentBoard.opensAt - DAY_MS))
            : currentBoard;
          if (current !== request) return;
          const params = new URLSearchParams({ date: top.date, deviceId: deviceId() });
          const { me } = await getLocalRank<{ me: DayRow | null }>('/day/me?' + params);
          if (current !== request) return;
          setPage({ ...top, me, archive: yesterday });
        }
        setAvailable(true);
      } catch {
        if (current !== request) return;
        hide();
      }
      if (current === request) {
        const { opensAt, closesAt } = kstBoardHours(kstBoardDate(now));
        const cutoff = now < closesAt ? closesAt : opensAt + DAY_MS;
        timer = window.setTimeout(load, Math.max(0, Math.min(30_000, cutoff - Date.now())));
      }
    }
    setPage(null);
    void load();
    window.addEventListener('online', load);
    window.addEventListener('offline', offline);
    return () => {
      request++;
      window.clearTimeout(timer);
      window.removeEventListener('online', load);
      window.removeEventListener('offline', offline);
    };
  }, [open, selected, yesterday, posts]);

  return { available, page, setYesterday };
}

function Row({ row, mine = false }: { row: DayRow; mine?: boolean }) {
  const amount = row.pnl.toLocaleString('ko-KR') + ' 도토리';
  return <div role={mine ? undefined : 'listitem'} className={'rk-row ' + (mine ? 'me mine' : 'top' + row.rank)}>
    <i className="no">{row.rank}</i>
    <span className="who"><b>{row.name}{mine && <em>나</em>}</b><small>{row.rounds}판</small></span>
    <b className="val">{amount}</b>
  </div>;
}

export function DayBoard({ board }: { board: ReturnType<typeof useDayBoard> }) {
  const { page, setYesterday } = board;
  const closed = page?.final && !page.archive;
  const title = closed ? `${Number(page.date.slice(5, 7))}월 ${Number(page.date.slice(8))}일 마감` : page?.archive ? '어제 전광판' : '오늘 전광판';
  return <>
    <div className="rk-period rk-day-period">
      <p className="rk-title">{title}{closed && <small role="status">08시에 다시 연다</small>}</p>
      {page && !closed && <button className="rk-link" onClick={() => setYesterday(!page.archive)}>{page.archive ? '오늘' : '어제'}</button>}
    </div>
    <div className="rk-list" role="list" aria-label="수익금 순위" aria-busy={!page}>
      {!page && <p className="rk-empty" role="status">장부 펴는 중</p>}
      {page?.rows.length === 0 && <p className="rk-empty">빈 전광판</p>}
      {page?.rows.map((row, i) => <Row key={i} row={row} />)}
    </div>
    {page?.me && <Row row={page.me} mine />}
  </>;
}
