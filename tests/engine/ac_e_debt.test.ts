import { describe, it, expect } from 'vitest';
import { A, bare, settleOnce, tickN } from './helpers';
import { fundedByAt } from '../../src/engine/loans';
import { interestDue } from '../../src/engine/selectors';

describe('E. 빚과 도장', () => {
  it('AC-v2-57 캐피탈 원금 150,000, 텐트(한도 200,000): [빌리기 +5만] 은 되고 한 번 더는 거절', () => {
    const g = bare();
    const c0 = g.run.cash;
    expect(A(g, { type: 'borrow', lender: 'capital' }).ok).toBe(true);
    expect(g.run.cash - c0).toBe(50000);
    expect(g.run.debts.capital.principal).toBe(200000);
    const r = A(g, { type: 'borrow', lender: 'capital' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('limit');
    expect(g.run.debts.capital.principal).toBe(200000);
  });

  it('AC-v2-58 독사: 20만을 빌리면 현금 +160,000, 원금 +200,000(바로 빌릴 때의 선이자 20%, lite.json upfront)', () => {
    const g = bare();
    g.run.shark2Open = true;
    const c0 = g.run.cash;
    const r = A(g, { type: 'borrow', lender: 'shark2' });
    expect(r.ok).toBe(true);
    expect(r.amount).toBe(160000);
    expect(g.run.cash - c0).toBe(160000);
    expect(g.run.debts.shark2.principal).toBe(200000);
  });

  it('독사 골목은 처음엔 닫혀 있고 총부채 50만이 되면 열린다', () => {
    const g = bare(); // 오소리 15만 + 캐피탈 15만
    expect(A(g, { type: 'borrow', lender: 'shark2' }).code).toBe('locked');
    A(g, { type: 'borrow', lender: 'capital' }); // 총부채 35만
    A(g, { type: 'borrow', lender: 'shark1' }); // 45만
    expect(g.run.shark2Open).toBe(false);
    A(g, { type: 'borrow', lender: 'shark1' }); // 55만
    expect(g.run.shark2Open).toBe(true);
  });

  it('AC-v2-59 조합 대출은 거절(담보가 없다), refused:bank', () => {
    const g = bare();
    const r = A(g, { type: 'borrow', lender: 'bank' });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('collateral');
    expect(g.run.eventLog[g.run.eventLog.length - 1].kind).toBe('refused:bank');
    expect(g.run.debts.bank.principal).toBe(0);
  });

  it('AC-v2-60 오소리 도장: x1 은 -10,000, 전액은 min(현금, 원금), 원금 0 이면 완납', () => {
    const g = bare();
    g.run.cash = 50000;
    A(g, { type: 'stamp', lender: 'shark1' });
    expect(g.run.cash).toBe(40000);
    expect(g.run.debts.shark1.principal).toBe(140000);
    A(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
    expect(g.run.cash).toBe(0);
    expect(g.run.debts.shark1.principal).toBe(100000);
    g.run.cash = 500000;
    const r = A(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
    expect(r.cleared).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(0);
    expect(A(g, { type: 'stamp', lender: 'shark1' }).ok).toBe(false);
  });

  it('AC-v2-60 x10 칩은 도장 10번 몫', () => {
    const g = bare();
    g.run.cash = 500000;
    A(g, { type: 'stamp', lender: 'shark1', mult: 10 });
    expect(g.run.debts.shark1.principal).toBe(50000);
  });

  it('AC-v2-61 빌리고 59초 뒤 진입이면 fundedBy 캐피탈, 61초 뒤면 없다', () => {
    const g = bare();
    A(g, { type: 'borrow', lender: 'capital' });
    tickN(g, 59);
    expect(fundedByAt(g)).toBe('capital');
    tickN(g, 2);
    expect(fundedByAt(g)).toBeNull();
  });

  it('AC-v2-64 금리 인상 사건 중엔 모든 이자가 2배', () => {
    const g = bare();
    expect(interestDue(g, 'shark1')).toBe(1200); // 15만 × 0.8%
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2400);
    settleOnce(g);
    expect(g.run.lastSettlement!.interest).toBe(6900); // 오소리 2,400 + 캐피탈 4,500(15만 × 1.5% × 2)
  });
});
