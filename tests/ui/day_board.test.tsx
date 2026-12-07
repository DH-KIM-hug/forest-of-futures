// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as io from '../../src/net/rankingIo';
import { RankBoard } from '../../src/ui/proto/RankingBoard';
import { useRank } from '../../src/ui/proto/ranking';
import { __setUnlockForTest } from '../../src/ui/proto/rankUnlock';

const settings = vi.hoisted(() => ({ local: true }));
vi.mock('../../src/net/rankingIo', async original => ({
  ...await original<typeof import('../../src/net/rankingIo')>(),
  get localRankingApi() { return settings.local; },
  getRank: vi.fn(async () => ({ rows: [], me: null })),
  getLocalRank: vi.fn(),
}));

let root: Root;
let host: HTMLElement;
const day = '2026-12-07';
const now = Date.parse(day + 'T12:00:00+09:00');
const get = vi.mocked(io.getLocalRank);
const tab = () => host.querySelector<HTMLButtonElement>('[data-rank-tab="day"]');
const button = (label: string) => [...host.querySelectorAll('button')].find(el => el.textContent === label)!;
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  settings.local = true;
  get.mockReset();
  __setUnlockForTest({ at: 1, cheered: true, why: 'past' });
  useRank.setState({ open: true, tab: 'pnl', name: '밤송이' });
  host = document.body.appendChild(document.createElement('div'));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('오늘 탭에는 순손익을 붙이고 어제 장부도 읽는다', async () => {
  const mine = { name: '솔방울', pnl: -200, rounds: 2, rank: 1 };
  get.mockImplementation(async path => path.startsWith('/day/me') ? { me: mine, above: null } :
    { date: path.includes('date=') ? '2026-12-06' : day, opensAt: now - 4 * 3_600_000, final: path.includes('date='), rows: [mine] });
  await act(async () => root.render(<RankBoard />));
  await act(async () => tab()!.click());
  expect(host.textContent).toContain('오늘 전광판');
  expect(host.textContent).toContain('-200 도토리');
  expect(host.querySelector('[aria-label="수익금 순위"]')).not.toBeNull();
  expect(host.querySelector('[aria-label="순위 기준"]')).toBeNull();
  expect(host.textContent).not.toContain('08시에 다시 연다');
  await act(async () => button('어제').click());
  expect(host.textContent).toContain('어제 전광판');
  expect(get.mock.calls.at(-1)?.[0]).toContain('date=2026-12-06');
  expect(host.querySelector('.mine')?.textContent).toContain('2판');
});

it('22시에는 마감 순위로 돌아오고 다음 08시 정각에 빈 장부를 연다', async () => {
  const close = Date.parse(day + 'T22:00:00+09:00'), nextOpen = close + 10 * 3_600_000;
  vi.setSystemTime(close - 1);
  const row = { name: '솔방울', pnl: 700, rounds: 1, rank: 1 };
  get.mockImplementation(async path => {
    if (path.startsWith('/day/me')) return { me: null };
    const archive = path.includes('date=');
    return { date: archive ? '2026-12-06' : Date.now() < nextOpen ? day : '2026-12-08',
      opensAt: close - 14 * 3_600_000, final: archive || Date.now() >= close && Date.now() < nextOpen,
      rows: Date.now() < nextOpen ? [row] : [] };
  });
  await act(async () => root.render(<RankBoard />));
  await act(async () => tab()!.click());
  await act(async () => button('어제').click());
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(host.textContent).toContain('12월 7일 마감');
  expect(host.textContent).toContain('08시에 다시 연다');
  expect(host.textContent).toContain('700 도토리');
  expect(button('어제')).toBeUndefined();
  vi.setSystemTime(nextOpen - 1);
  await act(async () => window.dispatchEvent(new Event('online')));
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(host.textContent).toContain('빈 전광판');
  expect(host.textContent).not.toContain('08시에 다시 연다');
  expect(get.mock.calls.at(-1)?.[0]).toContain('date=2026-12-08');
});

it('워커가 없거나 연결이 끊기면 오늘 탭을 숨기고 재연결 뒤 복구한다', async () => {
  get.mockRejectedValue(new Error('404'));
  await act(async () => root.render(<RankBoard />));
  expect(tab()).toBeNull();
  get.mockResolvedValue({ rows: [] });
  await act(async () => window.dispatchEvent(new Event('online')));
  expect(tab()).not.toBeNull();
  await act(async () => tab()!.click());
  expect(host.textContent).toContain('빈 전광판');
  vi.stubGlobal('navigator', { onLine: false });
  await act(async () => window.dispatchEvent(new Event('offline')));
  expect(tab()).toBeNull();
  expect(useRank.getState().tab).toBe('pnl');
  expect(host.textContent).not.toContain('빈 전광판');
});

it('로컬 워커를 지정하지 않으면 오늘 장부를 요청하지 않는다', async () => {
  settings.local = false;
  await act(async () => root.render(<RankBoard />));
  expect(tab()).toBeNull();
  expect(get).not.toHaveBeenCalled();
});
