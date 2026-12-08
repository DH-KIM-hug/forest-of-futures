import { describe, it, expect } from 'vitest';
import { A, fresh, bare, noDebts, openFutures, settleOnce, tickN } from './helpers';
import { netWorth } from '../../src/engine/selectors';
import { timeOfDay } from '../../src/engine/util';
import { createLiteGame } from '../../src/engine/lite';

describe('A. 시간과 정산', () => {
  it('AC-v2-02 60틱마다 정산이 정확히 1번(U-47)', () => {
    const g = fresh();
    tickN(g, 59);
    expect(g.run.settleNo).toBe(0);
    tickN(g, 1);
    expect(g.run.settleNo).toBe(1);
    tickN(g, 59);
    expect(g.run.settleNo).toBe(1);
    tickN(g, 1);
    expect(g.run.settleNo).toBe(2);
  });

  it('AC-v2-03 하루 = 정산 12회(U-47): 아침 -> 낮 -> 저녁 -> 밤이 정산 세 번씩, 그 뒤 다시 아침', () => {
    const g = fresh();
    g.run.cash = 1000000; // 이자를 낼 수 있어야 열두 번을 버틴다
    const seen = [timeOfDay(g.run)];
    for (let i = 0; i < 12; i++) {
      settleOnce(g);
      seen.push(timeOfDay(g.run));
    }
    expect(seen).toEqual([0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3, 3, 0]);
  });

  it('AC-v2-04 첫 정산(가만히 두면): 오소리 이자 2,400 과 생활비 1,000 을 못 내면 캐피탈이 대신 낸다(U-65 소개, 연체가 아니다)', () => {
    const g = createLiteGame();
    settleOnce(g);
    expect(g.run.cash).toBe(0);
    // 코인 빚 30만 × 오소리 0.8%(data/lite.json rates) = 2,400, 생활비 1,000(livingPerSettle)
    expect(g.run.lastSettlement).toMatchObject({ interest: 2400, living: 1000, unpaid: 3400 });
    expect(g.run.lastSettlement!.refer).toEqual([{ from: 'shark1', to: 'capital', paid: 3400, signed: 3400, first: true }]);
    expect(g.run.debts.shark1).toMatchObject({ principal: 300000, overdue: 0 });
    expect(g.run.debts.capital).toMatchObject({ principal: 3400, overdue: 0 });
  });

  it('AC-v2-04 현금이 있으면: 이자 2,400 + 생활비 1,000 이 빠지고 연체 없음', () => {
    const g = createLiteGame();
    g.run.cash = 100000;
    settleOnce(g);
    expect(g.run.cash).toBe(96600);
    expect(g.run.lastSettlement).toMatchObject({ interest: 2400, living: 1000, unpaid: 0 });
    expect(Object.values(g.run.debts).every((d) => d.overdue === 0)).toBe(true);
  });

  it('AC-v2-04 납부 순서: 까마귀 -> 오소리 -> 캐피탈 -> 생활비. 못 낸 몫은 다음 돈줄이 대신 낸다(U-65)', () => {
    const g = bare(); // 오소리 15만 + 캐피탈 15만
    g.run.cash = 2450; // 오소리 1,200(15만 × 0.8%) 전부, 캐피탈 2,250(15만 × 1.5%) 가운데 1,250 만 낼 수 있다
    settleOnce(g);
    expect(g.run.cash).toBe(0);
    // 못 낸 생활비 1,000 은 오소리 추심원 몫이라 캐피탈이, 못 낸 캐피탈 이자 1,000 은 까마귀가 선이자 20%(U-71)를 떼고 대신 낸다(1,000 / 0.8)
    expect(g.run.lastSettlement!.refer).toEqual([
      { from: 'shark1', to: 'capital', paid: 1000, signed: 1000, first: true },
      { from: 'capital', to: 'shark2', paid: 1000, signed: 1250, first: true },
    ]);
    expect(g.run.debts.shark1).toMatchObject({ principal: 150000, overdue: 0 });
    expect(g.run.debts.capital).toMatchObject({ principal: 151000, overdue: 0 });
    expect(g.run.debts.shark2.principal).toBe(1250);
  });

  it('AC-v2-05 현금 0, 빚 0: 생활비 1,000 은 캐피탈이 대신 내고(U-65 소개) 연체 없음', () => {
    const g = createLiteGame();
    noDebts(g);
    settleOnce(g);
    expect(g.run.debts.capital.principal).toBe(1000);
    expect(Object.values(g.run.debts).every((d) => d.overdue === 0)).toBe(true);
  });

  it('AC-v2-08 순자산 = 현금 + 걸어 둔 증거금 + 주식 − 총부채', () => {
    const g = createLiteGame();
    g.run.cash = 1000000;
    expect(netWorth(g.run)).toBe(700000);
    openFutures(g);
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 20000 }).ok).toBe(true); // 첫 10거래는 수수료 0
    expect(g.run.cash).toBe(980000);
    expect(netWorth(g.run)).toBe(700000);
  });
});
