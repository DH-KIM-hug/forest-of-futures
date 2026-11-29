import { describe, expect, it } from 'vitest';
import { flatBars, fresh } from './helpers';
import { catchUp } from '../../src/engine/offline';

describe('자리 비움', () => {
  it('AC-v2-14 → U-58 어느 단계든 8시간 비워도 정산 0회(현금, 빚, 남은 초 그대로)', () => {
    for (const g of [fresh(), (() => { const h = fresh(); h.run.cash = 100000; h.family.tree.idle = 2; return h; })()]) {
      g.run.settleIn = 37;
      const snap = JSON.stringify([g.run.cash, g.run.debts, g.run.settleNo, g.run.settleIn]);
      g.run.lastSeenTick = 100000;
      const rep = catchUp(g, flatBars(g, 480), 8 * 3600);
      expect(rep.economySettlements).toBe(0);
      expect(JSON.stringify([g.run.cash, g.run.debts, g.run.settleNo, g.run.settleIn])).toBe(snap);
    }
  });

});
