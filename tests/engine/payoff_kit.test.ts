// 완납 선물(U-90): 나무를 걷어낸 자리. 숫자가 아닌 단추와 습관은 가문이 처음 빚을 다 갚는 날 한꺼번에 열리고, 그 뒤로 계속 남는다.
import { beforeEach, describe, expect, it } from 'vitest';
import { createLiteGame, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { migrate } from '../../src/engine/save';
import { defaultSl, trailStop } from '../../src/engine/kit';
import { chartWins } from '../../src/ui/vm/trade';
import { A, openFutures, tickN } from './helpers';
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

describe('완납 선물', () => {
  let g: GameState;
  beforeEach(() => {
    // FRX 를 열고 FLY 10배 판 하나를 연 판: 값이 5% 올라 이익 중이다(반 익절을 할 수 있는 판)
    g = createLiteGame();
    openFutures(g);
    g.run.cash = 50_000;
    const p = g.run.prices.FLY;
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
    tickN(g, 1, { FLY: p * 1.05 });
  });

  it('첫 완납 전에는 반 익절, 하루 한도, 기본 손절, 따라오는 손절, 30초 창이 없다', () => {
    expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(false);
    expect(A(g, { type: 'setDayLimit', value: 50_000 }).ok).toBe(false);
    expect(defaultSl(g)).toBeNull();
    expect(trailStop(g, -50, 40, 40)).toBeNull();
    expect(chartWins(g)).toEqual([120]);
  });

  it('첫 완납에 한꺼번에 열린다', () => {
    payOff(g);
    expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(true);
    expect(A(g, { type: 'setDayLimit', value: 50_000 }).ok).toBe(true);
    expect(defaultSl(g)).toBe(-50);
    expect(trailStop(g, -50, 40, 40)).toBe(10);
    expect(chartWins(g)).toEqual([120, 30]);
  });

  it('2막의 다음 생에도 남는다', () => {
    const h = createLiteGame();
    payOff(h);
    nextLife(h);
    expect(defaultSl(h)).toBe(-50);
    expect(trailStop(h, -50, 40, 40)).toBe(10);
    expect(A(h, { type: 'setDayLimit', value: 50_000 }).ok).toBe(true);
  });

  it('LX01 이 있는 옛 저장은 읽자마자 열려 있다', () => {
    const h = createLiteGame();
    h.family.liteBook!.LX01 = { count: 1, firstAt: 1 };
    const back = migrate(JSON.parse(JSON.stringify(h)))!;
    expect(defaultSl(back)).toBe(-50);
    expect(chartWins(back)).toEqual([120, 30]);
    expect(A(back, { type: 'setDayLimit', value: 50_000 }).ok).toBe(true);
  });
});
