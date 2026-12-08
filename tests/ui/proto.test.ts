// 시제품(?proto=1) 읽기 모델과, 시제품이 부르는 행동만으로 한 바퀴(쳇바퀴 → 추심원 → 대출·폰 → 알바 → 튜토리얼 청산 → 두 번째 대출 → 파산 → 환생)가 도는지 시험.
import { describe, expect, it } from 'vitest';
import { A, fresh, settleOnce, tickN } from '../engine/helpers';
import { claim, lifeNo, TUT, tutorialPrice } from '../../src/ui/proto/model';
import { processPrice } from '../../src/engine/futures';
import { interestDue, nextBorrowRate } from '../../src/engine/selectors';

describe('튜토리얼 거래 (U-31): 짜 둔 시세는 고른 쪽의 반대로만 간다', () => {
  for (const dir of [1, -1] as const) {
    it(`${dir === 1 ? '롱' : '숏'}을 골라도 ${TUT.maxSteps}걸음 안에 엔진이 청산한다`, () => {
      const g = fresh();
      A(g, { type: 'borrow', lender: 'shark1' });
      A(g, { type: 'openAccount', sponsor: true });
      const cash0 = g.run.cash;
      expect(A(g, { type: 'open', market: TUT.market, dir, lev: TUT.lev, margin: TUT.margin, sl: null, tp: null }).ok).toBe(true);
      const real = g.run.prices[TUT.market];
      let k = 0;
      while (g.run.positions[TUT.market] && k < TUT.maxSteps) {
        k += 1;
        const px = tutorialPrice(real, dir, k);
        expect(dir === 1 ? px < real : px > real).toBe(true);
        g.run.prices[TUT.market] = px;
        processPrice(g, TUT.market, px);
      }
      expect(g.run.positions[TUT.market]).toBeUndefined();
      expect(g.run.lastClose?.liq).toBe(true);
      expect(k).toBeLessThanOrEqual(TUT.maxSteps);
      expect(g.run.over).toBe(false); // 쳇바퀴가 있으니 그 자리에서 파산하지 않는다
      expect(cash0 - g.run.cash).toBeGreaterThanOrEqual(TUT.margin); // 넣은 돈(과 수수료)만 잃는다
      expect(cash0 - g.run.cash).toBeLessThan(TUT.margin + 500);
      console.log(`튜토리얼 ${dir === 1 ? '롱' : '숏'}: ${k}걸음(${(k * TUT.stepMs) / 1000}초)에 청산, 잃은 돈 ${Math.round(cash0 - g.run.cash)}`);
      // 두 번째 대출은 더 높은 금리
      expect(nextBorrowRate(g, 'shark1')).toBe(0.02);
      A(g, { type: 'borrow', lender: 'shark1' });
      expect(g.run.debts.shark1.principal).toBe(500000);
      expect(interestDue(g, 'shark1')).toBe(4800);
    });
  }
});

describe('시제품 한 바퀴', () => {
  it('못 낸 이자 -> 대출·폰 -> 포지션 -> 청산 -> 파산 -> 환생', () => {
    const g = fresh(7);
    expect(lifeNo(g)).toBe(1);
    expect(g.run.cash).toBeLessThan(claim(g).total);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    expect(A(g, { type: 'openAccount', sponsor: true }).ok).toBe(true);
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
