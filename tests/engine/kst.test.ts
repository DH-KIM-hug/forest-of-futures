import { expect, it } from 'vitest';
import { kstDateKey, kstDayStart, kstWeekClose, kstWeekKey } from '../../src/engine/kst';

it('한국 자정에 날짜가 바뀌고 월요일에만 주가 바뀐다', () => {
  const monday = Date.parse('2027-01-03T15:00:00Z');
  expect(kstDateKey(monday - 1)).toBe('2027-01-03');
  expect(kstDateKey(monday)).toBe('2027-01-04');
  expect(kstDayStart('2027-01-04')).toBe(monday);
  expect(kstWeekKey(monday - 1)).toBe('2026-12-28');
  expect(kstWeekClose('2026-12-28')).toBe(monday);
  expect(kstWeekKey(0)).toBe('1969-12-29');
});
