// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGame } from '../../src/store/gameStore';
import { getWeekRank } from '../../src/net/rankingIo';
import { RankBoard } from '../../src/ui/proto/RankingBoard';
import { useRank } from '../../src/ui/proto/ranking';
import { __setUnlockForTest } from '../../src/ui/proto/rankUnlock';
import { clearWeekMe, refreshWeekMe, WEEK_CACHE_MS } from '../../src/ui/proto/weekly';
import { WeekGapChip } from '../../src/ui/proto/WeekGapChip';

vi.mock('../../src/net/rankingIo', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/net/rankingIo')>(),
  localWeekApi: true, getWeekRank: vi.fn(),
  // 전광판 화면을 열면 오늘 전광판도 읽으러 간다: 시험에서는 운영 서버에 닿지 않게 막는다
  getLocalRank: vi.fn(async () => { throw new Error('offline'); }),
}));

const week = '2026-11-30';
const closesAt = Date.parse('2026-12-07T00:00:00+09:00');
const me = { week, closesAt, me: { name: '솔방울', rank: 2, value: 300 }, above: { name: '밤송이', rank: 1, value: 500 }, bottom: null };
const get = vi.mocked(getWeekRank);
let host: HTMLElement;
let root: Root;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(closesAt - 183_600_000);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  get.mockReset();
  clearWeekMe();
  __setUnlockForTest({ at: 1, cheered: true, why: 'past' });
  useGame.setState(s => ({ net: { ...s.net, source: 'hl', fallback: false } }));
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('전광판이 꺼졌다 돌아오면 다시 읽고, 지난주 내 자리까지 본다', async () => {
  useRank.setState({ open: true, tab: 'week', name: '솔방울' });
  get.mockRejectedValueOnce(new Error('404'));
  await act(async () => root.render(<RankBoard />));
  expect(host.textContent).toContain('전광판이 꺼져 있다');
  expect(host.querySelector('[data-rank-row]')).toBeNull();
  const rows = [{ rank: 1, name: '밤송이', value: 500, detail: null, at: 1000 }];
  get.mockResolvedValueOnce({ week, closesAt, final: false, rows }).mockResolvedValueOnce(me);
  await act(async () => host.querySelector<HTMLButtonElement>('.rk-empty button')!.click());
  expect(host.querySelector('.rk-period')?.textContent).toContain('마감 2일 3시간');
  expect(host.querySelector('[data-rank-me="2"]')?.textContent).toContain('솔방울');
  get.mockResolvedValueOnce({ week: '2026-11-23', closesAt: closesAt - 604_800_000, final: true, rows: [] })
    .mockResolvedValueOnce({ ...me, me: null });
  await act(async () => host.querySelector<HTMLButtonElement>('.rk-period button')!.click());
  expect(get.mock.calls.at(-2)?.[0]).toBe('/week?week=2026-11-23');
  expect(get.mock.calls.at(-1)?.[0]).toContain('week=2026-11-23');
  expect(host.querySelector('.rk-period small')?.textContent).toBe('마감');
  expect(host.querySelector('[data-rank-me]')).toBeNull();
});

it('칩은 30초 안에는 재사용하고 늦게 도착한 낡은 응답을 버린다', async () => {
  get.mockResolvedValueOnce(me);
  await act(async () => root.render(<WeekGapChip />));
  expect(host.textContent).toBe('윗줄까지 201 도토리');
  await refreshWeekMe();
  expect(get).toHaveBeenCalledTimes(1);
  let finish!: (data: unknown) => void;
  get.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  await act(async () => { await vi.advanceTimersByTimeAsync(WEEK_CACHE_MS); });
  expect(host.textContent).toBe('');
  get.mockResolvedValueOnce({ ...me, above: null });
  await act(async () => refreshWeekMe(true));
  await act(async () => finish(me));
  expect(host.textContent).toBe('이번 주 맨 윗줄');
  await act(async () => { window.dispatchEvent(new Event('offline')); });
  expect(host.textContent).toBe('');
});
