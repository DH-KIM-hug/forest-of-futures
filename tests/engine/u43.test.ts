// 라이트로 통일하기 전(U-75)의 저장에는 본편 칸(쳇바퀴, 설비, 지갑, 집)이 들어 있다. 그 칸이 남아 있어도 읽히고 정산이 돈다.
import { describe, expect, it } from 'vitest';
import { A, tickN } from './helpers';
import { migrate } from '../../src/engine/save';
import { createLiteGame } from '../../src/engine/lite';

describe('본편 칸이 남은 옛 저장', () => {
  it('쳇바퀴, 설비, 지갑 칸이 있어도 읽히고 계좌와 빚은 그대로, 정산은 이자와 생활비만 걷는다', () => {
    const old = createLiteGame();
    expect(A(old, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    expect(A(old, { type: 'openAccount' }).ok).toBe(true);
    const raw = JSON.parse(JSON.stringify(old));
    Object.assign(raw.run, {
      coinWheels: { DTC: { on: true, autoSell: true, tagBy: null, staffed: true } }, riding: 'DTC',
      equipment: [{ uid: 'e1', tier: 'wheel2', coin: 'DTC', on: true, cost: 50000, tagBy: null }],
      wallet: { DTC: { qty: 0.2, locked: 0 } }, house: 0, tapsThisTick: 0,
    });
    const g = migrate(raw)!;
    expect(g).not.toBeNull();
    expect(g.run.futures).toEqual(old.run.futures);
    expect(g.run.debts).toEqual(old.run.debts);
    const cash = g.run.cash;
    tickN(g, g.run.settleIn - 1);
    expect(g.run.cash).toBe(cash); // 캐는 값도 일당도 없다
    tickN(g, 1);
    // 오소리 40만 × 0.8% = 3,200, 생활비 1,000(data/lite.json)
    expect(g.run.lastSettlement).toMatchObject({ interest: 3200, living: 1000, unpaid: 0 });
    expect(g.run.cash).toBe(cash - 4200);
  });
});
