// 재미 확장 4단계: 주식으로 번 돈은 전광판 자산(한 생 최고 자산)에 들어가지 않는다.
// 서버 검사(ranking/src/verify.ts)는 그대로다: 올리는 값 = 순자산 − max(0, 주식으로 번 돈). 주식으로 잃은 돈은 그대로 깎인다.
import { afterEach, describe, expect, it } from 'vitest';
import { A, settleOnce } from '../engine/helpers';
import { balance } from '../../src/engine/data';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { netWorth } from '../../src/engine/selectors';
import { stockRankValue } from '../../src/engine/stockFx';
import { STOCKS, stockState } from '../../src/engine/stocks';
import { rankNetWorth } from '../../src/ui/proto/ranking';
import type { GameState } from '../../src/engine/types';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
const DEFS0 = JSON.stringify(STOCKS);
afterEach(() => { act1(false); (JSON.parse(DEFS0) as typeof STOCKS).forEach((d, i) => Object.assign(STOCKS[i], d)); });

function rich(cash = 2_000_000): GameState {
  act1(true);
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = cash;
  stockState(g);
  for (const d of STOCKS) { d.scale = 0; if (d.mood) d.mood.p = 0; if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; } }
  return g;
}
const buy = (g: GameState, id: string, qty: number) => A(g, { type: 'stock', op: 'buy', id, qty });
const sell = (g: GameState, id: string, qty: number) => A(g, { type: 'stock', op: 'sell', id, qty });

describe('전광판 자산과 주식', () => {
  it('주식을 안 가진 생은 예전 셈 그대로다', () => {
    const g = rich();
    expect(stockRankValue(g.run)).toBe(0);
    expect(rankNetWorth(g)).toBe(2_000_000);
  });

  it('주식을 사도 전광판 자산은 그대로다', () => {
    const g = rich();
    buy(g, 'PWR', 100);
    expect(g.run.cash).toBe(1_000_000);
    expect(rankNetWorth(g)).toBe(2_000_000);
  });

  it('배당, 값이 오른 것, 팔아서 번 것은 전광판에 안 들어간다', () => {
    const g = rich();
    buy(g, 'PWR', 100);
    settleOnce(g, 3); // 배당 두 번(9,000), 생활비 세 번(3,000)
    expect(g.run.stocks!.dividendsTotal).toBe(9_000);
    expect(rankNetWorth(g)).toBe(2_000_000 - 3_000);
    g.run.stocks!.q.PWR.px = 15_000;
    expect(netWorth(g.run)).toBe(2_000_000 - 3_000 + 9_000 + 500_000);
    expect(rankNetWorth(g)).toBe(2_000_000 - 3_000);
    sell(g, 'PWR', 100);
    expect(rankNetWorth(g)).toBe(2_000_000 - 3_000);
  });

  it('주식으로 잃은 돈은 전광판 자산에서도 깎인다', () => {
    const g = rich();
    buy(g, 'PWR', 100);
    g.run.stocks!.q.PWR.px = 7_000;
    expect(rankNetWorth(g)).toBe(2_000_000 - 300_000);
    sell(g, 'PWR', 100);
    expect(rankNetWorth(g)).toBe(2_000_000 - 300_000);
    // 다시 벌어서 메워도, 메운 데까지만 돌아온다
    buy(g, 'PWR', 100);
    g.run.stocks!.q.PWR.px = 12_000;
    expect(rankNetWorth(g)).toBe(2_000_000);
  });
});
