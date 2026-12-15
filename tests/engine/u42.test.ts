// U-42(회차 5) 엔진 쪽: 금리 인상은 쉬는 기간 60번(U-47, 옛 20번) · 오픈 기념 무료 거래(2026-12-08: 첫 10거래)가 남아 있는 동안에는 오지 않는다. 수수료율을 노드 레벨만으로 셈하는 순수 함수가 엔진의 셈과 같다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bare } from './helpers';
import { eventById, eventsMeta } from '../../src/engine/data';
import { rollEvent } from '../../src/engine/events';
import { exitFeeMul, exitFeeMulLevels, feeRateLevels } from '../../src/engine/skilltree';
import { feeEventLeft, feeRateRun, baseFeeRate } from '../../src/engine/fees';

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

describe('수수료율을 노드 레벨만으로 (U-42 ④)', () => {
  it('엔진이 생에서 읽는 수수료율과 같다(레벨 조합 · 배율 · 전부 걸기 · 뒤집기 · 하루 한도)', () => {
    const g = bare();
    for (const skill of [{}, { R: 2 }, { R: 1, A1: 3, B1: 2 }, { R: 1, A1: 1, A2: 2, A3b: 1, A4: 2, B1: 4, B2: 1, B3a: 3, B4: 1, C1: 2, C2: 2, C3b: 2 }] as Record<string, number>[]) {
      g.run.skill = skill;
      for (const lev of [10, 25, 50, 200]) for (const ctx of [{}, { allIn: true }, { flip: true }]) for (const day of [null, 30000]) {
        g.run.dayLossLimit = day;
        expect(feeRateLevels(skill, baseFeeRate(g.run), lev, { ...ctx, dayLimit: day !== null })).toBeCloseTo(feeRateRun(g.run, lev, ctx), 12);
      }
      expect(exitFeeMulLevels(skill)).toBeCloseTo(exitFeeMul(g.run), 12);
      expect(exitFeeMulLevels(skill, 'sl')).toBeCloseTo(exitFeeMul(g.run, 'sl'), 12);
    }
  });
});
