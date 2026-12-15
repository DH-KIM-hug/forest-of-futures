// U-42(회차 5) 엔진 쪽: 금리 인상은 쉬는 기간 60번(U-47, 옛 20번), 오픈 기념 무료 거래(2026-12-08: 첫 10거래)가 남아 있는 동안에는 오지 않는다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bare } from './helpers';
import { eventById, eventsMeta } from '../../src/engine/data';
import { rollEvent } from '../../src/engine/events';
import { feeEventLeft } from '../../src/engine/fees';

afterEach(() => { eventsMeta.rollProbPerSettlement = 0; });

describe('금리 인상: 쉬는 기간 60번(U-47) · 오픈 기념 중에는 없다 (U-42 ⑥)', () => {
  beforeEach(() => { eventsMeta.rollProbPerSettlement = 1; });
  it('데이터: 쉬는 기간 60번, 오픈 기념 중에는 뽑지 않는다는 표시. 두 배와 예고 한 번은 그대로, 효과는 정산 3번(라이트 값)', () => {
    const e = eventById.rate_hike as unknown as { effect: { value: number; settlements: number }; announceBefore: number; cooldownSettlements: number; notDuringFeeEvent: boolean };
    expect(e.cooldownSettlements).toBe(60);
    expect(e.notDuringFeeEvent).toBe(true);
    expect(e.effect).toMatchObject({ value: 2, settlements: 3 });
    expect(e.announceBefore).toBe(1);
  });
  it('무료 거래가 남아 있는 동안에는 정산이 몇 번 지나도 씨앗 400개를 돌려 한 번도 안 뽑힌다. 다 쓴 뒤의 정산부터는 뽑힌다(2026-12-08: 첫 10거래 무료)', () => {
    const at = (settleNo: number, used: number) => { const g = bare(); g.run.settleNo = settleNo; g.run.stats.freeTradesUsed = used; return g; };
    const fires = (settleNo: number, used: number): number => {
      let k = 0;
      for (let seed = 0; seed < 400; seed++) {
        const g = at(settleNo, used); g.run.rng = seed * 131 + 7; g.run.notices = [];
        rollEvent(g);
        if (g.run.notices.some((n) => n.id === 'event:rate_hike')) k++;
      }
      return k;
    };
    for (const [no, used] of [[9, 0], [30, 5], [200, 9]]) { expect(feeEventLeft(at(no, used).run)).toBeGreaterThan(0); expect(fires(no, used)).toBe(0); }
    expect(feeEventLeft(at(60, 10).run)).toBe(0);
    expect(fires(60, 10)).toBeGreaterThan(20);
    expect(fires(5, 10)).toBeGreaterThan(20); // 생의 조용한 정산(5번)만 지나면 된다
    expect(fires(4, 10)).toBe(0);
  });
});
