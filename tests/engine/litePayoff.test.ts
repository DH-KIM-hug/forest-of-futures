import { describe, expect, it } from 'vitest';
import { createLiteGame, liteStartRun } from '../../src/engine/lite';
import { createGame } from '../../src/engine/game';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { litePerks, liteSeenCount, stampSavings } from '../../src/engine/liteFruit';
import { migrate } from '../../src/engine/save';
import { A, giveCoinValue, noDebts, openFutures, tickN } from './helpers';

function repay(g: ReturnType<typeof createGame>, remaining: number) {
  g.run.cash = g.run.debts.shark1.principal + remaining;
  expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
}

describe('완납 영수증과 저축 도장', () => {
  it('마지막 상환에 열매 한 알. 틱과 재완납은 같은 영수증을 간직한다', () => {
    const g = createLiteGame();
    repay(g, 0);
    const gen = g.family.generation;
    expect(g.family).toMatchObject({ liteClearGen: gen, liteBook: { LX01: { count: 1, firstAt: gen } }, fruit: 1, fruitEarned: 1 });
    expect(g.run.lastLiteGift).toMatchObject({ k: 1, receipt: { fruit: 1 }, savings: [] });
    tickN(g, 2);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    repay(g, 0);
    expect(g.run.lastLiteGift?.k).toBe(1);
    expect(g.family.liteBook!.LX01.count).toBe(1);
    expect(g.family.fruit).toBe(1);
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
    const afterBankruptcy = g.family.fruit;
    expect(A(g, { type: 'estateNext' }).ok).toBe(true);
    expect(A(g, { type: 'inherit', branch: 'renounce' }).ok).toBe(true);
    expect(A(g, { type: 'nextGeneration' }).ok).toBe(true);
    liteStartRun(g.run);
    repay(g, 100_000);
    expect(g.family).toMatchObject({ generation: first + 1, liteClearGen: first, liteSavings: 2, fruit: afterBankruptcy });
    expect(g.run.lastLiteGift).toBeUndefined();
  });

  it('상환 전, 끝난 생, 본편에서는 지급하지 않는다', () => {
    const g = createLiteGame();
    tickN(g, 1);
    noDebts(g);
    tickN(g, 1);
    expect(g.family.liteBook).toEqual({});
    g.run.stats['repaidGross.shark1'] = 1;
    g.run.over = true;
    tickN(g, 1);
    expect(g.run.lastLiteGift).toBeUndefined();
    const classic = createGame();
    repay(classic, 1_000_000);
    expect(classic.family.liteBook).toEqual({});
    expect(classic.family.liteSavings).toBeUndefined();
  });

  it('세금만 남으면 정산이 원금을 걷는 틱에 준다', () => {
    const g = createLiteGame();
    g.run.debts.tax.principal = 5_000;
    g.run.taxDueIn = 1;
    repay(g, 50_000);
    expect(g.run.lastLiteGift).toBeUndefined();
    g.run.settleIn = 1;
    tickN(g, 1);
    expect(g.run.debts.tax.principal).toBe(0);
    expect(g.run.lastLiteGift?.receipt?.fruit).toBe(1);
  });

  it.each([
    [99_999, []], [100_000, [1]], [299_999, [1]], [300_000, [1, 2]],
    [350_000, [1, 2]], [999_999, [1, 2]], [1_000_000, [1, 2, 3]],
  ] as const)('빚 없는 현금 %i에 해당하는 도장을 한꺼번에 찍는다', (cash, steps) => {
    const g = createLiteGame();
    giveCoinValue(g, 'DTC', 1_000_000);
    openFutures(g);
    g.run.cash = 1_000_000;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 5, margin: 500_000 }).ok).toBe(true);
    repay(g, cash);
    expect(g.run.lastLiteGift?.savings).toEqual(steps);
    expect(g.family.liteSavings ?? 0).toBe(steps.length);
    expect(stampSavings(g)).toEqual([]);
    expect(g.family.fruit).toBe(1);
  });

  it('친구 빚을 다 갚은 뒤 도장만 찍는다', () => {
    const g = createLiteGame();
    const friend = Object.keys(g.run.friends)[0];
    g.run.friends[friend].debt = 1_000;
    repay(g, 351_000);
    expect(g.run.lastLiteGift).toMatchObject({ k: 1, receipt: { fruit: 1 }, savings: [] });
    expect(A(g, { type: 'stampFriend', friend, mult: 'all' }).ok).toBe(true);
    expect(g.run.lastLiteGift).toEqual({ k: 2, receipt: null, savings: [1, 2] });
    expect(g.family.fruit).toBe(1);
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
    g.family.stats.retires = 1;
    g.family.lineage.push({ gen: 3, name: '다로미', endedBy: 'retire', branch: 'gift', peak: 0 });
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ liteClearGen: 3, fruit: 1 });
    expect(back.run.lastLiteGift).toBeUndefined();
    expect(migrate(back)!.family).toEqual(back.family);
  });

  it('옛 영수증의 첫 세대를 살리고 열매 소급을 겹치지 않는다', () => {
    const g = createLiteGame();
    g.family.liteBook!.LX01 = { count: 1, firstAt: 2 };
    delete g.family.fruit;
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ liteClearGen: 2, fruit: 1, fruitEarned: 1 });
    expect(migrate(back)!.family).toEqual(back.family);
  });

  it('대부 빚이 없고 옛 오소리 상환 기록이 있으면 현재 현금도 인정한다', () => {
    const g = createLiteGame();
    noDebts(g);
    g.run.cash = 400_000;
    expect(migrate(g)!.family.liteBook).toEqual({});
    g.run.stats['repaid.shark1'] = 1;
    const back = migrate(g)!;
    expect(back.family).toMatchObject({ fruit: 1, liteSavings: 2 });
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
    expect(g.family.fruit).toBe(1);
    expect(g.run.lastLiteGift?.k).toBe(1);
  });
});
