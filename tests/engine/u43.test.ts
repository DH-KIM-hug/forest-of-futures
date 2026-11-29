import { describe, expect, it } from 'vitest';
import { A, fresh, giveCoinValue, giveEquip, giveWheel, tickN } from './helpers';
import { migrate } from '../../src/engine/save';
import { forecast } from '../../src/engine/settlement';

describe('생산 설비가 있던 저장', () => {
  for (const lite of [false, true]) {
    it(`지갑과 계좌는 보존하고 옛 설비와 일당은 무시한다 (lite=${lite})`, () => {
      const old = fresh();
      old.run.lite = lite;
      A(old, { type: 'borrow', lender: 'shark1' });
      A(old, { type: 'openAccount', sponsor: true });
      giveWheel(old, 'DTC', { autoSell: true });
      old.run.coinWheels.DTC.staffed = true;
      giveEquip(old, 'wheel2', 'DTC', 50000);
      giveCoinValue(old, 'DTC', 12000);
      const g = migrate(JSON.parse(JSON.stringify(old)))!;
      expect(g.run.coinWheels).toEqual({});
      expect(g.run.riding).toBeNull();
      expect(g.run.equipment).toEqual([]);
      expect(g.run.futures).toEqual(old.run.futures);
      expect(g.run.wallet).toEqual(old.run.wallet);
      expect(g.run.debts).toEqual(old.run.debts);
      const cash = g.run.cash;
      for (const action of [{ type: 'tap' }, { type: 'hire', coin: 'DTC' }, { type: 'buyWheel', coin: 'DTC' }, { type: 'buyEquip', coin: 'DTC', tier: 'wheel2' }] as const)
        expect(A(g, action).ok).toBe(false);
      tickN(g, g.run.settleIn - 1);
      expect(g.run.cash).toBe(cash);
      expect(forecast(g)).toMatchObject({ mined: 0, wages: 0, power: 0 });
      tickN(g, 1);
      expect(g.run.lastSettlement).toMatchObject({ mined: 0, wages: 0, power: 0 });
      expect(g.run.wallet).toEqual(old.run.wallet);
      expect(migrate(JSON.parse(JSON.stringify(g)))?.run.wallet).toEqual(old.run.wallet);
    });
  }
});
