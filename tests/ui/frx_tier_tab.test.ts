// FRX 등급 탭(새싹을 누르면): 등급마다 조건과 수수료, 새싹보다 싸진 몫.
import { describe, expect, it } from 'vitest';
import { RANK_NAMES, tierTable } from '../../src/ui/proto/frxRank';

describe('FRX 등급 표', () => {
  const rows = tierTable(0);
  it('여섯 등급이 새싹부터 전설까지 나온다', () => {
    expect(rows.map((r) => r.name)).toEqual(RANK_NAMES);
  });
  it('새싹은 처음부터이고 절감 몫이 없다', () => {
    expect(rows[0].cond).toBe('처음부터');
    expect(rows[0].save).toBeNull();
  });
  it('등급이 오를수록 수수료가 내려가고, 절감 몫이 늘어난다', () => {
    for (let r = 1; r < rows.length; r++) {
      expect(parseFloat(rows[r].fee)).toBeLessThan(parseFloat(rows[r - 1].fee));
      expect(rows[r].save).toMatch(/^새싹보다 .+%p 싸요$/);
    }
  });
  it('조건은 거래액과 예탁금, 둘 중 하나로 적는다', () => {
    expect(rows[1].cond).toBe('거래액 1천만 또는 예탁금 20만');
    expect(rows[2].cond).toContain('또는 예탁금');
  });
  it('요청한 등급까지 줄을 더 붙인다(전설 다음)', () => {
    const more = tierTable(7);
    expect(more.length).toBe(8);
    expect(more[7].r).toBe(7);
  });
});
