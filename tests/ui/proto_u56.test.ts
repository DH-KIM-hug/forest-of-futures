// U-56(회차 15): 숲 단타방, 등급 수수료, 연습 시세 날다람쥐의 벽시계, 한 번 누르기 정리
import { describe, it, expect } from 'vitest';
import { newRivals, stepRivals, positionHolders, LITE_TRADERS } from '../../src/ui/proto/rivals';
import { tierFee, TIER_FEE_STEP, baseFeeRate } from '../../src/engine/skilltree';
import { SimFeed, SIM_FLY_EPOCH } from '../../src/engine/feed/simFeed';
import { flyPrice } from '../../src/engine/feed/fly';
import { createGame } from '../../src/engine/game';
import { act } from '../../src/engine/actions';
import { CLOSE_GUARD_MS } from '../../src/ui/proto/Trade';

describe('숲 단타방', () => {
  it('같은 씨앗, 같은 값이면 같은 판. 200배 너구리는 값이 반대로 가면 청산된다', () => {
    const px = { FLY: 100, DTC: 68000 };
    let a = newRivals(5, 0), b = newRivals(5, 0);
    const evA: string[] = [], evB: string[] = [];
    for (let t = 1; t <= 400; t++) {
      const p = { FLY: 100 * (1 + 0.004 * Math.sin(t / 9)), DTC: px.DTC };
      const ra = stepRivals(a, t, p, { FLY: Math.sign(Math.cos(t / 9)) }, ['FLY', 'DTC']); a = ra.state; evA.push(...ra.events.map((e) => e.id + e.kind + e.at));
      const rb = stepRivals(b, t, p, { FLY: Math.sign(Math.cos(t / 9)) }, ['FLY', 'DTC']); b = rb.state; evB.push(...rb.events.map((e) => e.id + e.kind + e.at));
    }
    expect(evA).toEqual(evB);
    expect(evA.some((e) => e.startsWith('raccoonliq'))).toBe(true);
    expect(a.r.raccoon.liqs).toBeGreaterThan(0);
  });
  it('라이트 단타방에는 현재 판을 든 손님만 보이고 청산되면 바로 사라진다', () => {
    const prices = { FLY: 100 };
    const s = newRivals(1, 0, LITE_TRADERS);
    expect(Object.keys(s.r)).toEqual(['raccoon']);
    expect(positionHolders(s, {}, prices, LITE_TRADERS)).toEqual([]);
    const opened = stepRivals(s, 60, prices, { FLY: 1 }, ['FLY'], LITE_TRADERS);
    // 예전 저장에서 제외된 손님이 아직 판을 들고 있어도 명단에 넣지 않는다.
    opened.state.r.weasel = { ...opened.state.r.raccoon };
    const rows = positionHolders(opened.state, {}, prices, LITE_TRADERS);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'raccoon', positions: [{ market: 'FLY', dir: 1, lev: 200, roe: 0 }] });
    const closed = stepRivals(opened.state, 61, { FLY: 99 }, {}, ['FLY'], LITE_TRADERS);
    expect(closed.events.map((e) => e.kind)).toEqual(['liq']);
    expect(positionHolders(closed.state, {}, prices, LITE_TRADERS)).toEqual([]);
  });

  it('내가 여러 종목을 들면 한 명으로 보이고 마지막 판까지 닫으면 빠진다', () => {
    const g = createGame({ seed: 2, prices: { FLY: 100, DTC: 100 } });
    g.run.futures.open = true;
    g.run.cash = 100_000;
    const rows = () => positionHolders(null, g.run.positions, g.run.prices, LITE_TRADERS);
    expect(rows()).toEqual([]);
    for (const market of ['DTC', 'FLY']) {
      expect(act(g, { type: 'open', market, dir: 1, lev: 5, margin: 10_000 }).ok).toBe(true);
    }
    expect(rows()).toHaveLength(1);
    expect(rows()[0].positions.map((p) => p.market)).toEqual(['DTC', 'FLY']);
    expect(act(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(rows()[0].positions.map((p) => p.market)).toEqual(['FLY']);
    expect(act(g, { type: 'close', market: 'FLY' }).ok).toBe(true);
    expect(rows()).toEqual([]);
  });
});

describe('등급 수수료(사용자 결정)', () => {
  it('한 등급마다 0.001%p, 절반에서 멈춘다', () => {
    expect(tierFee(0.0001, 0)).toBeCloseTo(0.0001, 12);
    expect(tierFee(0.0001, 1)).toBeCloseTo(0.00009, 12);
    expect(tierFee(0.0001, 5)).toBeCloseTo(0.00005, 12);
    expect(tierFee(0.0001, 9)).toBeCloseTo(0.00005, 12);
    expect(tierFee(0, 3)).toBe(0);
    expect(TIER_FEE_STEP).toBe(0.00001);
  });
  it('엔진: setFeeTier 로 기본 수수료율이 준다', () => {
    const g = createGame({ seed: 3 });
    const before = baseFeeRate(g.run);
    expect(act(g, { type: 'setFeeTier', tier: 2 }).ok).toBe(true);
    expect(g.run.feeTier).toBe(2);
    if (before > 0) expect(baseFeeRate(g.run)).toBeLessThan(before);
  });
});

it('연습 시세의 날다람쥐: 기준 시각을 주면 그 시각의 값(실시간 판과 같은 함수)', () => {
  const now = 1_790_000_000;
  const f = new SimFeed(9, 0, now);
  const t = f.next();
  expect(t.p.FLY[0]).toBeCloseTo(flyPrice(now + 1), 9);
  const d = new SimFeed(9).next();
  expect(d.p.FLY[0]).toBeCloseTo(flyPrice(SIM_FLY_EPOCH + 1), 9);
  f.rebase({}, 50, now + 100);
  expect(f.next().p.FLY[0]).toBeCloseTo(flyPrice(now + 151), 9);
});

it('한 번 누르기 정리의 가드는 0.3초', () => {
  expect(CLOSE_GUARD_MS).toBe(300);
});

it('빌리고 전부 갚기를 되풀이해도 갚은 원금(금박 도장, 황금 도토코인의 기준)은 순 갚음만 센다', () => {
  const g = createGame({ seed: 5 });
  g.run.cash = 1_000_000;
  for (let i = 0; i < 4; i++) {
    act(g, { type: 'borrow', lender: 'shark1' });
    act(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
  }
  const repaid = (g.run.stats['repaid.shark1'] as number | undefined) ?? 0;
  expect(repaid).toBe(400_000); // 엄마 빚 30만 + 처음 빌린 10만. 그 뒤 세 번의 빌리고 갚기는 0
  expect((g.run.stats['repaidGross.shark1'] as number | undefined) ?? 0).toBeGreaterThan(repaid);
});
