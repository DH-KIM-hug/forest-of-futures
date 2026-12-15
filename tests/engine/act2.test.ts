// 2막(U-89): 가문이 처음 빚을 다 갚은 뒤로. 까마귀가 조건 없이 열리고, 다음 생은 빚 없이 손에 10만, FRX 열린 채 시작한다.
import { describe, expect, it } from 'vitest';
import { createLiteGame, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { inAct2 } from '../../src/engine/act2';
import { balance } from '../../src/engine/data';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { migrate } from '../../src/engine/save';
import { totalDebt } from '../../src/engine/selectors';
import { A, tickN } from './helpers';
import type { GameState } from '../../src/engine/types';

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

describe('2막', () => {
  it('첫 완납 전에는 1막이고, 갚는 그 행동에서 2막이 되어 까마귀가 열린다', () => {
    const g = createLiteGame();
    expect(inAct2(g)).toBe(false);
    expect(g.run.shark2Open).toBeFalsy();
    payOff(g);
    expect(inAct2(g)).toBe(true);
    expect(g.run.shark2Open).toBe(true);
    expect(A(g, { type: 'borrow', lender: 'shark2' }).ok).toBe(true);
  });

  it('빚이 다시 생겨도 2막이다', () => {
    const g = createLiteGame();
    payOff(g);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    expect(totalDebt(g.run)).toBeGreaterThan(0);
    expect(inAct2(g)).toBe(true);
  });

  it('2막의 다음 생은 빚 0, 손에 10만, FRX 열림, 까마귀 열림', () => {
    const g = createLiteGame();
    payOff(g);
    nextLife(g);
    expect(totalDebt(g.run)).toBe(0);
    expect(g.run.cash).toBe(100_000);
    expect(g.run.futures.open).toBe(true);
    expect(g.run.futures.levCap).toBe(balance.progression.futures.levCaps[0].cap);
    expect(g.run.shark2Open).toBe(true);
    expect(g.run.act2).toBe(true);
  });

  it('도감 5개 덤이 있으면 2막 새 생의 손에 11만', () => {
    const g = createLiteGame();
    for (const id of ['LE01', 'LE02', 'LE03', 'LE04', 'LE05']) g.family.liteBook![id] = { count: 1, firstAt: 1 };
    payOff(g);
    nextLife(g);
    expect(g.run.cash).toBe(110_000);
  });

  it('첫 완납 전의 다음 생은 지금처럼 빚 40만, 손에 10만', () => {
    const g = createLiteGame();
    nextLife(g);
    expect(inAct2(g)).toBe(false);
    expect(totalDebt(g.run)).toBe(400_000);
    expect(g.run.cash).toBe(100_000);
    expect(g.run.act2).toBeFalsy();
  });

  it('LX01 이 있는 옛 저장은 읽자마자 2막', () => {
    const g = createLiteGame();
    g.family.liteBook!.LX01 = { count: 1, firstAt: 1 };
    const back = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(inAct2(back)).toBe(true);
  });
});
