// 청산 임박 게이트(watch.ts updateGate, tension.ts nearGate): 열린 판이 청산가 쪽으로 진입 거리의 70%를 넘었을 때만 켜진다.
// 같은 문턱을 「청산이 코앞」 컷(MangaCut near)이 쓴다. 순수 함수 시험.
import { describe, expect, it } from 'vitest';
import { NEAR_GATE_DANGER, dangerOf, nearGate } from '../../src/ui/proto/tension';
import balance from '../../data/balance.json';

const maint = balance.trading.maintenanceRate;
/** 진입 때 청산까지 거리(%) */
const initPct = (lev: number): number => (1 / lev - maint) * 100;

describe('청산 임박 게이트(nearGate)', () => {
  it('문턱은 dangerOf 0.7 이다(진입 거리의 70%를 지났다)', () => {
    expect(NEAR_GATE_DANGER).toBe(0.7);
  });
  it('들어간 직후(거리 그대로)에는 꺼져 있다', () => {
    for (const lev of [5, 10, 50, 200]) expect(nearGate([{ liqDistPct: initPct(lev), lev }], maint)).toBe(false);
  });
  it('청산 거리가 진입 거리의 30%보다 가까워지면 켜진다(경계 바로 안쪽·바깥쪽)', () => {
    for (const lev of [10, 50, 200]) {
      const init = initPct(lev);
      expect(nearGate([{ liqDistPct: init * 0.29, lev }], maint)).toBe(true); // danger 0.71
      expect(nearGate([{ liqDistPct: init * 0.31, lev }], maint)).toBe(false); // danger 0.69
    }
  });
  it('청산가에 닿았거나 넘었으면 켜져 있다', () => {
    expect(nearGate([{ liqDistPct: 0, lev: 200 }], maint)).toBe(true);
  });
  it('판이 여럿이면 하나라도 임박하면 켜진다', () => {
    const far = { liqDistPct: initPct(10), lev: 10 };
    const near = { liqDistPct: initPct(200) * 0.1, lev: 200 };
    expect(nearGate([far], maint)).toBe(false);
    expect(nearGate([far, near], maint)).toBe(true);
  });
  it('열린 판이 없으면 꺼져 있다', () => {
    expect(nearGate([], maint)).toBe(false);
  });
  it('dangerOf 와 같은 잣대를 쓴다(문턱 판정 = dangerOf >= 0.7)', () => {
    for (const frac of [0.05, 0.2, 0.29, 0.3, 0.31, 0.6, 0.9]) {
      const lev = 100, d = { liqDistPct: initPct(lev) * frac, lev };
      expect(nearGate([d], maint)).toBe(dangerOf(d.liqDistPct, d.lev, maint) >= NEAR_GATE_DANGER);
    }
  });
});
