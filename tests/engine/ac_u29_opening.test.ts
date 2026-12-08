import { describe, expect, it } from 'vitest';
import { A, tickN } from './helpers';
import { interestDue, livingDue } from '../../src/engine/selectors';
import { forecast } from '../../src/engine/settlement';
import { lenderById } from '../../src/engine/data';
import { createLiteGame } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';

const claimOf = (g: GameState) => interestDue(g, 'shark1') + interestDue(g, 'capital') + livingDue(g);
const debts = (g: GameState) => Object.fromEntries(Object.entries(g.run.debts).map(([id, d]) => [id, d.principal]));

describe('첫 정산과 오소리 대출', () => {
  it('a. 시작 상태: 현금 0, 빚은 오소리의 코인 빚 30만뿐, 정산마다 이자 2,400 + 생활비 1,000', () => {
    const g = createLiteGame();
    expect(g.run.cash).toBe(0);
    expect(debts(g)).toEqual({ bank: 0, capital: 0, shark1: 300000, shark2: 0 });
    expect(g.run.debts.shark1).toMatchObject({ inherited: 300000, rateCap: 0.008, overdue: 0 });
    expect(interestDue(g, 'shark1')).toBe(2400); // 300,000 × 0.8%(data/lite.json rates)
    expect(livingDue(g)).toBe(1000); // data/lite.json livingPerSettle
    expect(claimOf(g)).toBe(3400);
    expect(forecast(g)).toMatchObject({ interest: 2400, living: 1000, net: -3400 });
    expect(g.run.futures.open).toBe(false);
  });

  it('c. 받는다: 정산 직전에 오소리 10만 -> 빚 40만, 그 정산 이자 3,200 + 생활비 1,000 을 다 내고, 폰(계좌)이 딸려 온다', () => {
    const g = createLiteGame();
    tickN(g, g.run.settleIn - 1);
    expect(lenderById.shark1.borrowUnit).toBe(100000);
    expect(A(g, { type: 'openAccount' })).toMatchObject({ ok: false, code: 'sponsor' }); // 빌리기 전에는 폰이 없다
    expect(A(g, { type: 'borrow', lender: 'shark1' })).toMatchObject({ ok: true, amount: 100000 });
    expect(g.run.debts.shark1).toMatchObject({ principal: 400000, inherited: 300000 });
    expect(interestDue(g, 'shark1')).toBe(3200); // 400,000 × 0.8%
    expect(A(g, { type: 'openAccount' }).ok).toBe(true);
    expect(g.run.futures).toMatchObject({ open: true, levCap: 50 }); // U-47: 계좌를 열면 50배
    expect(A(g, { type: 'openAccount' }).ok).toBe(false); // 한 번만
    tickN(g, 1);
    expect(g.run.settleNo).toBe(1);
    expect(g.run.lastSettlement).toMatchObject({ interest: 3200, living: 1000, paid: 4200, unpaid: 0 });
    expect(g.run.cash).toBe(100000 - 4200); // 95,800(data/lite.json _doc2 와 같다)
    expect(g.run.debts.shark1).toMatchObject({ principal: 400000, overdue: 0 });
    expect(g.run.debts.capital.principal).toBe(0);
  });
});
