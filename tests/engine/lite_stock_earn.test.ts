// 실적 발표(U-87). 2026-12-10 사용자: 「배당금은 근데 뭔가 실적애 따라 정해져야하지않나」 → 「하루마다 갱신」 → 「실제 하루」.
// 실적은 한국 시각 아침 8시(전광판의 하루가 바뀌는 때)마다 한 번 발표된다. 날짜만으로 정해져 누구에게나 같다.
// 주당 배당금은 실적이 오르면 오르고, 크게 빠질 때만 깎인다. 발표 순간 값도 실적을 따라 뛰거나 빠진다.
// 날짜는 화면이 넣어 준다(엔진은 시계를 모른다): 행동 { type: 'stockDay', date }.
import { describe, expect, it } from 'vitest';
import { A } from './helpers';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { STOCK_EARN, stockDivOf, stockDps, stockEarnOn, stockPx } from '../../src/engine/stockFx';
import { STOCKS, stockById, stockEarnLine, stockNewsLines, stockState, stockViews, stocksDay, stocksRoll } from '../../src/engine/stocks';
import type { GameState } from '../../src/engine/types';

/** 기준일에서 k 날 뒤의 날짜(전광판 날짜와 같은 꼴) */
const day = (k: number): string => new Date(Date.parse(STOCK_EARN.epoch + 'T00:00:00Z') + k * 86_400_000).toISOString().slice(0, 10);
const EARNERS = STOCKS.filter((d) => d.earn);

function rich(cash = 3_000_000): GameState {
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = cash;
  stockState(g);
  return g;
}
const st = (g: GameState) => g.run.stocks!;
/** 그 종목의 주당 배당금이 기준과 다른 첫날 */
function firstDayWith(id: string, ok: (x: ReturnType<typeof stockEarnOn>) => boolean): number {
  for (let k = 1; k < 400; k++) if (ok(stockEarnOn(id, day(k)))) return k;
  throw new Error(`${id}: 400일 안에 없다`);
}

describe('실적 (data/stocks.json rules.earn, 종목의 earn)', () => {
  it('실적은 작전주 바이오 말고 모든 종목에 있다. 발표의 규칙', () => {
    expect(STOCK_EARN).toMatchObject({ epoch: '2026-12-10', keep: 0.9, react: 0.5, cut: 0.2 });
    expect(STOCKS.map((d) => d.earn ?? null)).toEqual([0.04, 0.06, 0.03, 0.08, 0.12, 0.06, null, 0.15]);
  });

  it('기준일(과 그 전)은 실적 1, 주당 배당금은 정해 둔 그대로. 발표는 아직 없다', () => {
    for (const d of STOCKS) {
      expect(stockEarnOn(d.id, STOCK_EARN.epoch)).toEqual({ e: 1, dps: d.dps, prevDps: d.dps, chg: 0, live: false });
      expect(stockEarnOn(d.id, day(-30))).toEqual(stockEarnOn(d.id, STOCK_EARN.epoch));
    }
    expect(stockEarnOn('PWR', 'not-a-date')).toEqual(stockEarnOn('PWR', STOCK_EARN.epoch));
  });

  it('날짜만으로 정해진다: 같은 날은 몇 번을 물어도 같고, 종목마다 다르다', () => {
    const a = stockEarnOn('CROW', day(9));
    expect(stockEarnOn('CROW', day(9))).toEqual(a);
    expect(a.live).toBe(true);
    expect(stockEarnOn('FRX', day(9)).e).not.toBe(a.e);
    // 바이오는 실적이 없다: 늘 1, 배당 0
    expect(stockEarnOn('FLYB', day(9))).toEqual({ e: 1, dps: 0, prevDps: 0, chg: 0, live: false });
  });

  it('주당 배당금: 실적이 오르면 오르고, 조금 빠지면 그대로, 20% 넘게 빠지면 깎인다(3년)', () => {
    const tally: Record<string, { up: number; hold: number; cut: number }> = {};
    for (const d of EARNERS) {
      const t = (tally[d.id] = { up: 0, hold: 0, cut: 0 });
      for (let k = 1; k <= 1095; k++) {
        const a = stockEarnOn(d.id, day(k - 1));
        const b = stockEarnOn(d.id, day(k));
        expect(b.prevDps).toBe(a.dps);
        expect(b.chg).toBeCloseTo(b.e / a.e - 1, 12);
        expect(b.live).toBe(true);
        const target = Math.round(d.dps * b.e);
        if (target > a.dps) { expect(b.dps).toBe(target); t.up++; }
        else if (target < a.dps * (1 - STOCK_EARN.cut)) { expect(b.dps).toBe(target); t.cut++; }
        else { expect(b.dps).toBe(a.dps); t.hold++; }
        // 실적은 제자리로 돌아오려 한다: 3년이 지나도 터무니없이 커지거나 사라지지 않는다
        expect(b.e).toBeGreaterThan(0.2);
        expect(b.e).toBeLessThan(5);
      }
      expect(t.up, d.id).toBeGreaterThan(50);
      expect(t.hold, d.id).toBeGreaterThan(50);
    }
    // 크게 흔들리는 작전주와 거래소는 3년 안에 배당을 깎는 날이 있다
    expect(tally.CROW.cut).toBeGreaterThan(0);
    expect(tally.FRX.cut).toBeGreaterThan(0);
  });

  it('하루 발표의 폭은 종목의 earn 이다(실적의 로그 = 어제의 0.9 배 + earn × 정규 난수)', () => {
    expect(EARNERS).toHaveLength(7);
    for (const d of EARNERS) {
      const xs: number[] = [];
      for (let k = 1; k <= 2000; k++) xs.push(Math.log(stockEarnOn(d.id, day(k)).e) - STOCK_EARN.keep * Math.log(stockEarnOn(d.id, day(k - 1)).e));
      const m = xs.reduce((a, b) => a + b, 0) / xs.length;
      const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
      expect(Math.abs(m), d.id).toBeLessThan(d.earn! * 0.1);
      expect(sd / d.earn!, d.id).toBeGreaterThan(0.9);
      expect(sd / d.earn!, d.id).toBeLessThan(1.1);
    }
  });
});

describe('배당은 그날 발표된 주당 배당금으로 받는다', () => {
  it('맞춘 날짜(earnDay)의 주당 배당금 × 주식 수. 날짜를 아직 못 받았으면 기준일 값', () => {
    const g = rich();
    expect(stockDps(g.run, 'PWR')).toBe(45);
    const k = firstDayWith('PWR', (x) => x.dps !== 45);
    st(g).earnDay = day(k);
    const want = stockEarnOn('PWR', day(k)).dps;
    expect(stockDps(g.run, 'PWR')).toBe(want);
    expect(A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 20 }).ok).toBe(true);
    stocksRoll(g); // 방금 산 주식이 자리를 잡는다
    expect(stockDivOf(g.run, 'PWR')).toBe(20 * want);
    expect(stockViews(g).find((v) => v.id === 'PWR')!.dps).toBe(want);
  });

  it('잣나무 소비재: 오래 든 만큼 커지는 몫은 그날의 주당 배당금에 같은 비율로 붙는다', () => {
    const g = rich();
    const k = firstDayWith('NUT', (x) => x.dps !== 175);
    st(g).earnDay = day(k);
    const co = stockEarnOn('NUT', day(k)).dps;
    st(g).own.NUT = { qty: 1, cost: 50_000, held: 20 }; // 열 번마다 +25 → 기준 225
    expect(stockDps(g.run, 'NUT')).toBe(Math.round((co * 225) / 175));
    st(g).own.NUT.held = 500; // 끝(425)
    expect(stockDps(g.run, 'NUT')).toBe(Math.round((co * 425) / 175));
  });
});

describe('발표 (stocksDay, 행동 stockDay)', () => {
  it('장이 아직 없으면 아무 일도 없다', () => {
    const g = createLiteGame({ seed: 3 });
    expect(A(g, { type: 'stockDay', date: day(1) }).ok).toBe(false);
    expect(g.run.stocks).toBeUndefined();
  });

  it('처음 받은 날짜는 맞추기만 한다: 값도 소식도 그대로', () => {
    const g = rich();
    const before = STOCKS.map((d) => stockPx(g.run, d.id));
    const r = A(g, { type: 'stockDay', date: day(3) });
    expect(r).toMatchObject({ ok: true, code: 'first' });
    expect(st(g).earnDay).toBe(day(3));
    expect(STOCKS.map((d) => stockPx(g.run, d.id))).toEqual(before);
    expect(st(g).news).toEqual([]);
    // 같은 날, 지난 날은 다시 오지 않는다
    expect(A(g, { type: 'stockDay', date: day(3) }).ok).toBe(false);
    expect(A(g, { type: 'stockDay', date: day(2) }).ok).toBe(false);
    expect(st(g).earnDay).toBe(day(3));
  });

  it('다음 날: 값이 실적을 따라 뛴다(실적 변화의 로그 × 0.5). 바이오는 그대로. 소식 한 줄', () => {
    const g = rich();
    stocksDay(g, day(1));
    const before = Object.fromEntries(STOCKS.map((d) => [d.id, stockPx(g.run, d.id)]));
    const close = Object.fromEntries(STOCKS.map((d) => [d.id, st(g).q[d.id].px]));
    expect(stocksDay(g, day(2))).toMatchObject({ ok: true, code: 'earn' });
    for (const d of EARNERS) {
      const lift = Math.exp(STOCK_EARN.react * Math.log(stockEarnOn(d.id, day(2)).e / stockEarnOn(d.id, day(1)).e));
      expect(Math.abs(stockPx(g.run, d.id) - close[d.id] * Math.exp(st(g).q[d.id].w ?? 0)), d.id).toBeLessThanOrEqual(0.5);
      expect(stockPx(g.run, d.id) / before[d.id], d.id).toBeCloseTo(lift, 3);
    }
    expect(stockPx(g.run, 'FLYB')).toBe(before.FLYB);
    expect(st(g).news.map((n) => `${n.id}:${n.kind}`)).toEqual([':earn']);
    expect(stockNewsLines(g)[0].text).toBe('오늘 아침 실적 발표');
  });

  it('뛴 만큼은 그 1분의 끝 값(정산의 값)에도 남는다', () => {
    const g = rich();
    stocksDay(g, day(1));
    const q = st(g).q.CROW;
    q.r = 0; // 이번 1분의 등락률 0: 끝 값은 뛴 만큼만 움직인다
    delete q.w;
    delete q.j;
    delete q.clue;
    const px0 = q.px;
    stocksDay(g, day(2));
    const lift = Math.exp(STOCK_EARN.react * Math.log(stockEarnOn('CROW', day(2)).e / stockEarnOn('CROW', day(1)).e));
    stocksRoll(g);
    expect(st(g).q.CROW.px).toBe(Math.max(1, Math.round(px0 * lift)));
  });

  it('며칠을 건너뛰고 켜면 그 사이 실적 변화가 한 번에 값에 붙는다', () => {
    const g = rich();
    stocksDay(g, day(1));
    const before = stockPx(g.run, 'FRX');
    expect(stocksDay(g, day(5)).code).toBe('earn');
    const lift = Math.exp(STOCK_EARN.react * Math.log(stockEarnOn('FRX', day(5)).e / stockEarnOn('FRX', day(1)).e));
    expect(stockPx(g.run, 'FRX') / before).toBeCloseTo(lift, 3);
    expect(st(g).earnDay).toBe(day(5));
  });

  it('거래가 멈춘 종목(상장폐지)은 뛰지 않는다', () => {
    const g = rich();
    stocksDay(g, day(1));
    st(g).q.CROW.out = 3;
    const before = stockPx(g.run, 'CROW');
    stocksDay(g, day(2));
    expect(stockPx(g.run, 'CROW')).toBe(before);
  });

  it('기준일까지는 발표가 없다: 날짜만 맞춘다', () => {
    const g = rich();
    stocksDay(g, day(-1));
    const before = STOCKS.map((d) => stockPx(g.run, d.id));
    expect(stocksDay(g, day(0)).code).toBe('first');
    expect(STOCKS.map((d) => stockPx(g.run, d.id))).toEqual(before);
    expect(st(g).news).toEqual([]);
  });
});

describe('화면이 읽는 것', () => {
  it('종목마다 그날 발표된 실적(어제보다 %). 기준일과 바이오는 없다', () => {
    const g = rich();
    expect(stockViews(g).every((v) => v.earnPct === null)).toBe(true);
    stocksDay(g, day(4));
    for (const v of stockViews(g)) {
      if (!stockById[v.id].earn) expect(v.earnPct).toBeNull();
      else expect(v.earnPct!, v.id).toBeCloseTo(stockEarnOn(v.id, day(4)).chg * 100, 9);
    }
  });

  it('알림 한 줄: 가진 종목 중 실적이 가장 크게 움직인 곳. 없으면 발표만 알린다', () => {
    const g = rich();
    stocksDay(g, day(1));
    stocksDay(g, day(2));
    expect(stockEarnLine(g)).toBe('[숲속 증권] 오늘 아침 실적 발표가 났어요.');
    const pick = ['PWR', 'CROW'].sort((a, b) => Math.abs(stockEarnOn(b, day(2)).chg) - Math.abs(stockEarnOn(a, day(2)).chg))[0];
    A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 1 });
    A(g, { type: 'stock', op: 'buy', id: 'CROW', qty: 1 });
    A(g, { type: 'stock', op: 'buy', id: 'FLYB', qty: 1 });
    const x = stockEarnOn(pick, day(2));
    const pct = (n: number) => (Math.round(n * 1000) / 10 < 0 ? '−' : '+') + Math.abs(Math.round(n * 1000) / 10).toFixed(1) + '%';
    const tail = x.dps === x.prevDps ? `주당 배당 ${x.dps.toLocaleString('ko-KR')} 그대로` : `주당 배당 ${x.prevDps.toLocaleString('ko-KR')} → ${x.dps.toLocaleString('ko-KR')}`;
    expect(stockEarnLine(g)).toBe(`[숲속 증권] 오늘 아침 실적 발표. ${stockById[pick].name} 실적 ${pct(x.chg)}, ${tail}`);
  });
});
