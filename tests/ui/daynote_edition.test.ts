import { describe, expect, it, vi } from 'vitest';
import type { NetInfo } from '../../src/store/gameStore';
import { dayBars, pushDayTick, resetDay, type MinBar } from '../../src/ui/dayHistory';
import { coinArticles, composeEdition, hasNewsFeed } from '../../src/ui/proto/lite/daynoteEdition';
import { flyNoticeAfterClose } from '../../src/ui/proto/lite/liteUnlock';

const minute = 60_000;
const now = new Date(2026, 10, 29, 12, 0).getTime();
const markets = [{ id: 'DTC', name: '도토코인' }, { id: 'BTH', name: '밤더리움' }, { id: 'MDT', name: '멍도토' }];
function bars(count: number, last: number): MinBar[] {
  return Array.from({ length: count }, (_, i) => {
    const c = i === count - 1 ? last : 100;
    return { t: now - (count - i) * minute, o: 100, h: Math.max(100, c), l: Math.min(100, c), c };
  });
}
const streak = [100, 100.1, 100.2, 100.25].map((c, i) => ({ ...bars(4, 100)[i], h: c, c }));

describe('도토리일보 시세 기사', () => {
  it('마감된 분봉으로 한 시간 급등, 십오 분 하락, 연속 상승을 각각 한 번 싣는다', () => {
    const stories = coinArticles(markets, { DTC: bars(60, 101), BTH: bars(15, 99.5), MDT: streak }, now);
    expect(stories.map((s) => s.title)).toEqual(['도토코인, 한 시간 새 껑충', '밤더리움, 십오 분 새 내림세', '멍도토, 분봉 종가 세 번 연속 상승']);
    expect(stories.map((s) => s.body.split('. ')[0])).toEqual([
      '오늘 12시 00분까지 한 시간 동안 1.00% 올랐다', '오늘 12시 00분까지 십오 분 동안 0.50% 내렸다', '오늘 12시 00분까지 삼 분 동안 0.25% 올랐다',
    ]);
    expect(stories.map((s) => s.title + s.body).join('')).not.toContain('·');
  });
  it('보이는 실제 코인 칩만 대상으로 삼는다', () => {
    const ids = ['FLY', 'JQQ', 'SMS', 'DTC'];
    expect(coinArticles(ids.map((id) => ({ id, name: id })), Object.fromEntries([...ids, 'MDT'].map((id) => [id, bars(60, 110)])), now).map((x) => x.id)).toEqual(['DTC']);
  });
  it('조용한 장과 기록 부족, 공백, 잘못된 가격, 아직 안 닫힌 분, 오래된 기록은 넘긴다', () => {
    const hole = bars(60, 100.7).filter((_, i) => i !== 50);
    const corrupt = bars(15, 95);
    corrupt[6].o = NaN;
    const flat = bars(60, 100);
    for (const sample of [[], flat, bars(14, 102), bars(60, 100.24), hole, corrupt,
      [...flat, { t: now, o: 100, h: 200, l: 100, c: 200 }],
      bars(15, 98).map((b) => ({ ...b, t: b.t - 2 * minute }))]) {
      expect(coinArticles(markets, { DTC: sample }, now)).toEqual([]);
    }
  });
  it('움직인 때가 자정을 넘기 전이면 어제의 실제 마감 시각을 인쇄한다', () => {
    const midnight = new Date(2026, 10, 30, 0, 1).getTime();
    const sample = bars(65, 100).map((b, i) => ({ ...b, t: b.t + midnight - now, c: i >= 61 ? 101.2 : 100, o: i >= 62 ? 101.2 : 100 }));
    // 뒤에 들어온 차분한 분은 해당 시각 기사보다 새 기사를 만들지 않는다.
    sample.splice(62, 1);
    expect(coinArticles(markets, { DTC: sample }, midnight)[0].body).toContain('어제 23시 58분');
  });
  it('서버 또는 직결의 정상 수신 시세에서만 인쇄한다', () => {
    const live: NetInfo = { source: 'server', conn: 'open', everConnected: true, stale: false, market: 'open', away: null };
    expect(hasNewsFeed(live)).toBe(true);
    expect(hasNewsFeed({ ...live, source: 'hl' })).toBe(true);
    for (const overrides of [{ source: 'sim' }, { source: 'replay' }, { fallback: true }, { conn: 'down' }, { stale: true }, { everConnected: false }, { market: 'halted' }] as Partial<NetInfo>[]) {
      expect(hasNewsFeed({ ...live, ...overrides })).toBe(false);
    }
  });
  it('따라잡기 틱도 서버의 분 경계에 넣고 정지 시세를 제외한다', () => {
    resetDay();
    const tick = { n: 126, p: { DTC: [101, 1, 0.5] as [number, number, number] }, st: 'open' as const };
    pushDayTick(tick, 13);
    pushDayTick({ ...tick, n: 127, p: { DTC: [103, 1, 0.5] } }, 13);
    pushDayTick({ ...tick, n: 180, st: 'halted' }, 13);
    expect(dayBars('DTC')).toEqual([{ t: 133_000, o: 101, h: 103, l: 101, c: 103 }]);
    resetDay();
  });
});

describe('날다람쥐 축제와 지면', () => {
  it('첫 실전 날다람쥐 마감에 예약한다. 한 번 읽은 공고는 다시 예약하지 않는다', () => {
    expect(flyNoticeAfterClose(undefined, 'DTC', false)).toBeUndefined();
    expect(flyNoticeAfterClose(undefined, 'FLY', true)).toBeUndefined();
    expect(flyNoticeAfterClose(undefined, 'FLY', false)).toBe('pending');
    expect(flyNoticeAfterClose('pending', 'MDT', false)).toBe('pending');
    expect(flyNoticeAfterClose('read', 'FLY', false)).toBe('read');
  });
  it('예전 해금 저장에서 시작해 공고 대기와 열람이 새로 고친 뒤에도 남는다', async () => {
    const data = new Map([['fof.lite.unlock.v1', JSON.stringify({ trades: 5 })]]);
    const localStorage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) };
    vi.stubGlobal('window', { location: { search: '' }, localStorage });
    const reload = async () => { vi.resetModules(); return import('../../src/ui/proto/lite/liteUnlock'); };
    try {
      const previous = await reload();
      expect(previous.liteTrades()).toBe(5);
      expect(previous.useLiteUnlock.getState().flyNotice).toBeUndefined();
      previous.liteTradeClosed({ market: 'FLY', tutorial: false });
      const pending = await reload();
      expect(pending.useLiteUnlock.getState().flyNotice).toBe('pending');
      pending.readFlyNotice();
      const read = await reload();
      read.liteTradeClosed({ market: 'FLY', tutorial: false });
      expect(read.useLiteUnlock.getState().flyNotice).toBe('read');
      expect(read.liteTrades()).toBe(7);
    } finally { vi.unstubAllGlobals(); vi.resetModules(); }
  });
  it('세 꼭지에서 다섯 꼭지. 실측 기사가 없어도 시세와 파산은 지어내지 않는다', () => {
    const date = new Date(now);
    const coins = coinArticles(markets, Object.fromEntries(markets.map((m) => [m.id, bars(60, 102)])), now);
    for (let n = 0; n <= 3; n++) for (const fly of [false, true]) for (const bust of [false, true]) {
      const articles = composeEdition(coins.slice(0, n), fly, bust ? { name: '솔잎 #1234', cause: 'interest' } : undefined, date);
      expect(articles.length).toBe(Math.max(3, n + Number(fly) + Number(bust)));
      expect(articles.filter((x) => x.section === '시세')).toHaveLength(n);
      expect(articles.filter((x) => x.id === 'fly-festival')).toHaveLength(Number(fly));
      expect(new Set(articles.map((x) => x.id)).size).toBe(articles.length);
      if (bust) expect(articles.find((a) => a.id === 'bust')).toMatchObject({ title: '솔잎, 파산 소식', body: '이자를 내지 못했다.' });
    }
  });
});
