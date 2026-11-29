import { describe, it, expect } from 'vitest';
import { A, bare, giveCoinValue, giveEquip, giveWheel, noDebts, setRatio, settleOnce } from './helpers';
import { lenderLimit, walletValue, walletValueOf } from '../../src/engine/selectors';
import { payFromWallet } from '../../src/engine/mining';
import type { GameState } from '../../src/engine/types';

const ref = (g: GameState, c: string) => g.run.refPrice[c];

describe('C. 지갑과 담보', () => {

  it('AC-v2-30 지갑 도토코인 10,000어치를 전부 팔면 현금 +9,950, 그 종목 0', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveCoinValue(g, 'DTC', 10000);
    const c0 = g.run.cash;
    expect(A(g, { type: 'sell', coin: 'DTC', part: 'all' }).ok).toBe(true);
    expect(g.run.cash - c0).toBe(9950);
    expect(g.run.wallet.DTC.qty).toBe(0);
  });

  it('AC-v2-30 절반 팔기', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveCoinValue(g, 'DTC', 10000);
    const c0 = g.run.cash;
    A(g, { type: 'sell', coin: 'DTC', part: 'half' });
    expect(g.run.cash - c0).toBe(4975);
    expect(walletValueOf(g.run, 'DTC')).toBeCloseTo(5000, 6);
  });

  it('AC-v2-36 전기세는 그 종목 지갑이 먼저, 나머지는 평가액 큰 종목에서', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveWheel(g, 'MDT');
    giveCoinValue(g, 'MDT', 2000);
    giveCoinValue(g, 'DTC', 10000);
    const left = payFromWallet(g.run, 'MDT', 5415);
    expect(left).toBeCloseTo(0, 9);
    expect(walletValueOf(g.run, 'MDT')).toBeCloseTo(0, 6);
    expect(walletValueOf(g.run, 'DTC')).toBeCloseTo(10000 - 3415, 6);
  });

  it('AC-v2-37 지갑 0·현금 0·옛 설비가 있어도 빈 오두막 생활비만 캐피탈 원금으로', () => {
    const g = bare();
    g.run.cash = 0;
    noDebts(g);
    giveWheel(g, 'DTC');
    giveEquip(g, 'helper', 'DTC', 60000);
    setRatio(g, 'DTC', 0.5);
    settleOnce(g);
    expect(g.run.debts.capital.principal).toBeCloseTo(330, 6);
    expect(g.run.debts.capital.overdue).toBe(0);
    expect(g.run.upkeepOverdue).toBe(0);
  });

  it('AC-v2-37 통나무집이면 유지비 미납으로 잡힌다', () => {
    const g = bare();
    g.run.cash = 0;
    g.run.house = 1;
    noDebts(g);
    giveWheel(g, 'DTC');
    giveEquip(g, 'helper', 'DTC', 60000);
    setRatio(g, 'DTC', 0.5);
    settleOnce(g);
    expect(g.run.upkeepOverdue).toBe(1);
    expect(g.run.upkeepArrears).toBeCloseTo(2700, 6);
    expect(g.run.debts.capital.principal).toBe(0);
  });

  it('AC-v2-38 현금 2,000, 청구 3,285(이자 1,950 + 1,005, 생활비 330), 지갑 50,000어치: 1,325어치가 급매되어 다 내고 연체 없음', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveCoinValue(g, 'DTC', 50000);
    g.run.cash = 2000;
    settleOnce(g);
    expect(g.run.stats.forcedSold).toBe(1325); // 모자란 1,285 ÷ 0.97
    expect(g.run.cash).toBe(0);
    expect(Object.values(g.run.debts).every((d) => d.overdue === 0)).toBe(true);
    expect(walletValueOf(g.run, 'DTC')).toBeCloseTo(50000 - 1325, 4);
  });

  it('AC-v2-39 캐피탈 한도 = 200,000 + 50,000, 지갑이 20% 내리면 지갑 몫 40,000', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveCoinValue(g, 'DTC', 100000);
    expect(lenderLimit(g, 'capital')).toBe(200000 + 50000);
    setRatio(g, 'DTC', 0.8);
    expect(lenderLimit(g, 'capital')).toBe(200000 + 40000);
  });

  it('AC-v2-42 소형 발전기는 캐피탈 한도 +160,000, 채굴 헛간은 조합 한도 +720,000', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    const base = lenderLimit(g, 'capital');
    giveEquip(g, 'generator', 'DTC', 400000);
    expect(lenderLimit(g, 'capital') - base).toBe(160000);
    const h = bare();
    giveWheel(h, 'DTC');
    h.run.house = 1;
    const b0 = lenderLimit(h, 'bank');
    expect(b0).toBe(400000);
    giveEquip(h, 'shed', 'DTC', 1500000);
    expect(lenderLimit(h, 'bank') - b0).toBe(720000);
  });

  it('AC-v2-45(지갑 부분) 지갑 도토코인 100,000어치가 -5% 면 95,000 (숏 보험 쪽은 M2)', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveCoinValue(g, 'DTC', 100000);
    setRatio(g, 'DTC', 0.95);
    expect(walletValue(g.run)).toBeCloseTo(95000, 6);
  });

});
