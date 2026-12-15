// 두꺼비 점집 부적(U-89, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 4.2~4.4절): 셈과 뽑기
import { describe, expect, it } from 'vitest';
import { createLiteGame, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { drawTalisman, talismanFee, talismanFx, talismanId, talismanIds, tierFx } from '../../src/engine/talisman';
import { A, tickN } from './helpers';
import type { GameState, TalismanFx, TalismanTier } from '../../src/engine/types';

function payOff(g: GameState) {
  g.run.cash = g.run.debts.shark1.principal;
  expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
}
function nextLife(g: GameState) {
  tickN(g, 1);
  declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
  A(g, { type: 'estateNext' });
  A(g, { type: 'inherit', branch: 'renounce' });
  A(g, { type: 'nextGeneration' });
  liteStartRun(g.run);
  liteNewLife(g);
}
/** 2막(첫 완납 뒤), 현금 100만 */
function act2(): GameState {
  const g = createLiteGame();
  payOff(g);
  g.run.cash = 1_000_000;
  return g;
}

describe('부적의 셈', () => {
  it('은 부적 레벨 1, 5, 10, 20 의 효과(4.3절)', () => {
    expect(tierFx('silver', 1)).toBeCloseTo(0.0015, 6); expect(tierFx('silver', 5)).toBeCloseTo(0.0055629, 6);
    expect(tierFx('silver', 10)).toBeCloseTo(0.0080313, 6); expect(tierFx('silver', 20)).toBeCloseTo(0.0096124, 6);
  });

  it('한 효과의 상한은 5%', () => {
    const g = createLiteGame();
    expect(talismanIds()).toHaveLength(18);
    for (const tier of ['silver', 'blue', 'purple'] as TalismanTier[]) g.family.talisman.lv[talismanId('wealth', tier)] = 400;
    const fx = talismanFx(g, 'wealth');
    expect(fx).toBeCloseTo(0.05, 9);
    expect(fx).toBeLessThanOrEqual(0.05);
    expect(talismanFx(g, 'ward')).toBe(0);
  });
});

describe('두꺼비 점집 뽑기', () => {
  it('1막에서는 뽑지 못한다', () => {
    const g = createLiteGame();
    g.run.cash = 1_000_000;
    const r = A(g, { type: 'talismanDraw' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('locked');
    expect(g.run.cash).toBe(1_000_000);
    expect(g.family.talisman.draws).toBe(0);
  });

  it('복채는 1만에서 1,000씩 오르고 가문에 남는다', () => {
    const g = act2();
    expect(talismanFee(g)).toBe(10_000);
    const r = A(g, { type: 'talismanDraw' });
    expect(r.ok).toBe(true);
    expect(g.run.cash).toBe(1_000_000 - 10_000);
    expect(talismanFee(g)).toBe(11_000);
    const d = r.talisman!;
    expect(d.kind).toBe('paid');
    expect(d.paid).toBe(10_000);
    expect(d.id).toBe(talismanId(d.fx, d.tier));
    expect(d.lvBefore).toBe(0);
    expect(d.lvAfter).toBe(1);
    expect(d.fxBefore).toBe(0);
    expect(d.fxAfter).toBeCloseTo(talismanFx(g, d.fx), 12);
    const lv = { ...g.family.talisman.lv };
    nextLife(g);
    expect(talismanFee(g)).toBe(11_000);
    expect(g.family.talisman.lv).toEqual(lv);
  });

  it('열 번 내면 큰 부적 한 장, 큰 부적은 보라이고 복채와 세기에 안 든다', () => {
    const g = act2();
    let last;
    for (let i = 0; i < 10; i++) {
      last = A(g, { type: 'talismanDraw' });
      expect(last.ok).toBe(true);
      expect(last.talisman!.bigEarned).toBe(i === 9);
    }
    const t = g.family.talisman;
    expect(t.draws).toBe(10);
    expect(t.pity).toBe(0);
    expect(t.tokens).toBe(1);
    const cash = g.run.cash;
    const fee = talismanFee(g);
    const big = A(g, { type: 'talismanBig' });
    expect(big.ok).toBe(true);
    expect(big.talisman!.tier).toBe('purple');
    expect(big.talisman!.kind).toBe('big');
    expect(big.talisman!.paid).toBe(0);
    expect(t.tokens).toBe(0);
    expect(t.draws).toBe(10);
    expect(t.pity).toBe(0);
    expect(g.run.cash).toBe(cash);
    expect(talismanFee(g)).toBe(fee);
    const again = A(g, { type: 'talismanBig' });
    expect(again.ok).toBe(false);
    expect(again.code).toBe('none');
  });

  it('공짜 뽑기는 돈을 받지 않고 복채와 세기에 안 든다', () => {
    const g = act2();
    g.family.talisman.free = 3;
    const r = A(g, { type: 'talismanFree' });
    expect(r.ok).toBe(true);
    expect(r.talisman!.kind).toBe('free');
    expect(g.family.talisman.free).toBe(2);
    expect(g.run.cash).toBe(1_000_000);
    expect(g.family.talisman.draws).toBe(0);
    expect(g.family.talisman.pity).toBe(0);
    g.family.talisman.free = 0;
    expect(A(g, { type: 'talismanFree' }).code).toBe('none');
  });

  it('끝난 생에서는 못 뽑는다', () => {
    const g = act2();
    g.run.over = true;
    const r = A(g, { type: 'talismanDraw' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('over');
    expect(g.run.cash).toBe(1_000_000);
  });

  it('복채가 모자라면 못 뽑는다', () => {
    const g = act2();
    g.run.cash = 9_999;
    const r = A(g, { type: 'talismanDraw' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('cash');
    expect(g.run.cash).toBe(9_999);
  });

  it('빚이 있어도 뽑는다', () => {
    const g = act2();
    expect(A(g, { type: 'borrow', lender: 'shark2' }).ok).toBe(true);
    expect(A(g, { type: 'talismanDraw' }).ok).toBe(true);
  });

  it('거래 난수를 건드리지 않는다', () => {
    const g = act2();
    const rng = g.run.rng;
    for (let i = 0; i < 20; i++) expect(A(g, { type: 'talismanDraw' }).ok).toBe(true);
    expect(g.run.rng).toBe(rng);
    expect(g.family.talisman.rng).not.toBe(0);
  });

  it('등급 확률(씨앗 고정, 공짜 1만 번)', () => {
    const g = act2();
    const N = 10_000;
    g.family.talisman.free = N;
    const tiers: Record<string, number> = { silver: 0, blue: 0, purple: 0 };
    const fxs = new Set<TalismanFx>();
    for (let i = 0; i < N; i++) {
      const r = drawTalisman(g, 'free');
      tiers[r.talisman!.tier]++;
      fxs.add(r.talisman!.fx);
    }
    expect(tiers.purple / N).toBeGreaterThan(0.04);
    expect(tiers.purple / N).toBeLessThan(0.06);
    expect(tiers.silver / N).toBeGreaterThan(0.67);
    expect(tiers.silver / N).toBeLessThan(0.73);
    expect(fxs.size).toBe(6);
  });
});
