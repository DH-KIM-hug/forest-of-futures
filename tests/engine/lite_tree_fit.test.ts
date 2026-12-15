// 라이트에서 아무 일도 하지 않던 나무 노드를 라이트에 맞춘다(2026-12-08 사용자 지시 「맞춰서 바꾸기」).
// B2 꼬리: 전화로 넣는 돈에 오소리가 얹어 준다. C4 장부 정리: 코인 빚 줄을 갚으면 장부에서 더 지운다. A3a 초봉 차트: 긴 창의 길이.
import { describe, expect, it } from 'vitest';
import { A, bare, fresh, kitOn, openFutures, tickN } from './helpers';
import { applyBirth, longChartSec } from '../../src/engine/skilltree';
import { closeBack, liqPrice } from '../../src/engine/futures';
import { lifelineAmt, talismanId } from '../../src/engine/talisman';
import type { GameState, TalismanFx } from '../../src/engine/types';

/** 이번 생에 켜진 노드를 바로 정한다 */
function on(g: GameState, levels: Record<string, number>): void {
  g.family.skill = { ...levels };
  applyBirth(g);
}
function trader(levels: Record<string, number> = {}): GameState {
  const g = bare();
  openFutures(g);
  on(g, levels);
  g.run.stats.freeTradesUsed = 10;
  return g;
}
const tail = (cap: number, lv: number) => cap * (1 - 0.85 ** lv);
/** 두꺼비 점집 부적(U-89): 그 효과의 세 장을 모두 레벨 lv 로 */
function give(g: GameState, fx: TalismanFx, lv: number): void {
  for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId(fx, t)] = lv;
}

describe('B2 마진콜 전화의 꼬리: 전화로 넣는 돈에 오소리가 얹어 준다', () => {
  // 전화와 물타기의 문은 완납 선물(U-90, kitOn). 꼬리의 숫자는 아직 나무의 것이다
  it('얹은 돈은 오소리 몫(buf)이다. 증거금은 그만큼 늘지만 넣은 돈(margin0)에는 들지 않는다', () => {
    const g = kitOn(trader({ B2: 3 }));
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 }); // 청산까지 가는 길의 60%를 지났다: 전화가 온다
    expect(g.run.marginCall?.market).toBe('DTC');
    const cash0 = g.run.cash;
    const r = A(g, { type: 'addMargin', market: 'DTC', amount: 5000 });
    const lent = Math.floor(5000 * tail(0.5, 3) + 1e-9);
    expect(lent).toBeGreaterThan(0);
    expect(r).toMatchObject({ ok: true, amount: 5000, lent });
    const p = g.run.positions.DTC;
    expect(p.buf).toBe(lent);
    expect(p.margin).toBe(15000 + lent);
    expect(p.margin0).toBe(15000);
    expect(g.run.cash).toBe(cash0 - 5000);
    expect(g.run.eventLog.some((e) => e.kind === 'callLend' && e.amount === lent)).toBe(true);
  });
  it('정리하면 얹은 돈은 먼저 돌려준다(손에 오는 돈은 얹은 돈이 없던 셈과 같다)', () => {
    const g = kitOn(trader({ B2: 3 }));
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 });
    A(g, { type: 'addMargin', market: 'DTC', amount: 5000 });
    tickN(g, 1, { DTC: ref });
    const q = g.run.positions.DTC;
    const want = closeBack(q, ref);
    expect(want).toBe(closeBack({ ...q, margin: q.margin - q.buf!, buf: 0 }, ref));
    const before = g.run.cash;
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(g.run.cash).toBe(before + want);
  });
  it('전화로 넣은 뒤 명줄부가 잡으면 오소리 몫은 그대로, 명줄부 돈은 따로 얹힌다', () => {
    const g = kitOn(trader({ B2: 1 }));
    give(g, 'life', 5);
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 });
    A(g, { type: 'addMargin', market: 'DTC', amount: 2000 });
    const lent = Math.floor(2000 * tail(0.5, 1) + 1e-9);
    const q = g.run.positions.DTC;
    expect(q.buf).toBe(lent);
    tickN(g, 1, { DTC: liqPrice(q) * 0.9996 }); // 청산가에 닿았다
    const held = lifelineAmt(g, 12000); // 명줄부는 넣은 돈(margin0) 기준
    expect(held).toBeGreaterThan(0);
    const p = g.run.positions.DTC;
    expect(p).toBeDefined();
    expect(p.held).toBe(true);
    expect(p.buf).toBe(lent);
    expect(p.free).toBe(held);
    expect(p.margin).toBe(12000 + lent + held);
  });
  it('물타기(B3b)로 넣는 돈에는 얹지 않는다. 전화를 받아 넣는 돈만', () => {
    const g = kitOn(trader({ B2: 3, B3b: 1 }));
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    const r = A(g, { type: 'addMargin', market: 'DTC', amount: 5000 });
    expect(r.ok).toBe(true);
    expect(r.lent ?? 0).toBe(0);
    expect(g.run.positions.DTC.buf ?? 0).toBe(0);
    expect(g.run.positions.DTC.margin).toBe(15000);
  });
});

describe('C4 장부 정리: 코인 빚 줄을 갚으면 오소리가 장부에서 더 지운다', () => {
  const rate = (lv: number) => 0.05 + tail(0.15, lv);
  it('코인 빚을 갚은 돈 × (5% + 꼬리)를 더 지운다. 지운 몫은 갚은 돈(금박 도장, 황금 도토코인)으로 세지 않는다', () => {
    const g = fresh();
    on(g, { C4: 1 });
    g.run.cash = 50000;
    expect(g.run.debts.shark1).toMatchObject({ principal: 300000, inherited: 300000 });
    const r = A(g, { type: 'stamp', lender: 'shark1', mult: 1 });
    const off = Math.floor(10000 * rate(1) + 1e-9);
    expect(off).toBe(725);
    expect(r).toMatchObject({ ok: true, paid: 10000, writeOff: off });
    expect(g.run.debts.shark1.principal).toBe(300000 - 10000 - off);
    expect(g.run.debts.shark1.inherited).toBe(300000 - 10000 - off);
    expect(g.run.cash).toBe(40000);
    expect(g.run.stats['repaid.shark1']).toBe(10000);
    expect(g.run.stats.writeOff).toBe(off);
  });
  it('빌린 돈 줄부터 갚는다: 새로 빌린 돈을 갚는 동안은 지우지 않는다(빌렸다 갚기로 빚을 지울 수 없다)', () => {
    const g = fresh();
    on(g, { C4: 2 });
    g.run.cash = 0;
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true); // 장부 40만: 빌린 돈 10만 + 코인 빚 30만
    expect(g.run.debts.shark1).toMatchObject({ principal: 400000, inherited: 300000 });
    const r = A(g, { type: 'stamp', lender: 'shark1', mult: 10 });
    expect(r).toMatchObject({ ok: true, paid: 100000 });
    expect(r.writeOff ?? 0).toBe(0);
    expect(g.run.debts.shark1.principal).toBe(300000);
    // 코인 빚 줄에 닿아야 지운다
    g.run.cash = 10000;
    const r2 = A(g, { type: 'stamp', lender: 'shark1', mult: 1 });
    expect(r2.writeOff).toBe(Math.floor(10000 * rate(2) + 1e-9));
    // 다시 빌렸다 갚아도 그 몫은 빌린 돈 줄이라 지우지 않는다
    const low = g.run.debts.shark1.principal;
    A(g, { type: 'borrow', lender: 'shark1' });
    const r3 = A(g, { type: 'stamp', lender: 'shark1', mult: 10 });
    expect(r3.writeOff ?? 0).toBe(0);
    expect(g.run.debts.shark1.principal).toBe(low);
  });
  it('다 갚게 되는 도장은 지워 줄 몫만큼 덜 낸다(전부 갚기로 내도 손해가 없다)', () => {
    const g = fresh();
    on(g, { C4: 1 });
    g.run.debts.shark1 = { principal: 10000, inherited: 10000, overdue: 0, rateCap: 0.008 };
    g.run.cash = 50000;
    let x = 0;
    while (x + Math.floor(x * rate(1) + 1e-9) < 10000) x++;
    const r = A(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
    expect(r).toMatchObject({ ok: true, paid: x, cleared: true, writeOff: 10000 - x });
    expect(g.run.debts.shark1.principal).toBe(0);
    expect(g.run.cash).toBe(50000 - x);
  });
  it('노드가 없으면 지우지 않는다', () => {
    const g = fresh();
    g.run.cash = 50000;
    const r = A(g, { type: 'stamp', lender: 'shark1', mult: 1 });
    expect(r.writeOff ?? 0).toBe(0);
    expect(g.run.debts.shark1.principal).toBe(290000);
  });
});

describe('A3a 초봉 차트: 긴 창은 2분 + 꼬리(상한 8분)', () => {
  it('레벨이 오를수록 길어지고 10분을 넘지 않는다', () => {
    expect(longChartSec(trader({ A3a: 1 }).run)).toBe(120 + Math.round(tail(480, 1)));
    expect(longChartSec(trader({ A3a: 5 }).run)).toBe(120 + Math.round(tail(480, 5)));
    expect(longChartSec(trader({ A3a: 60 }).run)).toBeLessThanOrEqual(600);
    expect(longChartSec(trader().run)).toBe(120);
  });
});

describe('강제 청산 때 돌아온 돈의 기록에 가운데점이 없다', () => {
  it('액막이부', () => {
    const g = trader();
    give(g, 'ward', 5);
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.8 });
    const e = g.run.eventLog.find((x) => x.kind === 'liq:refund');
    expect(e).toBeDefined();
    expect(e!.text).toBe('액막이부가 증거금 일부를 돌려줬다');
    expect(e!.text).not.toMatch(/·/);
  });
});
