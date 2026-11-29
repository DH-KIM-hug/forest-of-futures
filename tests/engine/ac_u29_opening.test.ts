import { describe, expect, it } from 'vitest';
import { A, fresh, tickN } from './helpers';
import { interestDue, livingDue, ownedCoins, stage } from '../../src/engine/selectors';
import { forecast } from '../../src/engine/settlement';
import { lenderById } from '../../src/engine/data';
import type { GameState } from '../../src/engine/types';

const claimOf = (g: GameState) => interestDue(g, 'shark1') + interestDue(g, 'capital') + livingDue(g);
const debts = (g: GameState) => Object.fromEntries(Object.entries(g.run.debts).map(([id, d]) => [id, d.principal]));
/** 추심원의 권유를 받는다: 정산 직전에 오소리 10만 + 중고폰(선물 계좌). */
function acceptLoan(g: GameState): void {
  expect(A(g, { type: 'borrow', lender: 'shark1' })).toMatchObject({ ok: true, amount: 100000 });
  expect(A(g, { type: 'openAccount', sponsor: true }).ok).toBe(true);
}

describe('첫 정산과 오소리 대출', () => {
  it('a. 시작 상태: 현금 0, 빚은 물려받은 오소리 30만뿐, 정산마다 이자 1,500 + 생활비 330', () => {
    const g = fresh();
    expect(g.run.cash).toBe(0);
    expect(stage(g.run)).toBe(1);
    expect(ownedCoins(g.run)).toEqual([]);
    expect(g.run.riding).toBeNull();
    expect(g.run.equipment).toEqual([]);
    expect(debts(g)).toEqual({ bank: 0, capital: 0, shark1: 300000, shark2: 0, tax: 0 });
    expect(g.run.debts.shark1).toMatchObject({ inherited: 300000, rateCap: 0.005, overdue: 0 });
    expect(interestDue(g, 'shark1')).toBe(1500); // 300,000 × 0.5%
    expect(livingDue(g)).toBe(330);
    expect(claimOf(g)).toBe(1830);
    expect(forecast(g)).toMatchObject({ mined: 0, power: 0, wages: 0, interest: 1500, living: 330, net: -1830 });
    expect(g.run.futures.open).toBe(false);
  });

  it('c. 받는다: 정산 직전에 오소리 10만 -> 빚 40만, 그 정산 이자 2,800(옛 30만 1,500 + 새 10만 1,300) + 생활비 330 을 다 내고, 폰(계좌)이 딸려 온다', () => {
    const g = fresh();
    tickN(g, g.run.settleIn - 1);
    expect(lenderById.shark1.borrowUnit).toBe(100000);
    expect(A(g, { type: 'openAccount', sponsor: true })).toMatchObject({ ok: false, code: 'sponsor' }); // 빌리기 전에는 폰이 없다
    expect(A(g, { type: 'borrow', lender: 'shark1' })).toMatchObject({ ok: true, amount: 100000 });
    expect(g.run.debts.shark1).toMatchObject({ principal: 400000, inherited: 300000 });
    expect(interestDue(g, 'shark1')).toBe(2800);
    expect(A(g, { type: 'openAccount', sponsor: true }).ok).toBe(true);
    expect(g.run.futures).toMatchObject({ open: true, levCap: 50 }); // U-47: 계좌를 열면 50배
    expect(A(g, { type: 'openAccount', sponsor: true }).ok).toBe(false); // 한 번만
    tickN(g, 1);
    expect(g.run.settleNo).toBe(1);
    expect(g.run.lastSettlement).toMatchObject({ interest: 2800, living: 330, paid: 3130, unpaid: 0, wages: 0 });
    expect(g.run.cash).toBe(100000 - 3130);
    expect(g.run.debts.shark1).toMatchObject({ principal: 400000, overdue: 0 });
    expect(g.run.debts.capital.principal).toBe(0);
    expect(stage(g.run)).toBe(2);
  });

  it('g. 거절한 뒤 다음 정산에 받아도 된다: 연체가 풀린다', () => {
    const g = fresh();
    tickN(g, g.run.settleIn); // 첫 정산을 그냥 맞는다
    expect(g.run.debts.shark1).toMatchObject({ principal: 301500, overdue: 1 });
    tickN(g, g.run.settleIn - 1);
    acceptLoan(g);
    expect(interestDue(g, 'shark1')).toBe(1500 + 1320); // 옛 30만 × 0.5% + (얹힌 1,500 + 새 10만) × 1.3%(1,319.5 올림)
    tickN(g, 1);
    // 첫 정산에 못 낸 생활비 330 이 캐피탈 빚이 되어 그 이자 3 도 같이 나간다
    expect(g.run.lastSettlement).toMatchObject({ interest: 2820 + 3, living: 330, unpaid: 0 });
    expect(g.run.debts.shark1).toMatchObject({ principal: 401500, overdue: 0 });
    expect(g.run.cash).toBe(100000 - 2820 - 3 - 330);
  });
});
