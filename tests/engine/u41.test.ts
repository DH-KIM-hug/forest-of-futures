// U-41(회차 4) → U-42(회차 5)에서 쉬는 기간을 20번으로 늘렸고, U-47(정산 60초)에서 60번이 되었다: 금리 인상의 쉬는 기간 — 지난번 뒤 정산 60번 안에는 다시 뽑히지 않고, 앞의 인상이 살아 있는 동안에도 뽑히지 않는다. 두 배는 그대로, 효과 길이는 정산 3번(라이트 값, U-75 F2).
// 금리 인상은 오픈 기념 무료 거래가 남은 동안 오지 않는다(U-42): 아래 판들은 무료 거래를 다 쓴 판이다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { bare } from './helpers';
import { eventById, eventsMeta } from '../../src/engine/data';
import { decayEffects, rollEvent } from '../../src/engine/events';

describe('금리 인상의 쉬는 기간 (U-41)', () => {
  beforeEach(() => { eventsMeta.rollProbPerSettlement = 0.35; });
  afterEach(() => { eventsMeta.rollProbPerSettlement = 0; });
  it('두 배와 예고 한 번은 그대로, 효과는 정산 3번(라이트 값), 쉬는 기간은 정산 60번(U-47: 정산 60초라 3배)', () => {
    const e = eventById.rate_hike as unknown as { effect: { value: number; settlements: number }; announceBefore: number; cooldownSettlements: number };
    expect(e.effect).toMatchObject({ type: 'rateMultiplier', value: 2, settlements: 3 });
    expect(e.announceBefore).toBe(1);
    expect(e.cooldownSettlements).toBe(60);
  });
  it('정산 1,200번을 돌려도 두 인상 사이는 늘 60번 이상이고, 살아 있는 동안에는 겹치지 않는다', () => {
    for (const seed of [1, 7, 42, 99]) {
      const g = bare();
      g.run.stats.freeTradesUsed = 10;
      g.run.rng = seed * 7919;
      const at: number[] = [];
      for (let k = 0; k < 1200; k++) {
        g.run.settleNo = k + 5;
        decayEffects(g);
        const active = g.run.effects.some((x) => x.id === 'rate_hike') || g.run.pendingEvents.some((x) => x.id === 'rate_hike');
        const before = g.run.notices.filter((n) => n.id === 'event:rate_hike').length;
        rollEvent(g);
        const fired = g.run.notices.filter((n) => n.id === 'event:rate_hike').length > before;
        if (fired) { expect(active).toBe(false); at.push(g.run.settleNo); }
        g.run.notices = g.run.notices.slice(-3);
      }
      expect(at.length).toBeGreaterThan(3); // 없어진 것이 아니다
      for (let i = 1; i < at.length; i++) expect(at[i] - at[i - 1]).toBeGreaterThanOrEqual(60);
    }
  });
  it('쉬는 기간이 끝나면 다시 뽑힐 수 있다(기록은 뽑힌 정산 번호)', () => {
    const g = bare();
    g.run.stats.freeTradesUsed = 10;
    g.run.settleNo = 80;
    g.run.stats['eventAt.rate_hike'] = 21;
    let fired = false;
    for (let k = 0; k < 400 && !fired; k++) { g.run.rng = k * 31 + 5; g.run.notices = []; rollEvent(g); fired = g.run.notices.some((n) => n.id === 'event:rate_hike'); }
    expect(fired).toBe(false); // 59번 지남: 아직
    g.run.settleNo = 81;
    for (let k = 0; k < 400 && !fired; k++) { g.run.rng = k * 31 + 5; g.run.notices = []; g.run.pendingEvents = []; rollEvent(g); fired = g.run.notices.some((n) => n.id === 'event:rate_hike'); }
    expect(fired).toBe(true);
  });
});
