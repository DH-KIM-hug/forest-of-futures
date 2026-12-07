import { describe, expect, it } from 'vitest';
import { kstWeekKey } from '../../src/engine/kst';
import { aboveOf, weekForTrade } from '../src/weekly';

const monday = Date.parse('2026-12-06T15:00:00Z');
describe('한국 주간 장부', () => {
  it('한국 월요일 0시에 주가 바뀐다', () => {
    expect(kstWeekKey(monday - 1)).toBe('2026-11-30');
    expect(kstWeekKey(monday)).toBe('2026-12-07');
  });
  it('닫힌 거래는 지난주 유예 안에서만 받는다', () => {
    expect(weekForTrade(monday, monday)).toBe('2026-12-07');
    expect(weekForTrade(monday - 1, monday + 299_999)).toBe('2026-11-30');
    expect(weekForTrade(monday - 1, monday + 300_000)).toBeNull();
    expect(weekForTrade(monday - 8 * 86_400_000, monday)).toBeNull();
    expect(weekForTrade(monday, monday - 1)).toBeNull();
  });
  it('붙은 줄 사이의 차이는 동점일 때 한 도토리', () => {
    const rows = [50, 50, 20].map((value, at) => ({ value, at }));
    expect(aboveOf(rows, 2)).toEqual({ index: 1, gap: 31 });
    expect(aboveOf(rows, 1)).toEqual({ index: 0, gap: 1 });
    expect(aboveOf(rows, 0)).toBeNull();
    expect(aboveOf(rows, null)).toBeNull();
  });
});
