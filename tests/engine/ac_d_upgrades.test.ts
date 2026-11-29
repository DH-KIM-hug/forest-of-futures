import { describe, it, expect } from 'vitest';
import { A, bare, giveCoinValue, giveEquip, giveWheel, tickN } from './helpers';
import { affordableUpgrades } from '../../src/engine/upgrades';
import { netWorth, lenderLimit } from '../../src/engine/selectors';
import { abbrev } from '../../src/engine/util';
import { forcedSell } from '../../src/engine/mining';

describe('D. 업그레이드', () => {

  it('AC-v2-51 단골 환전상 10단계: 10,000어치 팔면 +9,980, 급매 수수료는 3% 그대로', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    g.run.upgrades.run.fee = 10;
    giveCoinValue(g, 'DTC', 20000);
    const c0 = g.run.cash;
    g.run.wallet.DTC.qty /= 2;
    A(g, { type: 'sell', coin: 'DTC', part: 'all' });
    expect(g.run.cash - c0).toBe(9980);
    giveCoinValue(g, 'DTC', 5000);
    const c1 = g.run.cash;
    expect(forcedSell(g, 1000)).toBe(1031); // ceil(1000 / 0.97)
    expect(g.run.cash - c1).toBe(Math.floor(1031 * 0.97));
  });

  it('AC-v2-53 현금이 다음 값 이상이면 살 수 있는 목록에 오르고, 값은 줄여 쓴다', () => {
    const g = bare();
    g.run.cash = 4999;
    expect(affordableUpgrades(g.run)).toEqual([]);
    g.run.cash = 5000;
    expect(affordableUpgrades(g.run)).toEqual([{ track: 'fee', target: undefined, cost: 5000 }]);
    expect(abbrev(12345)).toBe('1.2만');
    expect(abbrev(9500)).toBe('9,500');
    expect(abbrev(150000000)).toBe('1.5억');
    expect(abbrev(34000000)).toBe('3,400만');
    expect(abbrev(20000)).toBe('2만');
  });

  it('AC-v2-55 알바 다로미가 0대가 되면 그 단계 업그레이드가 0', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    const u = giveEquip(g, 'helper', 'DTC', 60000);
    g.run.upgrades.tier.helper = 3;
    expect(A(g, { type: 'sellEquip', uid: u.uid }).ok).toBe(true);
    expect(g.run.upgrades.tier.helper).toBeUndefined();
  });

  it('AC-v2-56 업그레이드 단계는 순자산·담보에 들어가지 않는다', () => {
    const g = bare();
    giveWheel(g, 'DTC');
    giveEquip(g, 'wheel2', 'DTC', 20000);
    const nw = netWorth(g.run);
    const lim = lenderLimit(g, 'capital');
    g.run.upgrades.coinWheel.DTC = { oil: 20, spokes: 10, power: 15 };
    g.run.upgrades.tier.wheel2 = 5;
    g.run.upgrades.run.fee = 10;
    expect(netWorth(g.run)).toBe(nw);
    expect(lenderLimit(g, 'capital')).toBe(lim);
  });

  it('업그레이드 대상: 쳇바퀴가 없는 종목·없는 설비 단계에는 못 산다', () => {
    const g = bare();
    g.run.cash = 1e6;
    expect(A(g, { type: 'upgrade', track: 'oil', target: 'DTC' }).ok).toBe(false);
    giveWheel(g, 'DTC');
    expect(A(g, { type: 'upgrade', track: 'oil', target: 'DTC' }).ok).toBe(true);
    expect(g.run.cash).toBe(1e6 - 2000);
    expect(A(g, { type: 'upgrade', track: 'tier', target: 'helper' }).ok).toBe(false);
    giveEquip(g, 'helper', 'DTC', 60000);
    expect(A(g, { type: 'upgrade', track: 'tier', target: 'helper' }).ok).toBe(true);
    expect(g.run.cash).toBe(1e6 - 2000 - 3000);
    void tickN;
  });
});
