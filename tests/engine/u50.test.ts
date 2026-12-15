// U-50(회차 9): 판의 손맛 — 고비 보상, 따라가는 손절. 시세, 청산가는 그대로다.
// 환생 나무(R, C1)는 걷어냈다(U-90): 고비 보상은 이번 생의 사정 카드(외길 인생)의 몫만, 따라가는 손절은 완납 선물(kit.ts)이다.
import { describe, expect, it } from 'vitest';
import { A, bare, kitOn, openFutures, tickN } from './helpers';
import { liqPrice } from '../../src/engine/futures';
import { popBonusAmt, popBonusRate } from '../../src/engine/fees';
import { trailStop } from '../../src/engine/kit';
import type { GameState } from '../../src/engine/types';

function trader(trait?: string): GameState {
  const g = bare();
  g.run.cash = 1_000_000;
  openFutures(g, 50);
  if (trait) g.run.traitId = trait;
  return g;
}
/** 롱 50배 증거금 10,000 을 열고, ROE(%)가 되는 값을 돌려주는 함수와 같이 */
function long50(g: GameState, market = 'BTH') {
  expect(A(g, { type: 'open', market, dir: 1, lev: 50, margin: 10000 }).ok).toBe(true);
  const e = g.run.positions[market].entry;
  return (roe: number) => e * (1 + roe / 100 / 50);
}

describe('고비 보상 (U-50)', () => {
  it('몫: 사정 카드가 없으면 0, 외길 인생은 0.5%', () => {
    expect(popBonusRate(trader().run)).toBe(0);
    expect(popBonusRate(trader('fly_only').run)).toBeCloseTo(0.005, 12);
    expect(popBonusAmt(trader('fly_only').run, 10000)).toBe(50);
    expect(popBonusAmt(trader().run, 10000)).toBe(0);
  });

  it('고비를 처음 넘을 때 한 번씩 현금에 얹는다(같은 고비는 두 번 안 준다). 여럿을 한 번에 넘으면 가장 높은 것 하나', () => {
    const g = trader('fly_only');
    const at = long50(g, 'FLY');
    const c0 = g.run.cash;
    tickN(g, 1, { FLY: at(55) });
    expect(g.run.cash - c0).toBe(50);
    expect(g.run.stats.lastPop).toMatchObject({ market: 'FLY', at: 50, amount: 50 });
    tickN(g, 1, { FLY: at(20) });
    tickN(g, 1, { FLY: at(56) }); // 다시 +50% 위: 이미 받았다
    expect(g.run.cash - c0).toBe(50);
    tickN(g, 1, { FLY: at(230) }); // 두 배, 세 배를 한 번에: 세 배 하나
    expect(g.run.cash - c0).toBe(100);
    expect(g.run.positions.FLY.popBest).toBe(200);
    expect(g.run.stats.popBonus).toBe(100);
  });

  it('몫이 없으면 아무것도 얹지 않는다. 청산가는 같은 값이다', () => {
    const g = trader(), h = trader('fly_only');
    const ag = long50(g, 'FLY'), ah = long50(h, 'FLY');
    expect(liqPrice(g.run.positions.FLY)).toBeCloseTo(liqPrice(h.run.positions.FLY), 9);
    const cg = g.run.cash, ch = h.run.cash;
    tickN(g, 1, { FLY: ag(120) }); tickN(h, 1, { FLY: ah(120) });
    expect(g.run.cash).toBe(cg);
    expect(g.run.stats.popBonus).toBeUndefined();
    expect(h.run.cash - ch).toBe(popBonusAmt(h.run, 10000));
  });
});

describe('따라가는 손절 (U-50, 완납 선물)', () => {
  it('셈: +30% 아래면 그대로, 넘으면 max(+5, 최고 − 30), 지금 ROE 보다 1%p 위로는 안 올린다, 내리지 않는다', () => {
    const g = kitOn(trader()); // 따라오는 손절은 완납 선물(U-90)
    expect(trailStop(g, -50, 29, 29)).toBeNull();
    expect(trailStop(g, -50, 31, 31)).toBe(5);
    expect(trailStop(g, 5, 80, 80)).toBe(50);
    expect(trailStop(g, 50, 70, 60)).toBeNull(); // 최고 − 30 = 40 < 50: 내리지 않는다
    expect(trailStop(g, -50, 80, 20)).toBe(19); // 최고는 80 이었지만 지금 20: 19 까지만
    expect(trailStop(g, null, 80, 80)).toBeNull(); // 손절을 끈 판은 따라가지 않는다
    expect(trailStop(trader(), -50, 80, 80)).toBeNull(); // 완납 전이면
  });

  it('틱마다 손절이 따라 올라오고, 되돌아오면 그 손절에서 닫힌다(본전 위)', () => {
    const g = kitOn(trader());
    const at = long50(g);
    A(g, { type: 'stops', market: 'BTH', sl: -50, tp: null });
    tickN(g, 1, { BTH: at(40) });
    expect(g.run.positions.BTH.slRoe).toBe(10);
    expect(g.run.stats.lastTrail).toMatchObject({ market: 'BTH', sl: 10, first: true });
    tickN(g, 1, { BTH: at(90) });
    expect(g.run.positions.BTH.slRoe).toBe(60);
    expect(g.run.stats.lastTrail.first).toBe(false);
    const c0 = g.run.cash;
    tickN(g, 1, { BTH: at(55) }); // 60 아래로: 손절
    expect(g.run.positions.BTH).toBeUndefined();
    expect(g.run.cash - c0).toBeGreaterThan(10000 * 1.55); // 넣은 돈 + 60% 근처(수수료를 빼도 +55% 위)
  });
});
