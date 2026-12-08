// 라이트의 사건: 집 시세와 물려받은 돈 지원금은 뽑지 않고, 이자 내림은 라이트에서만 뽑힌다. 금리 인상의 글은 라이트 글을 쓴다.
import { describe, expect, it } from 'vitest';
import { createGame, stepMut } from '../../src/engine/game';
import { createLiteGame } from '../../src/engine/lite';
import { decayEffects, rollEvent } from '../../src/engine/events';
import { migrate } from '../../src/engine/save';
import { eventById } from '../../src/engine/data';

type G = ReturnType<typeof createLiteGame>;
/** 정산을 많이 지나며 사건을 굴리고, 새로 알린 사건 이름만 모은다 */
function rollMany(g: G, n: number): string[] {
  const ids: string[] = [];
  g.run.settleNo = 50; // 첫 조용한 정산 뒤
  for (let i = 0; i < n; i++) {
    const prev = g.run.notices.at(-1);
    rollEvent(g);
    const cur = g.run.notices.at(-1);
    if (cur && cur !== prev && cur.id?.startsWith('event:')) ids.push(cur.id.slice('event:'.length));
    g.run.effects = [];
    g.run.pendingEvents = [];
    g.run.settleNo += 1;
  }
  return ids;
}

describe('라이트의 사건', () => {
  it('완납하면 인상만 추첨에서 빠지고 금리 인하는 계속 나온다', () => {
    const g = createLiteGame({ seed: 7 });
    g.run.cash = g.run.debts.shark1.principal;
    expect(stepMut(g, { type: 'action', action: { type: 'stamp', lender: 'shark1', mult: 'all' } }).ok).toBe(true);
    const ids = rollMany(g, 800);
    expect(ids).not.toContain('rate_hike');
    expect(ids).toContain('rate_cut');
  });
  it('예고 뒤 완납하고 다음 정산 전에 다시 빌려도 지난 인상은 시작하지 않는다', () => {
    const g = createLiteGame();
    g.run.pendingEvents.push({ id: 'rate_hike', startsIn: 1 });
    g.run.cash = g.run.debts.shark1.principal;
    expect(stepMut(g, { type: 'action', action: { type: 'stamp', lender: 'shark1', mult: 'all' } }).ok).toBe(true);
    expect(stepMut(g, { type: 'action', action: { type: 'borrow', lender: 'shark1' } }).ok).toBe(true);
    decayEffects(g);
    expect(g.run.effects).toEqual([]);
  });
  it.each([0, 1])('빚이 %i인 옛 저장을 열면 인상 예고는 빚이 남은 경우에만 이어진다', debt => {
    const g = createGame();
    g.run.debts.shark1.principal = debt;
    g.run.debts.shark1.inherited = debt;
    g.run.pendingEvents = ['rate_hike', 'housing_slump'].map(id => ({ id, startsIn: 1 }));
    const loaded = migrate(JSON.parse(JSON.stringify(g)))!;
    const expected = debt ? ['rate_hike', 'housing_slump'] : ['housing_slump'];
    expect(loaded.run.pendingEvents.map(e => e.id)).toEqual(expected);
    decayEffects(loaded);
    expect(loaded.run.effects.map(e => e.id)).toEqual(expected);
  });
  it('집 시세와 지원금은 라이트에서 뽑히지 않고, 이자 내림은 뽑힌다', () => {
    const ids = rollMany(createLiteGame({ seed: 7 }), 800);
    expect(ids.length).toBeGreaterThan(20);
    expect(ids).not.toContain('housing_slump');
    expect(ids).not.toContain('housing_crash');
    expect(ids).not.toContain('subsidy');
    expect(ids).toContain('rate_cut');
    expect(ids).toContain('rate_hike');
  });
  it('금리 인상의 글은 라이트 글(숲 대부들, 숲속중앙조합 없음)', () => {
    const g = createLiteGame({ seed: 7 });
    rollMany(g, 800);
    const hike = g.run.notices.filter((n) => n.id === 'event:rate_hike').at(-1);
    expect(hike?.text).toBe(eventById.rate_hike.liteText);
    expect(eventById.rate_hike.liteText).not.toContain('숲속중앙조합');
  });
  it('라이트의 금리 인상과 이자 내림은 정산 세 번 간다(재미 확장 6번: 여섯 번 → 세 번)', () => {
    const g = createLiteGame({ seed: 7 });
    g.run.pendingEvents.push({ id: 'rate_hike', startsIn: 1 });
    decayEffects(g);
    expect(g.run.effects).toEqual([{ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 3 }]);
    for (let i = 0; i < 2; i++) { decayEffects(g); expect(g.run.effects).toHaveLength(1); }
    decayEffects(g);
    expect(g.run.effects).toEqual([]);
    expect(eventById.rate_cut.effect.settlements).toBe(3);
    expect(eventById.rate_cut.text).toContain('정산 세 번');
    expect(eventById.rate_cut.text).not.toContain('6번');
  });
  it('클래식에는 이자 내림이 없고 집 사건이 나온다(지금 그대로)', () => {
    const ids = rollMany(createGame({ seed: 7 }), 800);
    expect(ids).not.toContain('rate_cut');
    expect(ids.some((x) => x === 'housing_slump' || x === 'housing_crash')).toBe(true);
  });
});
