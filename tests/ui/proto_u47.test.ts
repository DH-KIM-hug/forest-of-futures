// U-47 화면 쪽: 집의 정산 막대, 여러 종목을 함께 든 거래소 꼬리표, 정산당 금리 표기, 처음부터 200배(발도장 한 칸).
import { describe, expect, it } from 'vitest';
import { A, fresh } from '../engine/helpers';
import { officeOffer, ratePct } from '../../src/ui/proto/model';
import { levRuler, marketTabs, orderPreview } from '../../src/ui/vm/trade';
import { MAX_POSITIONS } from '../../src/engine/futures';
import { marketDefs } from '../../src/engine/data';
import type { GameState } from '../../src/engine/types';

/** 첫 대출과 폰 */
const working = (): GameState => {
  const g = fresh();
  A(g, { type: 'borrow', lender: 'shark1' });
  A(g, { type: 'openAccount' });
  return g;
};

describe('여러 종목을 함께 든다 (U-47)', () => {
  it('종목 꼬리표 여섯, 포지션이 있는 종목은 방향과 지금 손익을 안다', () => {
    const g = working();
    g.run.cash = 300_000;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 20_000 }).ok).toBe(true);
    expect(A(g, { type: 'open', market: 'BTH', dir: -1, lev: 25, margin: 20_000 }).ok).toBe(true);
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 50, margin: 20_000 }).ok).toBe(true);
    const tabs = marketTabs(g);
    expect(tabs.map((t) => t.id)).toEqual(marketDefs.filter((m) => m.tradable).map((m) => m.id));
    expect(tabs.map((t) => t.id).at(-1)).toBe('FLY');
    expect(tabs.filter((t) => t.hasPos).map((t) => [t.id, t.posDir])).toEqual([['DTC', 1], ['BTH', -1], ['FLY', 1]]);
    // 막 들어간 판: 시세는 그대로라 손익은 수수료만큼(0 이하)
    for (const t of tabs.filter((x) => x.hasPos)) expect(t.posNet!).toBeLessThanOrEqual(0);
    expect(tabs.find((t) => t.id === 'SMS')!.posNet).toBeNull();
  });
  it('포지션은 종목마다 하나, 거래할 수 있는 종목 수(6)까지', () => {
    expect(MAX_POSITIONS).toBe(6);
    const g = working();
    g.run.cash = 1_000_000;
    for (const m of marketDefs.filter((x) => x.tradable)) expect(A(g, { type: 'open', market: m.id, dir: 1, lev: 5, margin: 10_000 }).ok).toBe(true);
    expect(Object.keys(g.run.positions)).toHaveLength(6);
    expect(orderPreview(g, 'DTC', 1, 5, 10).reason).toBeNull(); // 이미 든 종목은 추가 진입
  });
});

describe('처음부터 200배, 정산당 금리 표기 (U-47)', () => {
  it('50배 위는 막힌 칸이 아니라 발도장 한 번 남은 칸이다', () => {
    const g = working();
    const r = levRuler(g);
    expect(r.filter((n) => n.seal).map((n) => n.lev)).toEqual([100, 200]);
    expect(r.filter((n) => n.locked && !n.seal)).toEqual([]);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    expect(levRuler(g).some((n) => n.locked)).toBe(false);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(false); // 생마다 한 번
  });
  it('금리 %: 1.3, 2, 0.5, 0.33 (반올림으로 1 이나 0 이 되지 않는다)', () => {
    expect(ratePct(0.013)).toBe(1.3);
    expect(ratePct(0.02)).toBe(2);
    expect(ratePct(0.005)).toBe(0.5);
    expect(ratePct(0.0033)).toBe(0.33);
    expect(officeOffer(fresh()).ratePct).toBe(0.8); // 사무소 금리는 엔진이 매기는 오소리 금리(lite.json 0.8%, U-75 고침 F3)
  });
});
