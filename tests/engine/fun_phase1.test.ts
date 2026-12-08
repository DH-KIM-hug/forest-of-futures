// 재미 확장 1단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 4번): 기사회생 도장, 연승과 연속 청산, 오소리 대부의 라면값. 라이트의 조용한 정산 5번.
// 수수료 무료 10거래(선행 작업)는 u40.test.ts 가 본다.
import { afterEach, describe, expect, it } from 'vitest';
import { A, bare, openFutures, settleOnce, tickN } from './helpers';
import { balance, eventsMeta } from '../../src/engine/data';
import { dangerOf, liqDistPct, liqPrice, processBar, RAMEN_LIQS } from '../../src/engine/futures';
import { forecast } from '../../src/engine/settlement';
import { livingDue } from '../../src/engine/selectors';
import { quietSettlements, rollEvent } from '../../src/engine/events';
import { createLiteGame } from '../../src/engine/lite';
import { createGame } from '../../src/engine/game';
import { migrate } from '../../src/engine/save';
import { dangerOf as uiDanger } from '../../src/ui/proto/tension';
import type { GameState } from '../../src/engine/types';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
afterEach(() => { act1(false); eventsMeta.rollProbPerSettlement = 0; });
const MR = balance.trading.maintenanceRate as number;

/** 수수료 없는 판(첫 10거래 무료)을 하는 생: 손에 100만, 빚 없음 */
function trader(): GameState {
  act1(true);
  const g = bare();
  openFutures(g);
  g.run.cash = 1_000_000;
  g.run.debts.shark1.principal = 0; g.run.debts.capital.principal = 0;
  return g;
}
const P0 = (g: GameState) => g.run.refPrice.DTC;
const open = (g: GameState, lev = 200, dir: 1 | -1 = 1, margin = 10_000) => expect(A(g, { type: 'open', market: 'DTC', dir, lev, margin }).ok).toBe(true);
/** 시세를 진입가의 k 배로 한 틱 */
const to = (g: GameState, k: number) => tickN(g, 1, { DTC: P0(g) * k });
const close = (g: GameState) => expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
/** 딴 판 하나(+20%) */
function win(g: GameState): void { open(g); to(g, 1.001); close(g); to(g, 1); }
/** 그냥 진 판 하나(−20%, 청산 아님) */
function lose(g: GameState): void { open(g); to(g, 0.999); close(g); to(g, 1); }
/** 강제 청산 하나(200배 롱, −1%) */
function liq(g: GameState): void { open(g); to(g, 0.99); expect(g.run.positions.DTC).toBeUndefined(); to(g, 1); }

describe('위험도 셈은 엔진과 화면이 같다', () => {
  it('dangerOf: 진입가 0, 청산가 1. 화면(tension.ts)이 엔진의 것을 그대로 쓴다', () => {
    for (const lev of [1, 10, 50, 200]) for (const d of [-1, 0, 0.03, 0.2, 1.5, 40, 120]) expect(uiDanger(d, lev, MR)).toBe(dangerOf(d, lev, MR));
    expect(dangerOf(0.4, 200)).toBeCloseTo(0, 9);
    expect(dangerOf(0, 200)).toBe(1);
    expect(dangerOf(0.06, 200)).toBeCloseTo(0.85, 9);
  });
  it('liqDistPct: 청산가까지 남은 거리(지금 값의 %). 넘어갔으면 0', () => {
    const g = trader();
    open(g);
    const p = g.run.positions.DTC;
    const lq = liqPrice(p);
    expect(liqDistPct(p, p.entry)).toBeCloseTo(((p.entry - lq) / p.entry) * 100, 9);
    expect(liqDistPct(p, lq * 0.999)).toBe(0);
    const s = trader();
    open(s, 200, -1);
    const q = s.run.positions.DTC;
    expect(liqDistPct(q, q.entry)).toBeCloseTo(((liqPrice(q) - q.entry) / q.entry) * 100, 9);
    expect(liqDistPct(q, liqPrice(q) * 1.001)).toBe(0);
  });
});

describe('기사회생: 청산가 코앞까지 갔다가 따고 나온 판 (4번 ①)', () => {
  it('들고 있는 동안 가장 컸던 위험과 가장 가까웠던 거리를 판에 적는다', () => {
    const g = trader();
    open(g);
    to(g, 0.999);
    const p = g.run.positions.DTC;
    const d1 = p.minLiqDistPct!;
    expect(p.maxDanger).toBeCloseTo(dangerOf(d1, 200), 12);
    expect(p.maxDanger).toBeGreaterThan(0.2);
    to(g, 0.9965);
    const d2 = p.minLiqDistPct!;
    expect(d2).toBeLessThan(d1);
    expect(d2).toBeCloseTo(((0.9965 - 0.996) / 0.9965) * 100, 6);
    expect(p.maxDanger).toBeGreaterThanOrEqual(0.85);
    const peak = p.maxDanger!;
    to(g, 1.002); // 멀어져도 기록은 남는다
    expect(p.maxDanger).toBe(peak);
    expect(p.minLiqDistPct).toBe(d2);
  });
  it('도장: 위험 0.85 를 넘겼다가 수수료를 내고도 1% 넘게 따고 닫으면 끝난 판 기록에 거리가 남는다. 돈은 더 주지 않는다', () => {
    const g = trader();
    const cash0 = g.run.cash;
    open(g);
    to(g, 0.9965);
    to(g, 1.001);
    const dist = g.run.positions.DTC.minLiqDistPct!;
    close(g);
    const f = g.run.recentFinishes!.DTC;
    expect(f.savePct).toBeCloseTo(dist, 12);
    expect(f.savePct!).toBeLessThan(0.06);
    expect(g.run.stats.comebacks).toBe(1);
    // 같은 값에 닫은 평범한 판과 손에 든 돈이 같다
    const plain = trader();
    open(plain);
    to(plain, 1.001);
    close(plain);
    expect(plain.run.recentFinishes!.DTC.savePct).toBeUndefined();
    expect(g.run.cash - cash0).toBe(plain.run.cash - 1_000_000);
  });
  it('익절로 닫혀도 도장이다', () => {
    const g = trader();
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000, tp: 20 }).ok).toBe(true);
    to(g, 0.9965);
    to(g, 1.002);
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.recentFinishes!.DTC.kind).toBe('tp');
    expect(g.run.recentFinishes!.DTC.savePct).toBeGreaterThan(0);
  });
  it('도장이 아닌 판: 위험이 모자랐다, 잃고 나왔다, 1%도 못 땄다, 청산됐다, 길잡이 판이다', () => {
    const far = trader();
    open(far); to(far, 0.998); to(far, 1.001); close(far); // 위험 0.5
    expect(far.run.recentFinishes!.DTC.savePct).toBeUndefined();

    const lost = trader();
    open(lost); to(lost, 0.9965); to(lost, 0.9995); close(lost);
    expect(lost.run.recentFinishes!.DTC.pnl).toBeLessThan(0);
    expect(lost.run.recentFinishes!.DTC.savePct).toBeUndefined();

    const tiny = trader();
    open(tiny); to(tiny, 0.9965); to(tiny, 1.00002); close(tiny); // +0.4%
    expect(tiny.run.recentFinishes!.DTC.pnl).toBeGreaterThan(0);
    expect(tiny.run.recentFinishes!.DTC.savePct).toBeUndefined();

    const dead = trader();
    open(dead); to(dead, 0.9965); to(dead, 0.99);
    expect(dead.run.recentFinishes!.DTC.kind).toBe('liq');
    expect(dead.run.recentFinishes!.DTC.savePct).toBeUndefined();

    const tut = trader();
    tut.run.tutTrade = true;
    open(tut); to(tut, 0.9965); to(tut, 1.001); close(tut);
    expect(tut.run.recentFinishes?.DTC).toBeUndefined();
    expect(tut.run.stats.comebacks ?? 0).toBe(0);
    expect(tut.family.bestSave).toBeUndefined();
    for (const g of [far, lost, tiny, dead]) { expect(g.run.stats.comebacks ?? 0).toBe(0); expect(g.family.bestSave).toBeUndefined(); }
  });
  it('수수료를 내는 판은 수수료를 빼고 1%를 넘겨야 한다', () => {
    act1(true);
    const g = bare();
    openFutures(g);
    g.run.cash = 1_000_000;
    g.run.stats.freeTradesUsed = 10; // 무료 거래를 다 썼다: 200배 왕복 수수료 4%
    open(g);
    to(g, 0.9965);
    to(g, 1.00022); // 시세 +4.4%, 수수료 4% → +0.4%
    close(g);
    const f = g.run.recentFinishes!.DTC;
    expect(f.pnl).toBeGreaterThan(0);
    expect(f.pnl / f.margin).toBeLessThan(0.01);
    expect(f.savePct).toBeUndefined();
  });
  it('가문의 기록(bestSave): 가장 가까웠던 판 하나만 남는다. 생이 바뀌어도 남고 저장에도 남는다', () => {
    const g = trader();
    open(g, 50); to(g, 0.9825); to(g, 1.01); close(g); to(g, 1);
    const first = g.family.bestSave!;
    expect(first).toMatchObject({ market: 'DTC', lev: 50, at: g.family.generation });
    expect(first.roe).toBeCloseTo(50, 6);
    open(g); to(g, 0.9965); to(g, 1.001); close(g); to(g, 1);
    const second = g.family.bestSave!;
    expect(second.pct).toBeLessThan(first.pct);
    expect(second.lev).toBe(200);
    open(g, 50); to(g, 0.9825); to(g, 1.01); close(g); // 더 먼 기사회생은 기록을 바꾸지 않는다
    expect(g.family.bestSave).toEqual(second);
    expect(g.run.stats.comebacks).toBe(3);
    const loaded = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(loaded.family.bestSave).toEqual(second);
    expect(migrate(JSON.parse(JSON.stringify(createGame({ seed: 2 }))))!.family.bestSave).toBeUndefined();
  });
  it('자리를 비운 사이의 봉: 불리한 쪽 끝까지 갔다 온 것으로 치고 그 거리를 적는다', () => {
    const g = trader();
    open(g);
    const p = g.run.positions.DTC;
    const px = P0(g);
    processBar(g, { market: 'DTC', n0: g.run.tick, o: px, h: px * 1.0005, l: px * 0.9965, c: px * 1.0003, vol: 60, buy: 0.5, st: 'open' });
    expect(g.run.positions.DTC).toBe(p);
    expect(p.minLiqDistPct).toBeCloseTo(((0.9965 - 0.996) / 0.9965) * 100, 6);
    expect(p.maxDanger).toBeGreaterThanOrEqual(0.85);
  });
  it('오소리가 대신 버텨 준 판(B1)은 옮겨진 청산가로 잰다: 거리 0 이 찍혀 가문의 기록을 영영 막지 않는다', () => {
    const g = trader();
    g.run.skill = { R: 1, B1: 1 };
    open(g);
    const p = g.run.positions.DTC;
    to(g, 0.9959); // 청산가(0.996)를 지났다. 오소리가 넣은 돈으로 청산가가 더 멀어진다
    expect(g.run.positions.DTC).toBe(p);
    expect(p.held).toBe(true);
    expect(p.minLiqDistPct).toBeGreaterThan(0);
    expect(p.minLiqDistPct).toBeCloseTo(liqDistPct(p, P0(g) * 0.9959), 9);
    expect(p.maxDanger).toBeLessThan(1);
    to(g, 1.001); close(g); to(g, 1);
    const first = g.family.bestSave!;
    expect(first.pct).toBeGreaterThan(0);
    expect(g.run.recentFinishes!.DTC.savePct).toBe(first.pct);
    // 그 뒤의 더 가까운 판이 기록을 바꾼다
    g.run.skill = {};
    open(g); to(g, 0.99601); to(g, 1.001); close(g);
    expect(g.family.bestSave!.pct).toBeLessThan(first.pct);
    expect(g.family.bestSave!.pct).toBeGreaterThan(0);
  });
  it('자리를 비운 사이의 봉에서 오소리가 버텨 준 판도 옮겨진 청산가로 잰다', () => {
    const g = trader();
    g.run.skill = { R: 1, B1: 1 };
    open(g);
    const p = g.run.positions.DTC;
    const px = P0(g);
    processBar(g, { market: 'DTC', n0: g.run.tick, o: px, h: px * 1.0005, l: px * 0.9959, c: px * 1.0003, vol: 60, buy: 0.5, st: 'open' });
    expect(g.run.positions.DTC).toBe(p);
    expect(p.held).toBe(true);
    expect(p.minLiqDistPct).toBeGreaterThan(0);
    expect(p.minLiqDistPct).toBeCloseTo(liqDistPct(p, px * 0.9959), 9);
  });
  it('추가 진입으로 청산가가 바뀌면 그 전의 아슬아슬함은 지운다: 작은 판의 위기가 큰 판의 도장이 되지 않는다', () => {
    const g = trader();
    open(g, 200, 1, 1_000);
    to(g, 0.9965);
    expect(g.run.positions.DTC.maxDanger).toBeGreaterThanOrEqual(0.85);
    expect(A(g, { type: 'add', market: 'DTC', margin: 100_000 }).ok).toBe(true);
    expect(g.run.positions.DTC.maxDanger).toBeUndefined();
    expect(g.run.positions.DTC.minLiqDistPct).toBeUndefined();
    to(g, 0.9967); close(g); to(g, 1);
    const f = g.run.recentFinishes!.DTC;
    expect(f.pnl).toBeGreaterThan(1_010); // 넣은 돈 101,000 의 1% 넘게 땄다
    expect(f.savePct).toBeUndefined();
    expect(g.family.bestSave).toBeUndefined();
    expect(g.run.stats.comebacks ?? 0).toBe(0);
    // 넣은 뒤에 다시 코앞까지 갔다 오면 도장이다
    open(g, 200, 1, 1_000);
    expect(A(g, { type: 'add', market: 'DTC', margin: 1_000 }).ok).toBe(true);
    to(g, 0.9965); to(g, 1.001); close(g);
    expect(g.run.recentFinishes!.DTC.savePct).toBeGreaterThan(0);
  });
  it('물타기(B3b)로 증거금을 더 넣어 청산가를 민 판도 그 전의 아슬아슬함은 지운다', () => {
    const g = trader();
    g.run.skill = { R: 1, B3b: 1 };
    open(g);
    to(g, 0.9965);
    expect(g.run.positions.DTC.maxDanger).toBeGreaterThanOrEqual(0.85);
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 10_000 }).ok).toBe(true);
    expect(g.run.positions.DTC.maxDanger).toBeUndefined();
    to(g, 1.001); close(g);
    expect(g.run.recentFinishes!.DTC.savePct).toBeUndefined();
    expect(g.family.bestSave).toBeUndefined();
  });
});

describe('연승과 연속 청산 (4번 ②)', () => {
  it('딴 판이 이어지면 연승이 는다. 진 판이 끊는다', () => {
    const g = trader();
    expect(g.run.winStreak).toBeUndefined();
    win(g); win(g); win(g);
    expect(g.run.winStreak).toBe(3);
    expect(g.run.liqStreak).toBe(0);
    lose(g);
    expect(g.run.winStreak).toBe(0);
    win(g);
    expect(g.run.winStreak).toBe(1);
  });
  it('연속 청산은 딴 판이 끊는다. 그냥 진 판은 끊지 않는다', () => {
    const g = trader();
    win(g);
    liq(g);
    expect(g.run).toMatchObject({ winStreak: 0, liqStreak: 1 });
    lose(g);
    expect(g.run.liqStreak).toBe(1);
    liq(g);
    expect(g.run.liqStreak).toBe(2);
    win(g);
    expect(g.run).toMatchObject({ winStreak: 1, liqStreak: 0 });
  });
  it('길잡이 판은 세지 않는다. 엔딩이 읽는 옛 셈(stats.winStreak, stats.liqStreak)은 그대로다', () => {
    const g = trader();
    g.run.tutTrade = true;
    win(g);
    liq(g);
    delete g.run.tutTrade;
    expect(g.run.winStreak).toBeUndefined();
    expect(g.run.liqStreak).toBeUndefined();
    expect(g.run.stats.liqStreak).toBe(1); // 옛 셈은 길잡이 판도 센다
    liq(g);
    lose(g);
    expect(g.run.liqStreak).toBe(1);
    expect(g.run.stats.liqStreak).toBe(0); // 옛 셈은 어떤 정리든 끊는다
  });
  it('예전 저장(연승 칸이 없다)에서도 그대로 이어 센다', () => {
    const g = trader();
    const loaded = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(loaded.run.winStreak).toBeUndefined();
    openFutures(loaded);
    win(loaded);
    expect(loaded.run.winStreak).toBe(1);
  });
});

describe('세 번째 연속 청산: 오소리 대부의 라면값 (4번 ②)', () => {
  /** 빚을 지고 손에 돈이 넉넉한 라이트 생 */
  function lite(): GameState {
    act1(true);
    const g = createLiteGame({ seed: 5 });
    openFutures(g);
    g.run.cash = 1_000_000;
    g.run.settleIn = 60; // 라이트의 첫 추심원은 일찍 온다(firstVisitSec): 판을 여닫는 동안 정산이 끼지 않게
    return g;
  }
  it('숫자: 세 번', () => { expect(RAMEN_LIQS).toBe(3); });
  it('세 번째에 다음 정산의 생활비가 한 번 0 이 된다. 그다음 정산부터는 다시 낸다', () => {
    const g = lite();
    const living = livingDue(g);
    expect(living).toBe(1000);
    liq(g); liq(g);
    expect(g.run.livingWaiveNext).toBeUndefined();
    liq(g);
    expect(g.run.liqStreak).toBe(3);
    expect(g.run.livingWaiveNext).toBe(true);
    expect(livingDue(g)).toBe(0);
    expect(forecast(g).living).toBe(0);
    const interest = forecast(g).interest;
    const cash0 = g.run.cash;
    settleOnce(g);
    expect(g.run.lastSettlement).toMatchObject({ living: 0, livingWaived: true, unpaid: 0 });
    expect(cash0 - g.run.cash).toBe(interest); // 이자만 냈다
    expect(g.run.livingWaiveNext).toBeUndefined();
    expect(livingDue(g)).toBe(living);
    const cash1 = g.run.cash;
    settleOnce(g);
    expect(g.run.lastSettlement!.living).toBe(living);
    expect(g.run.lastSettlement!.livingWaived).toBeUndefined();
    expect(cash1 - g.run.cash).toBe(interest + living);
  });
  it('네 번째, 다섯 번째 청산에는 다시 주지 않는다. 연속 청산이 끊겼다가 다시 세 번이면 또 준다', () => {
    const g = lite();
    liq(g); liq(g); liq(g);
    settleOnce(g);
    liq(g); liq(g);
    expect(g.run.liqStreak).toBe(5);
    expect(g.run.livingWaiveNext).toBeUndefined();
    win(g);
    liq(g); liq(g); liq(g);
    expect(g.run.livingWaiveNext).toBe(true);
  });
  it('본편(집이 있는 생)에는 없다: 생활비가 커서 가장 작은 판으로 일부러 세 번 청산당하는 편이 남는다', () => {
    const g = trader();
    g.run.house = 4;
    const living = livingDue(g);
    expect(living).toBeGreaterThan(3 * (balance.trading.minMargin as number)); // 가장 작은 판 세 개보다 크다
    liq(g); liq(g); liq(g);
    expect(g.run.liqStreak).toBe(3); // 셈은 그대로 한다
    expect(g.run.livingWaiveNext).toBeUndefined();
    expect(livingDue(g)).toBe(living);
    settleOnce(g);
    expect(g.run.lastSettlement!.livingWaived).toBeUndefined();
  });
  it('라이트의 생활비는 가장 작은 판 세 개보다 작다(일부러 청산당해도 남지 않는다)', () => {
    const g = lite();
    expect(livingDue(g)).toBeLessThan(3 * (balance.trading.minMargin as number));
  });
});

describe('라이트의 조용한 정산은 5번 (선행 작업)', () => {
  it('숫자: 라이트 5번, 본편 9번', () => {
    expect(quietSettlements(createLiteGame().run)).toBe(5);
    expect(quietSettlements(createGame().run)).toBe(9);
  });
  it('라이트는 다섯 번째 정산부터 사건이 굴러간다(네 번째까지는 조용하다)', () => {
    eventsMeta.rollProbPerSettlement = 1;
    const fired = (settleNo: number): boolean => {
      const g = createLiteGame({ seed: 11 });
      g.run.settleNo = settleNo;
      g.run.notices = [];
      rollEvent(g);
      return g.run.notices.some((n) => n.id?.startsWith('event:'));
    };
    expect(fired(4)).toBe(false);
    expect(fired(5)).toBe(true);
  });
  it('무료 거래를 다 쓰고 다섯 번의 정산이 지난 라이트 생에는 금리 인상이 뽑힌다. 무료 거래가 남았으면 안 뽑힌다', () => {
    act1(true);
    eventsMeta.rollProbPerSettlement = 1;
    const hikes = (used: number): number => {
      let k = 0;
      for (let seed = 0; seed < 300; seed++) {
        const g = createLiteGame({ seed: 7 });
        g.run.settleNo = 5; g.run.stats.freeTradesUsed = used; g.run.rng = seed * 131 + 7; g.run.notices = [];
        rollEvent(g);
        if (g.run.notices.some((n) => n.id === 'event:rate_hike')) k++;
      }
      return k;
    };
    expect(hikes(9)).toBe(0);
    expect(hikes(10)).toBeGreaterThan(20);
  });
});
