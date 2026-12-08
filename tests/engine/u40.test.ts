// U-40(회차 3): FRX 숲거래소 오픈 기념 — 수수료 무료. 끝나면 0.01%(U-46: 0.02% → 0.01%). 시세·청산 공식은 그대로.
// 2026-12-08(재미 확장 선행 작업): 정산 60번 무료 → 「첫 10거래 무료」. 생마다 처음 열 번의 거래(새로 연 판)는 들어갈 때도 나올 때도 무료다.
// 길잡이 판과 추가 진입은 세지 않고, 무료로 연 판은 무료 거래를 다 쓴 뒤에도 추가 진입과 출구가 무료다.
import { afterEach, describe, expect, it } from 'vitest';
import { A, bare, openFutures, settleOnce, tickN } from './helpers';
import { balance } from '../../src/engine/data';
import { applyBirth, baseFeeRate, feeEventLeft, feeRate, freeTradesUsed, openingEvent, paidFeeRate } from '../../src/engine/skilltree';
import { exitFee, liqPrice } from '../../src/engine/futures';
import { createGame } from '../../src/engine/game';
import { migrate } from '../../src/engine/save';
import type { GameState } from '../../src/engine/types';

const T = balance.trading as typeof balance.trading & { openingEvent: { freeTrades: number; afterFeeRate: number } };
const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
afterEach(() => act1(false));
function trader(levels: Record<string, number> = {}): GameState {
  const g = bare();
  openFutures(g);
  g.family.skill = { ...levels };
  applyBirth(g);
  g.run.cash = 1_000_000;
  g.run.debts.shark1.principal = 0; g.run.debts.capital.principal = 0; // 정산이 살림을 건드리지 않게
  return g;
}
/** 판 하나를 열고 닫는다(시세 그대로) */
function roundTrip(g: GameState, margin = 10_000, lev = 10): void {
  expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev, margin }).ok).toBe(true);
  tickN(g, 1);
  expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
}

describe('오픈 기념 수수료 무료: 첫 10거래 (U-40, 2026-12-08)', () => {
  it('숫자: 첫 10거래 무료, 다 쓰면 0.01%(U-46, 옛 0.04% · 0.02%보다 싸다). 1막 시제품에서만 켜진다', () => {
    expect(T.openingEvent).toMatchObject({ freeTrades: 10, afterFeeRate: 0.0001 });
    expect((T.openingEvent as { freeSettlements?: number }).freeSettlements).toBeUndefined();
    expect(T.openingEvent.afterFeeRate).toBeLessThan(T.feeRate);
    expect(openingEvent()).toBeNull();
    const g = trader();
    expect(feeEventLeft(g.run)).toBe(0);
    expect(baseFeeRate(g.run)).toBe(T.feeRate); // 이벤트가 없는 판은 그대로 0.04%
    act1(true);
    expect(openingEvent()).not.toBeNull();
    expect(feeEventLeft(g.run)).toBe(10);
    expect(feeRate(g, 200)).toBe(0);
  });
  it('남은 횟수는 새 판을 열 때마다 하나씩 준다. 정산이 지나가도 줄지 않는다', () => {
    act1(true);
    const g = trader();
    settleOnce(g, 5);
    expect(g.run.settleNo).toBe(5);
    expect(feeEventLeft(g.run)).toBe(10);
    for (let k = 0; k < 10; k++) {
      expect(feeEventLeft(g.run)).toBe(10 - k);
      expect(feeRate(g, 50)).toBe(0);
      const cash0 = g.run.cash;
      roundTrip(g);
      expect(g.run.cash).toBe(cash0); // 시세가 그대로면 본전: 들어갈 때도 나올 때도 수수료가 없다
    }
    expect(freeTradesUsed(g.run)).toBe(10);
    expect(feeEventLeft(g.run)).toBe(0);
    expect(feeRate(g, 50)).toBeCloseTo(0.0001, 12);
    // 열한 번째 판부터 낸다: 10만 × 0.01% 를 들어갈 때 한 번, 나올 때 한 번
    const cash0 = g.run.cash;
    roundTrip(g);
    expect(cash0 - g.run.cash).toBe(20);
    settleOnce(g, 3);
    expect(feeRate(g, 50)).toBeCloseTo(0.0001, 12); // 다시 무료가 되지 않는다
  });
  it('무료인 동안: 들어갈 때·나올 때 한 푼도 안 낸다. 청산가는 수수료가 있을 때와 같다(시세·청산 공식은 건드리지 않는다)', () => {
    const paid = trader();
    A(paid, { type: 'open', market: 'DTC', dir: 1, lev: 50, margin: 50_000 });
    const liqPaid = liqPrice(paid.run.positions.DTC);
    expect(paid.run.positions.DTC.feeFree).toBeUndefined();
    act1(true);
    const g = trader();
    const cash0 = g.run.cash;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 50, margin: 50_000 }).ok).toBe(true);
    const p = g.run.positions.DTC;
    expect(p.feeFree).toBe(true);
    expect(p.feesPaid).toBe(0);
    expect(g.run.cash).toBe(cash0 - 50_000);
    expect(exitFee(p)).toBe(0);
    expect(liqPrice(p)).toBe(liqPaid);
    expect(g.run.stats.eventNotional).toBe(2_500_000); // 다 썼을 때 "아낀 수수료"를 셈할 크기
    tickN(g, 3);
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(g.run.cash).toBe(cash0); // 시세가 그대로면 본전: 수수료가 없다
  });
  it('전부 걸기: 수수료 몫을 떼지 않고 가진 돈 전부가 증거금이 된다', () => {
    act1(true);
    const g = trader();
    g.run.cash = 80_000;
    A(g, { type: 'open', market: 'DTC', dir: -1, lev: 200, marginPct: 100 });
    expect(g.run.positions.DTC.margin0).toBe(80_000);
    expect(g.run.cash).toBe(0);
  });
  it('다 쓴 뒤: 0.01%를 내고, 나무의 할인(A1·A4)은 거기서부터 붙는다. 0 이 되지는 않는다', () => {
    act1(true);
    const g = trader({ R: 1, A1: 30, A2: 1, A3a: 1, A4: 30 });
    g.run.stats.freeTradesUsed = 10;
    const r = feeRate(g, 25);
    expect(r).toBeLessThan(0.0001 * 0.36);
    expect(r).toBeGreaterThan(0);
    const plain = trader();
    plain.run.stats.freeTradesUsed = 10;
    const cash0 = plain.run.cash;
    A(plain, { type: 'open', market: 'DTC', dir: 1, lev: 50, margin: 50_000 });
    expect(plain.run.positions.DTC.feesPaid).toBe(250); // 250만 × 0.01%
    expect(plain.run.positions.DTC.feeFree).toBeUndefined();
    expect(plain.run.cash).toBe(cash0 - 50_250);
    expect(plain.run.stats.eventNotional ?? 0).toBe(0);
  });
  it('다 쓴 뒤 등급 할인(FRX 회원 등급)이 곧바로 붙는다', () => {
    act1(true);
    const g = trader();
    g.run.feeTier = 3;
    expect(feeRate(g, 50)).toBe(0); // 무료 거래가 남은 동안에는 등급과 상관없이 0
    g.run.stats.freeTradesUsed = 10;
    expect(feeRate(g, 50)).toBeCloseTo(0.00007, 12);
  });
  it('열 번째 판: 무료 거래를 다 쓴 뒤에 들고만 있으면 출구도 무료다. 그다음에 여는 판부터 낸다', () => {
    act1(true);
    const g = trader();
    g.run.stats.freeTradesUsed = 9;
    const cash0 = g.run.cash;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 }).ok).toBe(true);
    expect(feeEventLeft(g.run)).toBe(0);
    expect(g.run.cash).toBe(cash0 - 50_000);
    settleOnce(g, 2);
    const living = cash0 - 50_000 - g.run.cash; // 정산 두 번의 생활비(빚은 없다)
    const p = g.run.positions.DTC;
    expect(p).toMatchObject({ feeRate: 0, feesPaid: 0, feeFree: true });
    expect(exitFee(p)).toBe(0);
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - living);
    expect(g.run.stats.eventNotional).toBe(500_000);
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 }).ok).toBe(true);
    expect(g.run.positions.DTC.feesPaid).toBe(50); // 50만 × 0.01%
    expect(g.run.positions.DTC.feeFree).toBeUndefined();
  });
  it('무료 거래가 남아 있는 동안의 추가 진입은 무료고, 무료 거래를 더 쓰지 않는다', () => {
    act1(true);
    const g = trader();
    g.run.stats.freeTradesUsed = 4;
    const cash0 = g.run.cash;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 }).ok).toBe(true);
    expect(A(g, { type: 'add', market: 'DTC', margin: 50_000 }).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 100_000);
    expect(freeTradesUsed(g.run)).toBe(5);
    expect(g.run.positions.DTC.feeRate).toBe(0);
    expect(exitFee(g.run.positions.DTC)).toBe(0);
    expect(g.run.stats.eventNotional).toBe(1_000_000); // 무료로 오간 크기에는 무료 추가 진입도 들어간다
  });
  it('무료로 연 판은 무료 거래를 다 쓴 뒤에도 추가 진입이 무료다(쪼개 넣기의 둘째, 셋째 몫도 같은 주문이다)', () => {
    act1(true);
    const g = trader();
    g.run.stats.freeTradesUsed = 9;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 }).ok).toBe(true);
    expect(feeEventLeft(g.run)).toBe(0);
    const before = g.run.cash;
    expect(A(g, { type: 'add', market: 'DTC', margin: 50_000 }).ok).toBe(true);
    expect(A(g, { type: 'add', market: 'DTC', margin: 50_000 }).ok).toBe(true);
    expect(before - g.run.cash).toBe(100_000);
    const p = g.run.positions.DTC;
    expect(p).toMatchObject({ feeRate: 0, feesPaid: 0, feeFree: true });
    expect(exitFee(p)).toBe(0);
    expect(freeTradesUsed(g.run)).toBe(10);
    expect(g.run.stats.eventNotional).toBe(1_500_000);
  });
  it('반 익절을 한 판의 추가 진입은 수수료를 낸다, 무료 거래가 남아 있어도(판 하나를 넣었다 뺐다 하며 끝없이 무료로 거래할 수 없다)', () => {
    act1(true);
    const g = trader({ R: 1, A1: 1 });
    g.run.stats.freeTradesUsed = 8;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true);
    expect(feeEventLeft(g.run)).toBe(1);
    const p0 = g.run.refPrice.DTC;
    tickN(g, 1, { DTC: p0 * 1.001 });
    expect(A(g, { type: 'half', market: 'DTC' }).ok).toBe(true); // 무료로 연 판이라 반 익절의 출구도 무료다
    const p = g.run.positions.DTC;
    expect(p.notional).toBe(1_000_000);
    const paid = paidFeeRate(g, 200);
    expect(paid).toBeGreaterThan(0);
    expect(paid).toBeLessThan(T.openingEvent.afterFeeRate); // 나무의 할인(A1)은 붙는다
    const before = g.run.cash;
    expect(A(g, { type: 'add', market: 'DTC', margin: 10_000 }).ok).toBe(true);
    const fee = Math.ceil(2_000_000 * paid - 1e-9); // 엔진의 올림(ceilS)
    expect(fee).toBe(185); // 200만 × 0.01% × (1 − 단골 수수료 7.5%)
    expect(before - g.run.cash).toBe(10_000 + fee);
    expect(p.feeRate).toBeCloseTo((paid * 2_000_000) / 3_000_000, 12); // 무료 100만 + 유료 200만의 가중 평균
    expect(Math.abs(exitFee(p) - fee)).toBeLessThanOrEqual(1); // 나올 때도 유료로 넣은 몫만
    expect(feeEventLeft(g.run)).toBe(1); // 무료 거래는 그대로 남아 있다
    expect(g.run.stats.eventNotional).toBe(2_000_000); // 유료 추가 진입은 무료로 오간 크기에 들지 않는다
    // 넣었다 뺐다를 되풀이해도 넣을 때마다 낸다
    let fees = 0;
    for (let i = 0; i < 5; i++) {
      tickN(g, 1, { DTC: g.run.prices.DTC * 1.001 });
      expect(A(g, { type: 'half', market: 'DTC' }).ok).toBe(true);
      const paidBefore = g.run.positions.DTC.feesPaid;
      expect(A(g, { type: 'add', market: 'DTC', margin: 10_000 }).ok).toBe(true);
      fees += g.run.positions.DTC.feesPaid - paidBefore;
    }
    expect(fees).toBe(5 * fee);
  });
  it('수수료를 내고 연 판의 추가 진입은 그 판을 열 때의 수수료율로 낸다', () => {
    act1(true);
    const g = trader();
    g.run.stats.freeTradesUsed = 10;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 });
    const before = g.run.cash;
    expect(A(g, { type: 'add', market: 'DTC', margin: 50_000 }).ok).toBe(true);
    expect(before - g.run.cash).toBe(50_000 + 50);
    expect(g.run.positions.DTC.feeRate).toBeCloseTo(0.0001, 12);
    expect(exitFee(g.run.positions.DTC)).toBe(100); // 100만 × 0.01%
  });
  it('길잡이 판(튜토리얼)은 무료이지만 무료 거래를 쓰지 않는다', () => {
    act1(true);
    const g = trader();
    g.run.tutTrade = true;
    const cash0 = g.run.cash;
    roundTrip(g);
    delete g.run.tutTrade;
    expect(g.run.cash).toBe(cash0);
    expect(g.run.futures.closedTrades).toBe(1);
    expect(freeTradesUsed(g.run)).toBe(0);
    expect(feeEventLeft(g.run)).toBe(10);
  });
  it('비상금 주머니(C2)의 보험료는 무료 거래에도 낸다(무료는 거래소 수수료만)', () => {
    act1(true);
    const g = trader({ R: 1, C1: 1, C2: 1 });
    expect(feeRate(g, 10)).toBeCloseTo(0.0001, 12);
  });
  it('생마다 다시 시작한다: 새 생은 쓴 무료 거래가 0 이다', () => {
    act1(true);
    const g = trader();
    g.run.stats.freeTradesUsed = 12;
    expect(feeEventLeft(g.run)).toBe(0);
    const next = bare();
    expect(next.run.stats.freeTradesUsed).toBe(0);
    expect(feeEventLeft(next.run)).toBe(10);
  });
  it('옛 저장(무료 거래 셈이 없다): 쓴 수를 끝난 거래 수로 어림한다(많아야 10). 새로 열면 거기서부터 센다', () => {
    act1(true);
    const g = trader();
    delete g.run.stats.freeTradesUsed;
    g.run.settleNo = 30; // 예전 규칙으로는 무료 기간 한가운데
    g.run.futures.closedTrades = 4;
    expect(freeTradesUsed(g.run)).toBe(4);
    expect(feeEventLeft(g.run)).toBe(6);
    roundTrip(g);
    expect(g.run.stats.freeTradesUsed).toBe(5);
    expect(feeEventLeft(g.run)).toBe(5);
    const old = trader();
    delete old.run.stats.freeTradesUsed;
    old.run.futures.closedTrades = 25;
    expect(feeEventLeft(old.run)).toBe(0);
    expect(feeRate(old, 50)).toBeCloseTo(0.0001, 12);
  });
  it('저장을 읽을 때: 셈이 없던 저장에는 0 을 채우지 않고, 셈이 있는 저장은 그대로 읽는다', () => {
    act1(true);
    const old = JSON.parse(JSON.stringify(createGame({ seed: 3 })));
    delete old.run.stats.freeTradesUsed;
    old.run.futures.closedTrades = 7;
    const a = migrate(old)!;
    expect(a.run.stats.freeTradesUsed).toBeUndefined();
    expect(feeEventLeft(a.run)).toBe(3);
    const cur = JSON.parse(JSON.stringify(createGame({ seed: 3 })));
    cur.run.stats.freeTradesUsed = 2;
    cur.run.futures.closedTrades = 7;
    const b = migrate(cur)!;
    expect(b.run.stats.freeTradesUsed).toBe(2);
    expect(feeEventLeft(b.run)).toBe(8);
  });
});
