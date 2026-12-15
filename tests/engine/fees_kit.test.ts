// 수수료(fees.ts), 배율 상한, 두꺼비 점집 부적의 돈, 완납 선물(kit.ts)의 물타기와 전화, 하루 한도, 그 저장.
// 환생 나무는 걷어냈다(U-90): 수수료는 기본값에 이번 생의 사정 카드만 붙고, 단추는 가문의 첫 완납(LX01)에 열린다.
import { describe, expect, it } from 'vitest';
import { A, bare, kitOn, openFutures, settleOnce, tickN } from './helpers';
import { balance } from '../../src/engine/data';
import { effectiveLevCaps, feeRate } from '../../src/engine/fees';
import { closeBack, entryFee, levCapNow, liqPrice, waiverAvailable } from '../../src/engine/futures';
import { lifelineAmt, talismanFx, talismanId, wardRefund, wealthBonus } from '../../src/engine/talisman';
import { migrate } from '../../src/engine/save';
import { orderPreview } from '../../src/ui/vm/trade';
import type { GameState, TalismanFx } from '../../src/engine/types';

const T = balance.trading;
/** 오픈 기념 무료 거래(첫 10거래)를 다 쓴 뒤의 기본 수수료율(0.01%) */
const BASE = T.openingEvent.afterFeeRate;
const ref = 68000;
/** 두꺼비 점집 부적: 그 효과의 세 장을 모두 레벨 lv 로 */
function give(g: GameState, fx: TalismanFx, lv = 400): void {
  for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId(fx, t)] = lv;
}
function trader(): GameState {
  const g = bare();
  openFutures(g);
  g.run.stats.freeTradesUsed = 10; // 무료 거래를 다 쓴 판
  return g;
}

describe('수수료', () => {
  it('기본 수수료율 그대로(배율과 상관없다)', () => {
    const g = trader();
    expect(feeRate(g, 10)).toBe(BASE);
    expect(feeRate(g, 200)).toBe(BASE);
  });
  it('진입, 정리, 미리보기가 같은 수수료율을 쓴다', () => {
    const g = trader();
    const rate = feeRate(g, 10);
    const pv = orderPreview(g, 'DTC', 1, 10, 25);
    const cash0 = g.run.cash;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 25 }).ok).toBe(true);
    const p = g.run.positions.DTC;
    const fee = entryFee(p.notional, rate);
    expect(p.feesPaid).toBe(fee);
    expect(pv.fee).toBe(fee);
    expect(p.feeRate).toBeCloseTo(rate, 12);
    expect(g.run.cash).toBe(cash0 - p.margin0 - fee);
    expect(closeBack(p, ref)).toBe(p.margin - fee); // 제자리 정리: 증거금 − 나가는 수수료
    const before = g.run.cash;
    A(g, { type: 'close', market: 'DTC' });
    expect(g.run.cash).toBe(before + p.margin0 - fee);
  });
});

describe('배율 단계(U-47)', () => {
  it('계좌를 열면 50배, 확인서에 발도장을 찍는 순간 200배. 끝난 거래 수는 보지 않는다', () => {
    const g = bare();
    openFutures(g, 50);
    expect(levCapNow(g.run)).toBe(50);
    expect(effectiveLevCaps(g).map((c) => c.cap)).toEqual([50, 200]);
    expect(effectiveLevCaps(g).some((c) => c.closedTrades !== undefined)).toBe(false);
    expect(g.run.futures.closedTrades).toBe(0);
    expect(waiverAvailable(g.run)).toBe(true);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    expect(levCapNow(g.run)).toBe(200);
    expect(waiverAvailable(g.run)).toBe(false); // 생마다 한 번
    const n = bare(); // 계좌가 없으면 확인서도 없다
    expect(A(n, { type: 'signWaiver' }).ok).toBe(false);
  });
  it('첫 완납(LX01)이 있어도 배율 단계는 같다', () => {
    const g = kitOn(bare());
    openFutures(g, 50);
    expect(levCapNow(g.run)).toBe(50);
    expect(effectiveLevCaps(g).map((c) => c.cap)).toEqual([50, 200]);
  });
});

// 옛 B1 한 번 버티기, B3a 고배율 축하금, C2 비상금 주머니의 돈은 두꺼비 점집 부적으로 옮겼다(U-89, engine/talisman.ts). 같은 자리를 부적으로 본다
describe('명줄부(옛 B1 한 번 버티기 자리)', () => {
  it('청산가에 처음 닿으면 넣은 증거금 × 효과를 공짜 증거금으로 얹어 버틴다. 포지션마다 한 번', () => {
    const g = trader();
    give(g, 'life');
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    const p = g.run.positions.DTC;
    const liq0 = liqPrice(p);
    const amt = lifelineAmt(g, 10000);
    expect(amt).toBe(Math.floor(10000 * talismanFx(g, 'life') + 1e-9));
    tickN(g, 1, { DTC: ref * 0.9959 }); // 청산가(약 −0.4%) 아래: 부적 없는 판이면 여기서 끝난다
    const q = g.run.positions.DTC;
    expect(q).toBeDefined();
    expect(q.held).toBe(true);
    expect(q.free).toBe(amt);
    expect(q.buf).toBeUndefined();
    expect(q.margin).toBe(10000 + amt);
    expect(liqPrice(q)).toBeLessThan(liq0); // 청산가가 멀어졌다
    expect(g.run.stats.holdSaves).toBe(1);
    expect(g.run.eventLog.some((e) => e.kind === 'hold' && e.amount === amt)).toBe(true);
    // 두 번째로 닿으면 더는 없다
    tickN(g, 1, { DTC: liqPrice(q) * 0.999 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.lastClose!.liq).toBe(true);
    expect(g.run.stats.holdSaves).toBe(1);
  });
  it('버틴 뒤 정리하면 공짜 증거금은 갚지 않는다: 거래로 돌려받는 돈은 부적이 없던 셈과 같고, 명줄부 돈은 따로 들어온다', () => {
    const g = trader();
    give(g, 'life');
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.9959 });
    const q = g.run.positions.DTC;
    expect(q.free).toBeGreaterThan(0);
    tickN(g, 1, { DTC: ref }); // 제자리로 돌아왔다
    const want = closeBack(q, ref);
    expect(want).toBe(Math.floor(10000 - entryFee(q.notional, q.feeRate)));
    const before = g.run.cash;
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(g.run.cash).toBe(before + want + q.free!);
  });
  it('부적이 없으면 버티지 않는다', () => {
    const g = trader();
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.9955 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.stats.holdSaves).toBeUndefined();
  });
});

describe('재물부(옛 B3a 고배율 축하금 자리)', () => {
  function winAt(wealth: boolean, lev: number): { g: GameState; pnl: number; cash0: number } {
    const g = trader();
    if (wealth) give(g, 'wealth');
    const cash0 = g.run.cash;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev, margin: 10000 }).ok).toBe(true);
    tickN(g, 1, { DTC: ref * 1.002 });
    const p = g.run.positions.DTC;
    const pnl = closeBack(p, g.run.prices.DTC) - p.margin0 - p.feesPaid; // 시세가 낸 손익(수수료 포함)
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    return { g, pnl, cash0 };
  }
  it('따고 닫은 판: 수익 × 효과만큼 현금에 더 얹는다. 거래 손익은 그대로', () => {
    const { g, pnl, cash0 } = winAt(true, 200);
    expect(pnl).toBeGreaterThan(0);
    const bonus = wealthBonus(g, pnl);
    expect(bonus).toBe(Math.floor(pnl * talismanFx(g, 'wealth') + 1e-9));
    expect(bonus).toBeGreaterThan(0);
    expect(g.run.stats.winBonus).toBe(bonus);
    expect((g.run.stats.lastBonus as { amount: number }).amount).toBe(bonus);
    expect(g.run.cash).toBe(cash0 + pnl + bonus);
    const plain = winAt(false, 200);
    expect(plain.pnl).toBe(pnl); // 시세가 낸 손익은 부적과 무관
    expect(plain.g.run.cash).toBe(plain.cash0 + pnl);
  });
  it('배율의 문턱은 없다(50배도 받는다). 진 판, 청산된 판에는 없다', () => {
    const fifty = winAt(true, 50);
    expect(fifty.pnl).toBeGreaterThan(0);
    expect(fifty.g.run.stats.winBonus).toBe(wealthBonus(fifty.g, fifty.pnl));
    const g = trader();
    give(g, 'wealth');
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    tickN(g, 1, { DTC: 67000 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.stats.winBonus).toBeUndefined();
    const h = trader();
    give(h, 'wealth');
    A(h, { type: 'open', market: 'DTC', dir: 1, lev: 100, margin: 10000 });
    tickN(h, 1, { DTC: ref * 0.999 });
    A(h, { type: 'close', market: 'DTC' });
    expect(h.run.stats.winBonus).toBeUndefined();
  });
});

describe('액막이부(옛 C2 비상금 주머니 자리)', () => {
  it('강제 청산 때 넣은 증거금 × 효과가 돌아온다', () => {
    const g = trader();
    give(g, 'ward');
    g.run.futures.levCap = 200;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    const cash = g.run.cash;
    tickN(g, 1, { DTC: 67000 });
    expect(g.run.positions.DTC).toBeUndefined();
    const back = wardRefund(g, 10000);
    expect(back).toBe(Math.floor(10000 * talismanFx(g, 'ward') + 1e-9));
    expect(back).toBeGreaterThan(0);
    expect(g.run.cash).toBe(cash + back);
    const ev = g.run.eventLog.find((e) => e.kind === 'liq:refund')!;
    expect(ev.amount).toBe(back);
    expect(g.run.lastClose!.liq).toBe(true);
    expect(g.run.stats.liqCount).toBe(1);
  });
  it('없으면 한 푼도 돌아오지 않는다', () => {
    const g = trader();
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    const cash = g.run.cash;
    tickN(g, 1, { DTC: 67000 });
    expect(g.run.cash).toBe(cash);
    expect(g.run.eventLog.some((e) => e.kind === 'liq:refund')).toBe(false);
  });
});

describe('증거금 추가(물타기, 마진콜 전화: 완납 선물)', () => {
  it('물타기: 증거금만 늘고 청산가가 멀어진다. 크기와 진입가는 그대로', () => {
    const g = kitOn(trader());
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    const p = g.run.positions.DTC;
    const liq0 = liqPrice(p), n0 = p.notional, e0 = p.entry, cash = g.run.cash;
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 5000 }).ok).toBe(true);
    expect(p.margin).toBe(15000);
    expect(p.margin0).toBe(15000);
    expect(p.notional).toBe(n0);
    expect(p.entry).toBe(e0);
    expect(g.run.cash).toBe(cash - 5000);
    expect(liqPrice(p)).toBeLessThan(liq0);
    expect(liqPrice(p)).toBeCloseTo(e0 * (1 - 15000 / n0 + T.maintenanceRate), 6);
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 1e9 }).ok).toBe(false);
    expect(A(g, { type: 'addMargin', market: 'BTH', amount: 100 }).ok).toBe(false);
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 0 }).ok).toBe(false);
    // 숏은 청산가가 위로 멀어진다
    const s = kitOn(trader());
    A(s, { type: 'open', market: 'DTC', dir: -1, lev: 10, margin: 10000 });
    const l0 = liqPrice(s.run.positions.DTC);
    A(s, { type: 'addMargin', market: 'DTC', amount: 5000 });
    expect(liqPrice(s.run.positions.DTC)).toBeGreaterThan(l0);
  });
  it('완납 전이면 거절', () => {
    const g = trader();
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    const r = A(g, { type: 'addMargin', market: 'DTC', amount: 5000 });
    expect(r.ok).toBe(false);
    expect(g.run.positions.DTC.margin).toBe(10000);
  });
  it('전화: 청산까지 가는 길의 60%를 지나면 포지션마다 한 번 전화가 온다. 그 포지션에만 넣을 수 있다', () => {
    const g = kitOn(trader());
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    // 완납 선물(U-90)은 물타기와 전화를 함께 연다: 전화가 오기 전에도 넣을 수 있어서, 전화 없이는 못 넣는다는 줄은 뺐다
    tickN(g, 1, { DTC: ref * 0.95 }); // ROE −50%: 10배의 청산(약 −99%)까지 아직 60%를 못 갔다
    expect(g.run.marginCall).toBeNull();
    tickN(g, 1, { DTC: ref * 0.925 }); // ROE −75%
    expect(g.run.marginCall).toEqual({ market: 'DTC', tick: g.run.tick });
    expect(g.run.positions.DTC.called).toBe(true);
    const liq0 = liqPrice(g.run.positions.DTC);
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 5000 }).ok).toBe(true);
    expect(liqPrice(g.run.positions.DTC)).toBeLessThan(liq0);
    expect(g.run.marginCall).toBeNull();
    tickN(g, 1, { DTC: ref * 0.90 }); // 다시 깊어져도 두 번은 안 온다
    expect(g.run.positions.DTC).toBeDefined(); // 넣은 덕에 아직 살아 있다
    expect(g.run.marginCall).toBeNull();
  });
  it('전화: 200배에서도 청산(약 −0.4%)보다 전화가 먼저 온다(−0.3% = ROE −60%, 문턱은 청산 ROE −80% 의 60% = −48%)', () => {
    const g = kitOn(trader());
    openFutures(g, 200);
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.998 }); // ROE −40%
    expect(g.run.marginCall).toBeNull();
    tickN(g, 1, { DTC: ref * 0.997 }); // ROE −60%
    expect(g.run.positions.DTC).toBeDefined();
    expect(g.run.marginCall?.market).toBe('DTC');
  });
  it('전화: 끊으면(marginCallDone) 닫히고, 포지션이 닫혀도 지워진다. 완납 전이면 전화는 없다', () => {
    const g = kitOn(trader());
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 });
    expect(g.run.marginCall?.market).toBe('DTC');
    expect(A(g, { type: 'marginCallDone' }).ok).toBe(true);
    expect(g.run.marginCall).toBeNull();
    const h = kitOn(trader());
    A(h, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(h, 1, { DTC: ref * 0.925 });
    tickN(h, 1, { DTC: ref * 0.89 }); // 청산
    expect(h.run.positions.DTC).toBeUndefined();
    expect(h.run.marginCall).toBeNull();
    const n = trader();
    A(n, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(n, 1, { DTC: ref * 0.925 });
    expect(n.run.marginCall).toBeNull();
    expect(n.run.positions.DTC.called).toBeUndefined();
  });
});

describe('하루 한도(완납 선물)', () => {
  it('완납 뒤에만 정할 수 있다', () => {
    const g = trader();
    expect(A(g, { type: 'setDayLimit', value: 5000 }).ok).toBe(false);
    const h = kitOn(trader());
    expect(A(h, { type: 'setDayLimit', value: 0 }).ok).toBe(false);
    expect(A(h, { type: 'setDayLimit', value: 5000 }).ok).toBe(true);
    expect(h.run.dayLossLimit).toBe(5000);
    expect(A(h, { type: 'setDayLimit', value: null }).ok).toBe(true);
    expect(h.run.dayLossLimit).toBeNull();
  });
  it('하루 손실이 한도를 넘으면 진입이 잠기고, 다음 아침에 풀린다', () => {
    const g = kitOn(trader());
    A(g, { type: 'setDayLimit', value: 5000 });
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    tickN(g, 1, { DTC: 67000 }); // 청산 −10,000
    expect(g.run.stats.dayLoss).toBeGreaterThanOrEqual(10000);
    const r = A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 5000 });
    expect(r.ok).toBe(false);
    expect(r.code).toBe('daylimit');
    expect(r.msg).toBe('하루 한도에 닿았습니다. 다음 아침에 풀립니다.');
    const day = balance.settlement.dayCycleSettlements as number;
    settleOnce(g, day - 1);
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 5000 }).ok).toBe(false);
    settleOnce(g, 1); // 새 날 아침
    expect(g.run.settleNo % day).toBe(0);
    expect(g.run.stats.dayLoss).toBe(0);
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 5000 }).ok).toBe(true);
    // 열린 포지션에 더 넣는 것도 잠긴다
    g.run.stats.dayLoss = 6000;
    expect(A(g, { type: 'add', market: 'DTC', margin: 2000 }).code).toBe('daylimit');
    // 정리는 언제나 된다
    expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
  });
  it('한도를 안 정했거나 완납 전이면 잠기지 않는다', () => {
    const g = kitOn(trader());
    g.run.stats.dayLoss = 1e9;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 5000 }).ok).toBe(true);
    const n = trader();
    expect(A(n, { type: 'setDayLimit', value: 1 }).ok).toBe(false); // 완납 선물(U-90) 전에는 한도를 걸 수 없다
    n.run.stats.dayLoss = 1e9;
    expect(A(n, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 5000 }).ok).toBe(true);
  });
});

describe('저장', () => {
  it('마진콜 전화와 하루 한도가 그대로 돌아온다', () => {
    const g = kitOn(trader());
    g.run.dayLossLimit = 3000;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 });
    const back = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(back.run.marginCall?.market).toBe('DTC');
    expect(back.run.dayLossLimit).toBe(3000);
    expect(back.run.positions.DTC.called).toBe(true);
  });
  it('옛 저장(그 칸 없음)은 기본값으로 채워진다', () => {
    const g = bare();
    const raw = JSON.parse(JSON.stringify(g));
    delete raw.run.marginCall; delete raw.run.dayLossLimit;
    const back = migrate(raw)!;
    expect(back.run.marginCall).toBeNull();
    expect(back.run.dayLossLimit).toBeNull();
    expect(feeRate(back, 10)).toBe(feeRate(g, 10));
  });
});
