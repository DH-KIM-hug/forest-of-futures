// U-39(회차 2): 금리 상한이 붙은 코인 빚의 고정금리, 채권처 이름. 물타기 돈과 액막이부.
// 켜고 끄는 노드의 숫자 꼬리(U-39 ⑨)는 환생 나무와 함께 걷어냈다(U-90).
import { describe, expect, it } from 'vitest';
import { A, bare, kitOn, openFutures, tickN } from './helpers';
import { lenderById } from '../../src/engine/data';
import { talismanFx, talismanId, wardRefund } from '../../src/engine/talisman';
import { fixedInterest, interestDue } from '../../src/engine/selectors';
import { createLiteGame } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';

function trader(): GameState {
  const g = bare();
  openFutures(g);
  g.run.stats.freeTradesUsed = 10;
  return g;
}

describe('물타기와 액막이부', () => {
  it('물타기 돈은 청산 때 돌아오지 않는다(옛 B3b 꼬리는 액막이부로, U-89). 액막이부는 넣은 돈 전부(margin0)에서 한 번 셈한다', () => {
    const noWard = kitOn(trader()); // 물타기는 완납 선물(U-90)
    noWard.run.futures.levCap = 200;
    A(noWard, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    A(noWard, { type: 'addMargin', market: 'DTC', amount: 4000 });
    expect(noWard.run.positions.DTC.marginAdded).toBe(4000);
    const cash0 = noWard.run.cash;
    tickN(noWard, 1, { DTC: 66000 });
    expect(noWard.run.positions.DTC).toBeUndefined();
    expect(noWard.run.cash).toBe(cash0);

    const g = kitOn(trader());
    for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId('ward', t)] = 4;
    g.run.futures.levCap = 200;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    A(g, { type: 'addMargin', market: 'DTC', amount: 4000 });
    expect(g.run.positions.DTC.margin0).toBe(14000);
    const cash = g.run.cash;
    tickN(g, 1, { DTC: 66000 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.lastClose!.liq).toBe(true);
    expect(g.run.cash).toBe(cash + wardRefund(g, 14000));
    expect(wardRefund(g, 14000)).toBe(Math.floor(14000 * talismanFx(g, 'ward') + 1e-9));
  });
});

describe('금리 상한이 붙은 코인 빚은 고정금리다 (U-39 ⑥)', () => {
  /** 라이트의 새 판에 도감 덤(코인 빚 이자 −10%, liteFruit.ts applyLitePerks)이 붙은 자리: 코인 빚 30만의 상한 0.72% < 오소리 0.8% */
  const capped = () => { const g = createLiteGame(); g.run.debts.shark1.rateCap = 0.008 * 0.9; return g; };
  it('금리 2배 사건에도 상한이 붙은 몫의 이자 2,160 은 그대로: 3,760 → 5,360(7,520 이 아니다)', () => {
    const g = capped();
    expect(interestDue(g, 'shark1')).toBe(2160);
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(2160, 6);
    A(g, { type: 'borrow', lender: 'shark1' });
    A(g, { type: 'borrow', lender: 'shark1' });
    expect(interestDue(g, 'shark1')).toBe(2160 + 1600); // 새로 빌린 20만 × 0.8%
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2160 + 1600 * 2);
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(2160, 6);
  });
  it('상한이 붙은 몫만 있는 생은 금리 인상이 지나가도 이자가 같다', () => {
    const g = capped();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2160);
  });
  it('갚아 나가면 고정금리 몫도 준다. 다 갚으면 0', () => {
    const g = capped();
    g.run.cash = 300000;
    A(g, { type: 'stamp', lender: 'shark1', mult: 10 });
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(200000 * 0.0072, 6);
    A(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
    expect(fixedInterest(g, 'shark1')).toBe(0);
  });
  it('상한이 오소리 금리와 같으면(도감 덤이 없는 코인 빚) 고정 몫이 없고 전부 두 배', () => {
    const g = createLiteGame();
    expect(fixedInterest(g, 'shark1')).toBe(0);
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(4800); // 30만 × 0.8% × 2
  });
  it('금리 상한이 없는 빚(새로 빌린 돈)은 전부 두 배', () => {
    const g = bare();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2400); // 15만 × 0.8% × 2
    expect(fixedInterest(g, 'shark1')).toBe(0);
  });
});

describe('이름 통일 (U-39 ⑦)', () => {
  it('채권처 데이터의 이름이 지도, 이야기와 같다', () => {
    expect(lenderById.capital.name).toBe('숲속 캐피탈');
    expect(lenderById.capital.npc).toBe('창구 너구리');
    expect(lenderById.shark1.name).toBe('오소리 대부');
    expect(lenderById.shark1.npc).toBe('오소리 대부');
  });
});
