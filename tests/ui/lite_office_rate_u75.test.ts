// @vitest-environment happy-dom
// U-75 고침 F3: 라이트의 오소리 금리는 돈줄마다 하나(U-65, 0.8%)인데, 마진콜 전화의 「빌려서 넣기」와
// 장부의 「갚으면 이자 −X」는 옛 금리(1.3%)와 옛 고정금리 판정을 읽었다. 화면이 말하는 숫자는 엔진이 실제로 매기는 숫자여야 한다.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { act as engineAct } from '../../src/engine/actions';
import { clone } from '../../src/engine/game';
import { CLEAR_ID } from '../../src/engine/act2';
import { interestDue } from '../../src/engine/selectors';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { startWatch } from '../../src/ui/proto/watch';
import { repayBuys } from '../../src/ui/proto/ledger';

const officeDue = (g: GameState) => interestDue(g, 'shark1');
const firstLoan = () => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };

beforeEach(() => {
  vi.useFakeTimers();
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
});
afterEach(() => {
  localStorage.clear();
  vi.useRealTimers();
});

describe('장부의 「갚으면 이자 −X」', () => {
  for (const hike of [false, true]) for (const cash of [100_000, 200_000]) {
    it(`${cash.toLocaleString('ko-KR')} 갚으면 실제로 그만큼 이자가 준다${hike ? '(금리 인상 중)' : ''}`, () => {
      const g = firstLoan();
      if (hike) g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 3 });
      g.run.cash = cash;
      const buys = repayBuys(g, 0)!;
      expect(buys.amount).toBe(cash);
      const before = officeDue(g);
      expect(engineAct(g, { type: 'stamp', lender: 'shark1', mult: buys.mult }).ok).toBe(true);
      expect(buys.cut).toBe(before - officeDue(g));
    });
  }
});

it('마진콜 전화의 「빌려서 넣기」에 적힌 금리는 실제로 붙는 금리다', () => {
  const g = firstLoan();
  g.family.liteBook![CLEAR_ID] = { count: 1, firstAt: g.family.generation }; // 마진콜 전화는 완납 선물(U-90)
  expect(engineAct(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 20_000 }).ok).toBe(true);
  useGame.getState().setGame(g);
  startWatch();
  const g2 = clone(useGame.getState().g);
  g2.run.marginCall = { market: 'DTC', tick: g2.run.tick };
  useGame.getState().setGame(g2);
  const call = useProto.getState().scenes.find((sc) => sc.id.startsWith('call'))!;
  const loan = call.choices!.find((c) => c.id === 'loan')!;
  const shown = Number(/금리 ([\d.]+)%/.exec(loan.sub ?? '')?.[1]);
  const before = useGame.getState().g;
  loan.run();
  const after = useGame.getState().g;
  const lent = after.run.debts.shark1.principal - before.run.debts.shark1.principal;
  expect(lent).toBeGreaterThan(0);
  expect(shown).toBe(+(((officeDue(after) - officeDue(before)) / lent) * 100).toFixed(1));
});
