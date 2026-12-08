// 시제품(?proto=1) 읽기 모델과, 시제품이 부르는 행동만으로 한 바퀴(못 낸 이자 → 대출 → 포지션 → 청산 → 파산 → 환생)가 도는지 시험.
import { describe, expect, it } from 'vitest';
import { A, fresh, settleOnce, tickN } from '../engine/helpers';
import { claim, lifeNo } from '../../src/ui/proto/model';

describe('시제품 한 바퀴', () => {
  it('못 낸 이자 -> 대출·폰 -> 포지션 -> 청산 -> 파산 -> 환생', () => {
    const g = fresh(7);
    expect(lifeNo(g)).toBe(1);
    expect(g.run.cash).toBeLessThan(claim(g).total);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    expect(A(g, { type: 'openAccount' }).ok).toBe(true);
    settleOnce(g);
    expect(g.run.debts.shark1.overdue).toBe(0);
    const r = A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 100, sl: null, tp: null });
    expect(r.ok).toBe(true);
    g.run.prices.DTC = g.run.refPrice.DTC * 0.8; // 급락 -> 10배 롱 청산
    tickN(g, 1, { DTC: g.run.prices.DTC });
    expect(Object.keys(g.run.positions)).toHaveLength(0);
    let n = 0;
    while (!g.run.over && n < 40) { settleOnce(g); n++; }
    expect(g.run.over).toBe(true);
    console.log('청산 뒤 파산까지 정산 횟수', n);
    expect(g.estate?.step).toBe('card');
    expect(A(g, { type: 'estateNext' }).ok).toBe(true);
    expect(A(g, { type: 'inherit', branch: 'renounce' }).ok).toBe(true);
    expect(g.estate?.step).toBe('tree');
    expect(A(g, { type: 'nextGeneration' }).ok).toBe(true);
    expect(g.run.over).toBe(false);
  });
});
