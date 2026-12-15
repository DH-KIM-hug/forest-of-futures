import { describe, expect, it } from 'vitest';
import { createLiteGame, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { litePerks, liteSeenCount, stampSavings } from '../../src/engine/liteFruit';
import { migrate } from '../../src/engine/save';
import { inAct2 } from '../../src/engine/act2';
import { A, noDebts, openFutures, tickN } from './helpers';
import type { GameState } from '../../src/engine/types';

function repay(g: GameState, remaining: number) {
  g.run.cash = g.run.debts.shark1.principal + remaining;
  expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
}

describe('완납 영수증과 저축 도장', () => {
  it('마지막 상환에 영수증, 그때부터 2막. 틱과 재완납은 같은 영수증을 간직한다', () => {
    const g = createLiteGame();
    repay(g, 0);
    const gen = g.family.generation;
    expect(g.family).toMatchObject({ liteClearGen: gen, liteBook: { LX01: { count: 1, firstAt: gen } } });
    expect(inAct2(g)).toBe(true);
    expect(g.run.lastLiteGift).toMatchObject({ k: 1, receipt: { newCount: 1 }, savings: [] });
    tickN(g, 2);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    repay(g, 0);
    expect(g.run.lastLiteGift?.k).toBe(1);
    expect(g.family.liteBook!.LX01.count).toBe(1);
    expect(g.run.over).toBe(false);
    expect(g.pendingEnding).toBeNull();
  });

  it('파산하고 다음 생에 다시 갚아도 첫 세대와 도장이 남는다', () => {
    const g = createLiteGame();
    repay(g, 350_000);
    const first = g.family.generation;
    g.run.cash = 50_000;
    tickN(g, 1);
    declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
    expect(A(g, { type: 'estateNext' }).ok).toBe(true);
    expect(A(g, { type: 'inherit', branch: 'renounce' }).ok).toBe(true);
    expect(A(g, { type: 'nextGeneration' }).ok).toBe(true);
    liteStartRun(g.run);
    repay(g, 100_000);
    expect(g.family).toMatchObject({ generation: first + 1, liteClearGen: first, liteSavings: 2 });
    expect(inAct2(g)).toBe(true);
    expect(g.run.lastLiteGift).toBeUndefined();
  });

  it('상환 전과 끝난 생에서는 지급하지 않는다', () => {
    const g = createLiteGame();
    tickN(g, 1);
    noDebts(g);
    tickN(g, 1);
    expect(g.family.liteBook).toEqual({});
    g.run.stats['repaidGross.shark1'] = 1;
    g.run.over = true;
    tickN(g, 1);
    expect(g.run.lastLiteGift).toBeUndefined();
  });

  it.each([
    [99_999, []], [100_000, [1]], [299_999, [1]], [300_000, [1, 2]],
    [350_000, [1, 2]], [999_999, [1, 2]], [1_000_000, [1, 2, 3]],
  ] as const)('빚 없는 현금 %i에 해당하는 도장을 한꺼번에 찍는다', (cash, steps) => {
    const g = createLiteGame();
    openFutures(g);
    g.run.cash = 1_000_000;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 5, margin: 500_000 }).ok).toBe(true);
    repay(g, cash);
    expect(g.run.lastLiteGift?.savings).toEqual(steps);
    expect(g.family.liteSavings ?? 0).toBe(steps.length);
    expect(stampSavings(g)).toEqual([]);
    expect(inAct2(g)).toBe(true);
  });

  it('배드 엔딩 네 개에 영수증이 더해져도 다섯 개 보상은 잠겨 있다', () => {
    const g = createLiteGame();
    for (const id of ['LE01', 'LE02', 'LE03', 'LE04']) g.family.liteBook![id] = { count: 1, firstAt: 1 };
    repay(g, 0);
    expect(liteSeenCount(g.family.liteBook)).toBe(4);
    expect(litePerks(g.family.liteBook).cash).toBe(0);
    expect(g.run.lastLiteGift?.receipt?.milestone).toBeNull();
  });
});

describe('예전 가문의 영수증', () => {
  it('은퇴 이력으로 영수증을 한 번만 복원한다', () => {
    const g = createLiteGame();
    g.family.generation = 7;
    g.family.stats = { ...g.family.stats, retires: 1 };
    (g.family.lineage ??= []).push({ gen: 3, endedBy: 'retire' });
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ liteClearGen: 3 });
    expect(inAct2(back)).toBe(true);
    expect(back.run.lastLiteGift).toBeUndefined();
    expect(migrate(back)!.family).toEqual(back.family);
  });

  it('옛 영수증의 첫 세대를 살린다', () => {
    const g = createLiteGame();
    g.family.liteBook!.LX01 = { count: 1, firstAt: 2 };
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ liteClearGen: 2 });
    expect(inAct2(back)).toBe(true);
    expect(migrate(back)!.family).toEqual(back.family);
  });

  it('대부 빚이 없고 옛 오소리 상환 기록이 있으면 현재 현금도 인정한다', () => {
    const g = createLiteGame();
    noDebts(g);
    g.run.cash = 400_000;
    expect(migrate(g)!.family.liteBook).toEqual({});
    g.run.stats['repaid.shark1'] = 1;
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ liteSavings: 2 });
    expect(inAct2(back)).toBe(true);
    expect(migrate(back)!.family).toEqual(back.family);
    g.run.lite = false;
    expect(migrate(g)!.family.liteBook).toEqual({});
  });

  it('옛 도장 단계는 영수증이 있는 가문에서만 올릴 수 있다', () => {
    const g = createLiteGame();
    const seen = (step: number) => A(g, { type: 'liteSavingsSeen', step });
    seen(3);
    expect(g.family.liteSavings).toBeUndefined();
    repay(g, 0);
    for (const bad of [0, -1, 1.5, 4, NaN]) seen(bad);
    expect(g.family.liteSavings).toBeUndefined();
    seen(3);
    seen(1);
    expect(g.family.liteSavings).toBe(3);
    expect(inAct2(g)).toBe(true);
    expect(g.run.lastLiteGift?.k).toBe(1);
  });
});

describe('2막에서 시작한 생의 저축 도장', () => {
  /** 가문이 빈손으로 다 갚고 파산한 뒤 2막에서 시작한 생(손에 10만, 빚 없음) */
  function act2Life(): GameState {
    const g = createLiteGame();
    repay(g, 0);
    tickN(g, 1);
    declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
    A(g, { type: 'estateNext' });
    A(g, { type: 'inherit', branch: 'renounce' });
    A(g, { type: 'nextGeneration' });
    liteStartRun(g.run);
    liteNewLife(g);
    expect(g.run.act2).toBe(true);
    expect(g.run.cash).toBe(100_000);
    return g;
  }
  it('시작할 때 손에 쥔 10만은 도장으로 치지 않는다', () => {
    const g = act2Life();
    tickN(g, 1);
    expect(g.family.liteSavings ?? 0).toBe(0);
    expect(g.run.lastLiteGift?.savings ?? []).toEqual([]);
  });
  it('그 위로 10만을 더 모으면 첫 도장', () => {
    const g = act2Life();
    g.run.cash = 199_999;
    expect(stampSavings(g)).toEqual([]);
    g.run.cash = 200_000;
    expect(stampSavings(g)).toEqual([1]);
  });
  it('1막에서 시작해 갚은 생은 그대로 현금 10만에 첫 도장', () => {
    const g = createLiteGame();
    repay(g, 0);
    expect(g.run.act2).toBeFalsy();
    g.run.cash = 100_000;
    expect(stampSavings(g)).toEqual([1]);
  });
});
