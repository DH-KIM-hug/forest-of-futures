// 재미 확장 4단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 3번): 숲속 증권. 배당주 3, 숲 기관 3, 작전주 2.
// 등락률은 정산마다 한 번, 실제 주식 수십 년치 하루 등락율 눈금(data/stock_returns.json)에서 뽑는다(사용자 지시 2026-12-08).
// 값은 그 사이 1초마다 오르내리다가 정산 때 그 등락률에 닿는다(U-84, 자세한 시험은 lite_stock_walk.test.ts).
// 선물 시세와 판의 난수는 건드리지 않는다. 주식으로 번 돈은 전광판 자산에서 빠진다(stockGain).
import { afterEach, describe, expect, it } from 'vitest';
import { A, settleOnce, tickN } from './helpers';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { interestDue, livingDue, netWorth } from '../../src/engine/selectors';
import { settlementShort } from '../../src/engine/settlement';
import { migrate } from '../../src/engine/save';
import { STOCK_RETURNS, sampleReturn, seated, stockDps, stockGain, stockPx, stockValue } from '../../src/engine/stockFx';
import { STOCKS, STOCK_RULES, stockById, stockState, stockSummary, stockViews, stocksRoll } from '../../src/engine/stocks';
import type { GameState } from '../../src/engine/types';

const DEFS0 = JSON.stringify(STOCKS);
afterEach(() => {
  // 시험이 바꾼 확률을 되돌린다
  const back = JSON.parse(DEFS0) as typeof STOCKS;
  back.forEach((d, i) => Object.assign(STOCKS[i], d));
});

/** 빚을 다 갚은 부자 살림(주식 탭이 열릴 만한): 빚 0, 손에 cash */
function rich(cash = 3_000_000, seed = 3, gen = 1): GameState {
  const g = createLiteGame({ seed });
  g.family.generation += gen - 1;
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = cash;
  g.run.stats.freeTradesUsed = 10;
  stockState(g);
  return g;
}
/** 값이 안 움직이는 장(시험이 등락을 따로 볼 때 말고는 조용하게) */
function calm(g: GameState): void {
  for (const d of STOCKS) { d.scale = 0; if (d.mood) d.mood.p = 0; if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; } }
  void g;
}
const buy = (g: GameState, id: string, qty: number) => A(g, { type: 'stock', op: 'buy', id, qty });
const sell = (g: GameState, id: string, qty: number) => A(g, { type: 'stock', op: 'sell', id, qty });
const st = (g: GameState) => g.run.stocks!;
/** 그 초의 값(U-84) */
const px = (g: GameState, id: string) => stockPx(g.run, id);
/** 지난 정산 값 */
const close = (g: GameState, id: string) => st(g).q[id].px;
const own = (g: GameState, id: string) => st(g).own[id];
const view = (g: GameState, id: string) => stockViews(g).find((v) => v.id === id)!;
const news = (g: GameState) => st(g).news.map((n) => `${n.id}:${n.kind}`);

describe('종목 여덟 개 (data/stocks.json)', () => {
  it('계획서의 여덟 종목이 그 값으로 있다', () => {
    expect(STOCKS.map((d) => d.id)).toEqual(['PWR', 'REIT', 'NUT', 'BDR', 'FRX', 'ACN', 'FLYB', 'CROW']);
    expect(STOCKS.map((d) => d.base)).toEqual([10_000, 25_000, 50_000, 20_000, 50_000, 10_000, 5_000, 15_000]);
    expect(STOCKS.map((d) => d.group)).toEqual(['div', 'div', 'div', 'inst', 'inst', 'inst', 'meme', 'meme']);
    expect(STOCKS.map((d) => d.dps)).toEqual([45, 160, 175, 100, 125, 30, 0, 30]); // 주당 배당금(도토리, U-86)
    for (const id of ['BDR', 'FRX', 'ACN']) expect(stockById[id].shares).toBe(100);
    expect(stockById.NUT.grow).toMatchObject({ every: 10, step: 25, max: 425 });
    expect(stockById.FLYB.lab).toMatchObject({ pass: { p: 0.02, mul: 2.2 }, dilute: { p: 0.03, mul: 0.65 }, delist: { p: 0.005 }, relistAfter: 5 });
    expect(stockById.CROW.liqPop).toMatchObject({ min: 0.08, max: 0.15 });
    expect(stockById.FRX.feeBack).toBe(0.8);
    expect(STOCK_RULES.majority).toBe(51);
  });

  it('전력공사 23만 어치면 배당이 생활비를 넘는다(계획서의 셈)', () => {
    const g = rich();
    calm(g);
    buy(g, 'PWR', 23);
    settleOnce(g);
    expect(stockSummary(g).div).toBe(1035);
    expect(stockSummary(g).div).toBeGreaterThan(livingDue(g));
  });

  it('화면 글에 가운데점이 없다', () => {
    expect(JSON.stringify(STOCKS)).not.toContain('·');
  });
});

describe('등락율: 실제 주식 수십 년치의 눈금에서 뽑는다', () => {
  it('성격 여덟 개마다 513개의 눈금이 작은 것부터 서 있다', () => {
    expect(Object.keys(STOCK_RETURNS.refs)).toEqual(['utility', 'reit', 'staples', 'lender', 'exchange', 'news', 'biotech', 'logistics']);
    for (const [k, q] of Object.entries(STOCK_RETURNS.refs)) {
      expect(q.length, k).toBe(513);
      for (let i = 1; i < q.length; i++) expect(q[i], `${k} ${i}`).toBeGreaterThanOrEqual(q[i - 1]);
      expect(q[0], k).toBeLessThan(-0.05 / STOCK_RETURNS.unit);
      expect(q[512], k).toBeGreaterThan(0.05 / STOCK_RETURNS.unit);
    }
    for (const d of STOCKS) expect(STOCK_RETURNS.refs[d.ref], d.id).toBeDefined();
  });

  it('뽑은 값의 평균과 흔들림이 그 성격의 실제 주식과 같다', () => {
    const stat = (ref: string) => {
      const h = { rng: 12345 };
      const a = Array.from({ length: 40_000 }, () => sampleReturn(h, ref));
      const mean = a.reduce((x, y) => x + y, 0) / a.length;
      const sd = Math.sqrt(a.reduce((x, y) => x + (y - mean) ** 2, 0) / a.length);
      return { mean, sd, min: Math.min(...a), max: Math.max(...a) };
    };
    const u = stat('utility');
    expect(u.sd).toBeGreaterThan(0.011);
    expect(u.sd).toBeLessThan(0.015);
    expect(Math.abs(u.mean)).toBeLessThan(0.0006);
    expect(u.min).toBeGreaterThanOrEqual(-0.125);
    expect(u.max).toBeLessThanOrEqual(0.134);
    const b = stat('biotech');
    expect(b.sd).toBeGreaterThan(0.045);
    expect(b.sd).toBeLessThan(0.07);
    expect(b.max).toBeGreaterThan(0.3);
    // 전력 회사는 얌전하고 바이오는 사납다
    expect(b.sd).toBeGreaterThan(u.sd * 3);
  });

  it('지난 정산 값은 정산 때만 바뀌고, 그 사이 지금 값은 1초마다 걷는다(U-84)', () => {
    const g = rich();
    const p0 = STOCKS.map((d) => close(g, d.id));
    expect(p0).toEqual(STOCKS.map((d) => d.base));
    expect(STOCKS.map((d) => px(g, d.id))).toEqual(p0);
    tickN(g, 30);
    expect(STOCKS.map((d) => close(g, d.id))).toEqual(p0);
    expect(STOCKS.map((d) => px(g, d.id)).filter((p, i) => p !== p0[i]).length).toBeGreaterThanOrEqual(5);
    settleOnce(g);
    const p1 = STOCKS.map((d) => close(g, d.id));
    expect(p1.filter((p, i) => p !== p0[i]).length).toBeGreaterThanOrEqual(5);
    for (const d of STOCKS) expect(st(g).q[d.id].hist).toEqual([d.base, close(g, d.id)]);
    settleOnce(g, 30);
    // 지난 값은 스무 개까지 남는다(상장폐지됐다 돌아온 종목은 처음부터 다시 센다)
    for (const d of STOCKS) expect(st(g).q[d.id].hist.length).toBeLessThanOrEqual(STOCK_RULES.histKeep);
    expect(st(g).q.PWR.hist.length).toBe(STOCK_RULES.histKeep);
  });

  it('같은 씨앗의 같은 생은 같은 값, 다른 생은 다른 값', () => {
    const a = rich(3_000_000, 7, 1);
    const b = rich(3_000_000, 7, 1);
    const c = rich(3_000_000, 7, 2);
    for (const g of [a, b, c]) settleOnce(g, 5);
    expect(STOCKS.map((d) => px(a, d.id))).toEqual(STOCKS.map((d) => px(b, d.id)));
    expect(STOCKS.map((d) => px(a, d.id))).not.toEqual(STOCKS.map((d) => px(c, d.id)));
  });

  it('판의 난수도 선물 시세도 건드리지 않는다', () => {
    const g = rich();
    buy(g, 'PWR', 10);
    const rng = g.run.rng;
    const prices = JSON.stringify(g.run.prices);
    for (let i = 0; i < 50; i++) stocksRoll(g);
    buy(g, 'FLYB', 3);
    sell(g, 'PWR', 10);
    expect(g.run.rng).toBe(rng);
    expect(JSON.stringify(g.run.prices)).toBe(prices);
  });

  it('값은 1 아래로 내려가지 않는다', () => {
    const g = rich();
    st(g).q.FLYB.px = 2;
    stockById.FLYB.lab!.dilute.p = 1;
    for (let i = 0; i < 10; i++) stocksRoll(g);
    expect(px(g, 'FLYB')).toBeGreaterThanOrEqual(1);
  });
});

describe('사고팔기', () => {
  it('사면 값 × 수량만큼 손의 돈이 나가고, 순자산은 그대로다', () => {
    const g = rich(1_000_000);
    const nw = netWorth(g.run);
    const r = buy(g, 'PWR', 10);
    expect(r.ok).toBe(true);
    expect(g.run.cash).toBe(900_000);
    expect(own(g, 'PWR')).toMatchObject({ qty: 10, cost: 100_000, fresh: 10 });
    expect(stockValue(g.run)).toBe(100_000);
    expect(netWorth(g.run)).toBe(nw);
  });

  it('돈이 모자라면, 수량이 이상하면, 모르는 종목이면 아무것도 안 바뀐다', () => {
    const g = rich(15_000);
    const before = JSON.stringify(g.run);
    expect(buy(g, 'PWR', 2)).toMatchObject({ ok: false, code: 'cash' });
    expect(buy(g, 'PWR', 0)).toMatchObject({ ok: false, code: 'qty' });
    expect(buy(g, 'PWR', 1.5)).toMatchObject({ ok: false, code: 'qty' });
    expect(buy(g, 'NOPE', 1)).toMatchObject({ ok: false, code: 'none' });
    expect(sell(g, 'PWR', 1)).toMatchObject({ ok: false, code: 'qty' });
    expect(JSON.stringify(g.run)).toBe(before);
  });

  it('숲 기관은 100주까지만 있다', () => {
    const g = rich(10_000_000);
    expect(buy(g, 'ACN', 100).ok).toBe(true);
    expect(buy(g, 'ACN', 1)).toMatchObject({ ok: false, code: 'full' });
    expect(view(g, 'ACN')).toMatchObject({ qty: 100, stakePct: 100, room: 0 });
    // 배당주는 끝이 없다
    expect(buy(g, 'PWR', 300).ok).toBe(true);
  });

  it('팔면 번 돈이 실현 손익에 적힌다. 나눠 팔면 산 값도 나눠 준다', () => {
    const g = rich(1_000_000);
    calm(g);
    buy(g, 'PWR', 10);
    st(g).q.PWR.px = 12_000;
    expect(sell(g, 'PWR', 4)).toMatchObject({ ok: true, amount: 8_000 });
    expect(g.run.cash).toBe(900_000 + 48_000);
    expect(own(g, 'PWR')).toMatchObject({ qty: 6, cost: 60_000 });
    expect(st(g).realizedPnl).toBe(8_000);
    st(g).q.PWR.px = 9_000;
    expect(sell(g, 'PWR', 6)).toMatchObject({ ok: true, amount: -6_000 });
    expect(own(g, 'PWR')).toBeUndefined();
    expect(st(g).realizedPnl).toBe(2_000);
  });

  it('끝난 생에서는 사고팔 수 없다', () => {
    const g = rich();
    buy(g, 'PWR', 1);
    g.run.over = true;
    const before = JSON.stringify(g.run);
    expect(buy(g, 'PWR', 1).ok).toBe(false);
    expect(sell(g, 'PWR', 1).ok).toBe(false);
    expect(JSON.stringify(g.run)).toBe(before);
  });
});

describe('배당', () => {
  it('정산 때 주식 수 × 주당 배당금이 손에 들어온다. 방금 산 주식은 다음 정산부터다', () => {
    const g = rich(1_000_000);
    calm(g);
    buy(g, 'PWR', 20);
    expect(stockSummary(g).div).toBe(0); // 아직 받을 배당이 없다
    const c0 = g.run.cash;
    settleOnce(g);
    expect(g.run.cash).toBe(c0 - livingDue(g));
    expect(own(g, 'PWR').fresh ?? 0).toBe(0);
    expect(stockSummary(g).div).toBe(900);
    const c1 = g.run.cash;
    settleOnce(g);
    expect(g.run.cash).toBe(c1 + 900 - livingDue(g));
    expect(st(g).dividendsTotal).toBe(900);
    expect(st(g).lastDiv).toBe(900);
  });

  it('주당 배당금은 값을 따라 움직이지 않는다: 값이 두 배가 되어도, 반 토막이 나도 그대로다(U-86)', () => {
    const g = rich(1_000_000);
    calm(g);
    buy(g, 'PWR', 20);
    settleOnce(g);
    expect(stockSummary(g).div).toBe(900);
    st(g).q.PWR.px = 20_000; // 지난 정산 값이 두 배
    st(g).q.PWR.w = Math.log(1.3); // 그 초의 값은 거기서 30% 더
    expect(px(g, 'PWR')).toBe(26_000);
    expect(stockSummary(g).div).toBe(900);
    expect(view(g, 'PWR').dps).toBe(45);
    st(g).q.PWR.px = 5_000;
    delete st(g).q.PWR.w;
    expect(stockSummary(g).div).toBe(900);
    expect(view(g, 'PWR').dps).toBe(45);
    const c0 = g.run.cash;
    settleOnce(g);
    expect(g.run.cash).toBe(c0 + 900 - livingDue(g));
    expect(st(g).lastDiv).toBe(900);
  });

  it('더 사도 배당이 느는 것은 다음 정산부터다. 팔 때는 방금 산 것부터 나간다', () => {
    const g = rich(2_000_000);
    calm(g);
    buy(g, 'PWR', 20);
    settleOnce(g);
    buy(g, 'PWR', 30);
    expect(own(g, 'PWR')).toMatchObject({ qty: 50, fresh: 30 });
    expect(stockSummary(g).div).toBe(900);
    sell(g, 'PWR', 10);
    expect(own(g, 'PWR')).toMatchObject({ qty: 40, fresh: 20 });
    expect(stockSummary(g).div).toBe(900);
    sell(g, 'PWR', 30);
    expect(own(g, 'PWR')).toMatchObject({ qty: 10, fresh: 0 });
    expect(stockSummary(g).div).toBe(450);
  });

  it('배당이 먼저 들어오고 생활비가 나간다: 손이 비어도 빚이 안 생긴다', () => {
    const g = rich(400_000);
    calm(g);
    buy(g, 'PWR', 30);
    settleOnce(g);
    g.run.cash = 0;
    settleOnce(g);
    expect(g.run.cash).toBe(1350 - 1000);
    expect(g.run.debts.shark1.principal).toBe(0);
    expect(own(g, 'PWR').qty).toBe(30);
    expect(g.run.lastSettlement?.refer).toBeUndefined();
  });

  it('잣나무 소비재: 다 팔지 않고 정산 열 번을 버틸 때마다 내 주당 배당금이 25 오른다(425 까지)', () => {
    const g = rich(5_000_000);
    calm(g);
    buy(g, 'NUT', 2);
    expect(stockDps(g.run, 'NUT')).toBe(175);
    settleOnce(g, 9);
    expect(stockDps(g.run, 'NUT')).toBe(175);
    settleOnce(g);
    expect(stockDps(g.run, 'NUT')).toBe(200);
    sell(g, 'NUT', 1); // 하나 남겼다: 그대로
    settleOnce(g, 10);
    expect(stockDps(g.run, 'NUT')).toBe(225);
    settleOnce(g, 200);
    expect(stockDps(g.run, 'NUT')).toBe(425);
    sell(g, 'NUT', 1); // 다 팔았다: 처음부터
    buy(g, 'NUT', 1);
    expect(stockDps(g.run, 'NUT')).toBe(175);
  });

  it('도토리 리츠: 임대료 호황은 정산 세 번 배당 1.5배, 공실은 절반', () => {
    const g = rich(5_000_000);
    calm(g);
    buy(g, 'REIT', 40);
    settleOnce(g);
    expect(stockSummary(g).div).toBe(6400); // 주당 160
    st(g).mood = { id: 'REIT', kind: 'boom', mul: 1.5, left: 3 };
    expect(stockSummary(g).div).toBe(9600);
    expect(view(g, 'REIT').dps).toBe(240);
    settleOnce(g, 3);
    expect(st(g).mood).toBeUndefined();
    expect(stockSummary(g).div).toBe(6400);
    expect(news(g)).toContain('REIT:calm');
    st(g).mood = { id: 'REIT', kind: 'vacancy', mul: 0.5, left: 3 };
    expect(stockSummary(g).div).toBe(3200);
    expect(view(g, 'REIT').dps).toBe(80);
  });

  it('리츠의 소식은 가끔 저절로 온다', () => {
    const g = rich();
    calm(g);
    stockById.REIT.mood!.p = 0.5;
    const seen = new Set<string>();
    for (let i = 0; i < 60; i++) { stocksRoll(g); if (st(g).mood) seen.add(st(g).mood!.kind); }
    expect([...seen].sort()).toEqual(['boom', 'vacancy']);
  });
});

describe('숲 기관: 51% 를 모으면 대주주', () => {
  it('오소리 대부 51주를 정산 한 번 넘기면 이번 생 오소리 이자가 절반이다', () => {
    const g = rich(3_000_000);
    calm(g);
    g.run.debts.shark1.principal = 400_000;
    const full = interestDue(g, 'shark1');
    expect(full).toBe(3200);
    buy(g, 'BDR', 51);
    // 방금 산 주식으로는 아직 대주주가 아니다(정산 직전에 사서 이자만 깎고 되파는 수를 막는다)
    expect(seated(g.run, 'BDR')).toBe(false);
    expect(interestDue(g, 'shark1')).toBe(full);
    const c0 = g.run.cash;
    settleOnce(g);
    expect(c0 - g.run.cash).toBe(full + livingDue(g));
    expect(seated(g.run, 'BDR')).toBe(true);
    expect(interestDue(g, 'shark1')).toBe(1600);
    expect(news(g)).toContain('BDR:seat');
    expect(g.family.stockBadges?.takeover).toEqual(['BDR']);
    expect(view(g, 'BDR')).toMatchObject({ stakePct: 51, seated: true });
    // 한 주라도 팔면 그 자리에서 내려온다
    sell(g, 'BDR', 1);
    expect(seated(g.run, 'BDR')).toBe(false);
    expect(interestDue(g, 'shark1')).toBe(full);
    // 훈장은 남는다
    expect(g.family.stockBadges?.takeover).toEqual(['BDR']);
  });

  it('다른 돈줄의 이자는 그대로다', () => {
    const g = rich(3_000_000);
    calm(g);
    g.run.debts.capital.principal = 100_000;
    const cap = interestDue(g, 'capital');
    buy(g, 'BDR', 60);
    settleOnce(g);
    expect(seated(g.run, 'BDR')).toBe(true);
    expect(interestDue(g, 'capital')).toBe(cap);
  });

  it('FRX 숲거래소: 정산 사이에 낸 선물 수수료의 지분% × 0.8 이 정산 때 돌아온다', () => {
    const g = rich(10_000_000);
    calm(g);
    buy(g, 'FRX', 50);
    settleOnce(g);
    const p = g.run.refPrice.FLY;
    A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 100_000 });
    tickN(g, 1, { FLY: p * 1.01 });
    A(g, { type: 'close', market: 'FLY' });
    const fees = st(g).feeAcc!;
    expect(fees).toBeGreaterThan(0);
    const back = Math.floor(fees * 0.5 * 0.8);
    expect(stockSummary(g).div).toBe(50 * 125 + back);
    const d0 = st(g).dividendsTotal;
    settleOnce(g);
    expect(st(g).dividendsTotal - d0).toBe(50 * 125 + back);
    expect(st(g).feeAcc ?? 0).toBe(0);
  });

  it('거래소 주식이 없을 때 낸 수수료는 세지 않는다', () => {
    const g = rich(10_000_000);
    calm(g);
    const p = g.run.refPrice.FLY;
    A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 100_000 });
    tickN(g, 1, { FLY: p * 1.01 });
    A(g, { type: 'close', market: 'FLY' });
    expect(st(g).feeAcc ?? 0).toBe(0);
    buy(g, 'FRX', 100);
    settleOnce(g);
    expect(st(g).dividendsTotal).toBe(0);
  });

  it('도토리일보: 대주주가 되면 신문에 실을 한 줄을 적을 수 있다', () => {
    const g = rich(3_000_000);
    calm(g);
    expect(A(g, { type: 'stockAd', text: '다로미 만세' })).toMatchObject({ ok: false, code: 'seat' });
    buy(g, 'ACN', 51);
    settleOnce(g);
    expect(A(g, { type: 'stockAd', text: '  <b>다로미</b>\n만세  ' }).ok).toBe(true);
    expect(g.family.stockBadges?.paperAd).toBe('b다로미/b 만세');
    expect(A(g, { type: 'stockAd', text: '가'.repeat(60) }).ok).toBe(true);
    expect(g.family.stockBadges?.paperAd).toBe('가'.repeat(STOCK_RULES.adMax));
    expect(A(g, { type: 'stockAd', text: '   ' }).ok).toBe(true);
    expect(g.family.stockBadges?.paperAd).toBeUndefined();
  });
});

describe('작전주', () => {
  it('날다람쥐 바이오: 임상 통과는 2.2배, 유상증자는 35% 빠진다', () => {
    const g = rich();
    calm(g);
    stockById.FLYB.lab!.pass.p = 1;
    stocksRoll(g);
    expect(px(g, 'FLYB')).toBe(11_000);
    expect(news(g)).toContain('FLYB:pass');
    stockById.FLYB.lab!.pass.p = 0;
    stockById.FLYB.lab!.dilute.p = 1;
    stocksRoll(g);
    expect(px(g, 'FLYB')).toBe(7_150);
    expect(news(g)).toContain('FLYB:dilute');
  });

  it('상장폐지: 가진 주식은 휴지가 되고 증서가 남는다. 정산 다섯 번 뒤 2호로 다시 상장한다', () => {
    const g = rich(1_000_000);
    calm(g);
    buy(g, 'FLYB', 20);
    stockById.FLYB.lab!.delist.p = 1;
    stocksRoll(g);
    stockById.FLYB.lab!.delist.p = 0;
    expect(px(g, 'FLYB')).toBe(1);
    expect(own(g, 'FLYB')).toBeUndefined();
    expect(st(g).realizedPnl).toBe(-100_000);
    expect(g.family.stockBadges?.delistedCount).toBe(1);
    expect(news(g)).toContain('FLYB:delist');
    expect(view(g, 'FLYB')).toMatchObject({ out: true, name: '날다람쥐 바이오' });
    expect(buy(g, 'FLYB', 1)).toMatchObject({ ok: false, code: 'halted' });
    for (let i = 0; i < 4; i++) stocksRoll(g);
    expect(px(g, 'FLYB')).toBe(1);
    stocksRoll(g);
    expect(px(g, 'FLYB')).toBe(5_000);
    expect(view(g, 'FLYB')).toMatchObject({ out: false, name: '날다람쥐 바이오 2호' });
    expect(st(g).q.FLYB.hist).toEqual([5_000]);
    expect(news(g)).toContain('FLYB:relist');
    expect(buy(g, 'FLYB', 1).ok).toBe(true);
  });

  it('안 들고 있던 상장폐지에는 증서가 없다', () => {
    const g = rich();
    calm(g);
    stockById.FLYB.lab!.delist.p = 1;
    stocksRoll(g);
    expect(g.family.stockBadges?.delistedCount ?? 0).toBe(0);
  });

  const liq = (g: GameState, margin: number) => {
    const p = g.run.refPrice.FLY;
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 200, margin }).ok).toBe(true);
    tickN(g, 1, { FLY: p * 0.98 });
    expect(g.run.positions.FLY).toBeUndefined();
  };

  it('까마귀 물류: 내가 강제 청산당하면 값이 8~15% 뛴다', () => {
    const g = rich();
    calm(g);
    liq(g, 100_000);
    const up = px(g, 'CROW') / 15_000 - 1;
    expect(up).toBeGreaterThanOrEqual(0.08 - 1e-4);
    expect(up).toBeLessThanOrEqual(0.15 + 1e-4);
    expect(news(g)).toContain('CROW:pop');
  });

  it('일부러 작게 청산당해도 까마귀 물류로 버는 돈은 날린 증거금보다 작다', () => {
    const g = rich(5_000_000);
    calm(g);
    buy(g, 'CROW', 200); // 300만 어치
    const v0 = stockValue(g.run);
    liq(g, 10_000);
    const gain = stockValue(g.run) - v0;
    expect(gain).toBeGreaterThanOrEqual(0);
    expect(gain).toBeLessThanOrEqual(10_000 * stockById.CROW.liqPop!.hedgeCap);
  });
});

describe('종목별 수익률', () => {
  it('가진 종목마다 평가액이 산 값보다 얼마나 늘었나(%). 안 가진 종목은 없다', () => {
    const g = rich(1_000_000);
    calm(g);
    expect(view(g, 'PWR').retPct).toBeNull();
    buy(g, 'PWR', 10); // 10,000 에 10주
    expect(view(g, 'PWR').retPct).toBe(0);
    st(g).q.PWR.w = Math.log(1.05); // 10,500
    expect(view(g, 'PWR').retPct).toBeCloseTo(5, 9);
    buy(g, 'PWR', 10); // 10,500 에 10주 더: 산 값 205,000, 평가액 210,000
    expect(view(g, 'PWR').retPct).toBeCloseTo((210_000 / 205_000 - 1) * 100, 9);
    st(g).q.PWR.w = Math.log(0.9); // 9,000: 평가액 180,000
    expect(view(g, 'PWR').retPct).toBeCloseTo((180_000 / 205_000 - 1) * 100, 9);
    sell(g, 'PWR', 10); // 판 만큼 산 값도 나눠 빠진다: 수익률은 그대로
    expect(view(g, 'PWR').retPct).toBeCloseTo((180_000 / 205_000 - 1) * 100, 9);
    sell(g, 'PWR', 10);
    expect(view(g, 'PWR').retPct).toBeNull();
  });
});

describe('정산에 돈이 모자라면 주식을 급매한다', () => {
  it('작전주, 배당주, 숲 기관의 차례로 모자란 만큼만 판다. 3% 를 뗀다', () => {
    const g = rich(2_000_000);
    calm(g);
    g.run.debts.shark1.principal = 400_000;
    buy(g, 'PWR', 20);
    buy(g, 'CROW', 10);
    buy(g, 'BDR', 10);
    settleOnce(g);
    g.run.cash = 0;
    // 낼 돈: 이자 3,200 + 생활비 1,000. 들어올 배당: 900 + 300 + 1,000
    expect(settlementShort(g)).toBe(false);
    settleOnce(g);
    expect(own(g, 'CROW').qty).toBe(9); // 15,000 짜리 한 주로 모자란 2,000 을 메웠다
    expect(own(g, 'PWR').qty).toBe(20);
    expect(own(g, 'BDR').qty).toBe(10);
    expect(g.run.cash).toBe(2_200 + Math.floor(15_000 * 0.97) - 4_200);
    expect(g.run.debts.shark1.principal).toBe(400_000);
    expect(g.run.debts.capital.principal).toBe(0);
    expect(g.run.lastSettlement?.forcedSold).toBe(15_000);
    expect(news(g)).toContain('CROW:forced');
    expect(st(g).realizedPnl).toBe(-450);
  });

  it('주식을 다 팔아도 모자라면 그때 소개가 온다', () => {
    const g = rich(40_000);
    calm(g);
    g.run.debts.shark1.principal = 2_000_000;
    buy(g, 'ACN', 1);
    settleOnce(g);
    g.run.cash = 0;
    settleOnce(g);
    expect(own(g, 'ACN')).toBeUndefined();
    expect(g.run.lastSettlement?.refer?.[0]?.to).toBe('capital');
  });
});

describe('전광판과 저장', () => {
  it('주식으로 번 돈(실현, 배당, 환급, 평가 이익)은 stockGain 에 모인다', () => {
    const g = rich(1_000_000);
    calm(g);
    buy(g, 'PWR', 20);
    expect(stockGain(g.run)).toBe(0);
    settleOnce(g, 2);
    expect(stockGain(g.run)).toBe(900);
    st(g).q.PWR.px = 11_000;
    expect(stockGain(g.run)).toBe(900 + 20_000);
    sell(g, 'PWR', 20);
    expect(stockGain(g.run)).toBe(900 + 20_000);
    buy(g, 'PWR', 10);
    st(g).q.PWR.px = 5_000;
    expect(stockGain(g.run)).toBe(900 + 20_000 - 60_000);
  });

  it('주식을 한 번도 안 만진 생은 stockGain 이 0, 평가액도 0', () => {
    const g = createLiteGame({ seed: 3 });
    liteAfterLoan(g);
    expect(g.run.stocks).toBeUndefined();
    expect(stockGain(g.run)).toBe(0);
    expect(stockValue(g.run)).toBe(0);
    expect(seated(g.run, 'BDR')).toBe(false);
    settleOnce(g);
    expect(g.run.stocks).toBeDefined(); // 장은 첫 정산부터 돈다
    expect(stockViews(g).length).toBe(8);
  });

  it('저장했다 읽어도 주식이 그대로다', () => {
    const g = rich(3_000_000);
    buy(g, 'BDR', 51);
    buy(g, 'NUT', 3);
    settleOnce(g, 3);
    const back = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(back.run.stocks).toEqual(g.run.stocks);
    expect(back.family.stockBadges).toEqual(g.family.stockBadges);
    settleOnce(g);
    settleOnce(back);
    expect(back.run.stocks).toEqual(g.run.stocks);
  });

  it('주식은 그 생의 재산이다: 다음 생에는 없다. 훈장만 남는다', () => {
    const g = rich(3_000_000);
    calm(g);
    buy(g, 'ACN', 51);
    settleOnce(g);
    expect(g.family.stockBadges?.takeover).toEqual(['ACN']);
    const next = createLiteGame({ seed: 3 });
    next.family = g.family;
    next.family.generation += 1;
    liteAfterLoan(next);
    expect(next.run.stocks).toBeUndefined();
    expect(seated(next.run, 'ACN')).toBe(false);
    expect(next.family.stockBadges?.takeover).toEqual(['ACN']);
  });
});
