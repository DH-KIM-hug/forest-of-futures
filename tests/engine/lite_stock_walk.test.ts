// 주식 값은 정산 사이에 1초마다 오르내리다가, 정산 때 그 정산의 등락률에 정확히 닿는다(U-84).
// 사용자 지시(2026-12-08): 「1초당 안바뀌고?」 다음에 「그러면 올랐다 내렸다 랜덤으로 하면서 1분이 지나면 최종적으로는 그 등락률로 가도록」
// 정산 때 다음 1분이 닿을 등락률을 실제 주식의 하루 등락율 눈금에서 뽑아 두고(지금과 같은 뽑기, 같은 차례),
// 1초마다 그 등락률에 잡음이 섞인 낌새가 흘러나와 지금 값은 「그 낌새로 본 끝 값의 기대」가 된다(따라 사도 평균으로는 남지 않는다).
// 끝 값은 화면에도 소식에도 나오지 않는다.
import { afterEach, describe, expect, it } from 'vitest';
import { stepMut } from '../../src/engine/game';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { STOCKS, stockById, stockOnLiq, stockState, stockViews, stocksRoll, stocksTick } from '../../src/engine/stocks';
import { STOCK_RETURNS, stockLnGross, stockPx, stockValue } from '../../src/engine/stockFx';
import type { GameState } from '../../src/engine/types';
import { A, settleOnce, tickN, tickOf } from './helpers';

const DEFS0 = JSON.stringify(STOCKS);
afterEach(() => (JSON.parse(DEFS0) as typeof STOCKS).forEach((d, i) => Object.assign(STOCKS[i], d)));

/** 빚을 다 갚은 부자 살림(주식 탭이 열릴 만한) */
function rich(seed = 3, cash = 3_000_000): GameState {
  const g = createLiteGame({ seed });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = cash;
  stockState(g);
  return g;
}
/** 작전주의 사건과 리츠의 소식은 끈다(값의 걸음만 본다) */
function noEvents(): void {
  for (const d of STOCKS) {
    if (d.mood) d.mood.p = 0;
    if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; }
  }
}
const q = (g: GameState, id: string) => g.run.stocks!.q[id];
const live = (g: GameState, id: string) => stockPx(g.run, id);
const lives = (g: GameState) => STOCKS.map((d) => live(g, d.id));
/** 이번 1분이 끝날 때 닿을 값(엔진 안의 값이다. 화면에는 나오지 않는다): 지난 정산 값 × (1 + 등락률 × 성격 배율) × 그 사이 뛴 만큼 */
const goal = (g: GameState, id: string) => Math.max(1, Math.round(q(g, id).px * Math.exp(stockLnGross(stockById[id], q(g, id).r ?? 0) + (q(g, id).j ?? 0))));
const goals = (g: GameState) => STOCKS.map((d) => goal(g, d.id));
const closes = (g: GameState) => STOCKS.map((d) => q(g, d.id).px);
const tick1 = (g: GameState, frozen = false) => stepMut(g, { type: 'tick', tick: tickOf(g), frozen });
const news = (g: GameState) => g.run.stocks!.news.map((n) => `${n.id}:${n.kind}`);

describe('1초마다 오르내린다', () => {
  it('정산 사이에는 1초마다 값이 바뀐다. 오르기도 내리기도 한다', () => {
    const g = rich();
    noEvents();
    const path = STOCKS.map(() => [] as number[]);
    for (let i = 0; i < 59; i++) {
      tick1(g);
      STOCKS.forEach((d, k) => path[k].push(live(g, d.id)));
    }
    expect(g.run.settleNo).toBe(0); // 아직 정산 전이다
    for (const p of path) {
      const ups = p.slice(1).filter((x, i) => x > p[i]).length;
      const downs = p.slice(1).filter((x, i) => x < p[i]).length;
      expect(ups + downs).toBeGreaterThanOrEqual(40);
      expect(Math.min(ups, downs)).toBeGreaterThanOrEqual(5);
    }
    // 지난 정산 값은 정산 때만 바뀐다
    expect(closes(g)).toEqual(STOCKS.map((d) => d.base));
  });

  it('값이 안 움직이는 장(scale 0)에서는 1초마다도 그대로다', () => {
    const g = rich();
    for (const d of STOCKS) d.scale = 0;
    noEvents();
    settleOnce(g, 2);
    tickN(g, 30);
    expect(lives(g)).toEqual(STOCKS.map((d) => d.base));
  });

  it('같은 씨앗은 1초마다의 값도 같다', () => {
    const a = rich(7);
    const b = rich(7);
    const ra: number[] = [];
    const rb: number[] = [];
    for (let i = 0; i < 150; i++) {
      tick1(a);
      tick1(b);
      ra.push(...lives(a));
      rb.push(...lives(b));
    }
    expect(ra).toEqual(rb);
  });
});

describe('1분이 끝나면 그 등락률에 닿는다', () => {
  it('정산 순간 값은 그 1분의 목표에 정확히 닿고, 그 값이 정산 값이 된다', () => {
    const g = rich();
    noEvents();
    tick1(g); // 첫 1분의 목표가 생긴다
    const want = goals(g);
    expect(want.filter((p, i) => p !== STOCKS[i].base).length).toBeGreaterThanOrEqual(5);
    tickN(g, g.run.settleIn - 1);
    expect(g.run.settleIn).toBe(1);
    tick1(g); // 마지막 1초: 이 걸음이 목표에 닿고 그대로 정산한다
    expect(g.run.settleNo).toBe(1);
    expect(closes(g)).toEqual(want);
    expect(lives(g)).toEqual(want);
    expect(STOCKS.map((d) => q(g, d.id).hist.at(-1))).toEqual(want);
  });

  it('1분의 등락률은 그 종목 성격의 실제 하루 등락율 눈금 안에서 날마다 새로 뽑는다', () => {
    const g = rich();
    noEvents();
    const moves = STOCKS.map(() => [] as number[]);
    for (let k = 0; k < 25; k++) {
      const before = closes(g);
      settleOnce(g);
      STOCKS.forEach((d, i) => moves[i].push(q(g, d.id).px / before[i] - 1));
    }
    STOCKS.forEach((d, i) => {
      const t = STOCK_RETURNS.refs[d.ref];
      const lo = t[0] * STOCK_RETURNS.unit * d.scale;
      const hi = t[t.length - 1] * STOCK_RETURNS.unit * d.scale;
      for (const m of moves[i]) {
        expect(m, d.id).toBeGreaterThanOrEqual(lo - 0.001);
        expect(m, d.id).toBeLessThanOrEqual(hi + 0.001);
      }
      expect(new Set(moves[i].map((m) => m.toFixed(4))).size, d.id).toBeGreaterThan(15);
    });
  });

  it('걸음이 한 번도 없어도(정산만 지나가는 길) 정산 때는 목표에 닿는다', () => {
    const g = rich();
    noEvents();
    tick1(g);
    const want = goals(g);
    stocksRoll(g);
    expect(closes(g)).toEqual(want);
  });

  it('정산 시계가 멈춘 동안(가려진 틱)에는 걷지 않는다', () => {
    const g = rich();
    noEvents();
    tickN(g, 10);
    const before = lives(g);
    const left = g.run.settleIn;
    for (let i = 0; i < 20; i++) tick1(g, true);
    expect(g.run.settleIn).toBe(left);
    expect(lives(g)).toEqual(before);
  });

  it('정산이 늦어져 남은 초가 늘어도(까마귀의 유예) 끝은 같은 목표다', () => {
    const g = rich();
    noEvents();
    tickN(g, 20);
    const want = goals(g);
    g.run.settleIn += 60;
    settleOnce(g);
    expect(closes(g)).toEqual(want);
  });
});

describe('사고팔기, 평가액, 화면은 그 초의 값이다', () => {
  it('사고팔 때는 그 초의 값을 낸다. 평가액도 그 초의 값이다', () => {
    const g = rich();
    noEvents();
    tickN(g, 30);
    const p = live(g, 'NUT');
    expect(p).not.toBe(q(g, 'NUT').px);
    const cash = g.run.cash;
    expect(A(g, { type: 'stock', op: 'buy', id: 'NUT', qty: 3 })).toMatchObject({ ok: true, paid: 3 * p });
    expect(g.run.cash).toBe(cash - 3 * p);
    expect(stockValue(g.run)).toBe(3 * p);
    expect(stockViews(g).find((v) => v.id === 'NUT')).toMatchObject({ px: p, value: 3 * p });
    tick1(g);
    const p2 = live(g, 'NUT');
    expect(A(g, { type: 'stock', op: 'sell', id: 'NUT', qty: 3 })).toMatchObject({ ok: true, paid: 3 * p2 });
  });

  it('화면의 등락은 지난 정산 값에서 지금 값까지이고, 지난 값 그림의 끝은 지금 값이다', () => {
    const g = rich();
    noEvents();
    tickN(g, 20);
    const v = stockViews(g).find((x) => x.id === 'FRX')!;
    expect(v.px).toBe(live(g, 'FRX'));
    expect(v.chgPct).toBeCloseTo((live(g, 'FRX') / q(g, 'FRX').px - 1) * 100, 10);
    expect(v.hist).toEqual([...q(g, 'FRX').hist, live(g, 'FRX')]);
  });

  it('1분의 목표는 화면에 나오지 않는다', () => {
    const g = rich();
    noEvents();
    tickN(g, 5);
    const all = stockViews(g);
    for (const v of all) for (const k of ['r', 'j', 'w', 'clue']) expect(v).not.toHaveProperty(k);
    const views = JSON.stringify(all);
    for (const d of STOCKS) {
      const r = q(g, d.id).r;
      expect(r).toBeDefined();
      if (r !== 0) expect(views).not.toContain(String(r)); // 표에는 「0% 인 날」도 있다
      if (goal(g, d.id) !== q(g, d.id).px) expect(views).not.toContain(`"px":${goal(g, d.id)},`);
    }
  });
});

describe('사건은 정산 순간에 뛴다(1분 동안 미리 새지 않는다)', () => {
  it('날다람쥐 바이오의 임상 통과는 1분의 목표에 들지 않고, 정산 때 그 값에서 2.2배로 뛴다', () => {
    const g = rich();
    noEvents();
    tickN(g, 10);
    const want = goal(g, 'FLYB');
    stockById.FLYB.lab!.pass.p = 1;
    tickN(g, 10);
    expect(goal(g, 'FLYB')).toBe(want);
    expect(news(g)).not.toContain('FLYB:pass');
    settleOnce(g);
    // 지난 정산 값은 그 1분의 끝 값이고, 2.2배는 새 1분의 등락에 얹힌다: 지금 값과 화면의 등락에 바로 보인다
    expect(q(g, 'FLYB').px).toBe(want);
    expect(live(g, 'FLYB')).toBe(Math.round(want * stockById.FLYB.lab!.pass.mul));
    expect(stockViews(g).find((v) => v.id === 'FLYB')!.chgPct).toBeCloseTo((Math.round(want * 2.2) / want - 1) * 100, 6);
    expect(news(g)).toContain('FLYB:pass');
    // 다음 정산 값에도 그대로 남는다
    const next = goal(g, 'FLYB');
    expect(next / want).toBeGreaterThan(2.2 * 0.4);
    settleOnce(g);
    expect(q(g, 'FLYB').px).toBe(next);
  });

  it('까마귀 물류는 내가 청산당한 그 초에 뛰고, 1분의 끝 값도 같은 비율로 뛴다', () => {
    const g = rich();
    noEvents();
    tickN(g, 10);
    const p0 = live(g, 'CROW');
    const want0 = goal(g, 'CROW');
    stockOnLiq(g, 100_000);
    const p1 = live(g, 'CROW');
    expect(p1 / p0 - 1).toBeGreaterThanOrEqual(0.08 - 1e-3);
    expect(p1 / p0 - 1).toBeLessThanOrEqual(0.15 + 1e-3);
    expect(news(g)).toContain('CROW:pop');
    settleOnce(g);
    expect(q(g, 'CROW').px / want0).toBeCloseTo(p1 / p0, 3);
  });

  it('까마귀 급등으로 버는 돈은 그 초의 값으로 셈해도 그 청산으로 잃은 증거금 × 0.6 을 넘지 않는다', () => {
    const g = rich(3, 5_000_000);
    noEvents();
    tickN(g, 7);
    expect(A(g, { type: 'stock', op: 'buy', id: 'CROW', qty: 200 }).ok).toBe(true);
    tickN(g, 10);
    for (const lost of [10_000, 1_000, 100]) {
      const v0 = stockValue(g.run);
      stockOnLiq(g, lost);
      const gain = stockValue(g.run) - v0;
      expect(gain).toBeGreaterThanOrEqual(0);
      expect(gain).toBeLessThanOrEqual(lost * stockById.CROW.liqPop!.hedgeCap);
      tick1(g);
    }
  });
});

describe('난수와 옛 저장', () => {
  it('1초마다의 걸음은 판의 난수도, 주식 정산의 뽑기 줄기도 건드리지 않는다', () => {
    const g = rich();
    const rng = g.run.rng;
    const srng = g.run.stocks!.rng;
    const prices = JSON.stringify(g.run.prices);
    for (let i = 0; i < 40; i++) stocksTick(g);
    expect(g.run.rng).toBe(rng);
    expect(g.run.stocks!.rng).toBe(srng);
    expect(JSON.stringify(g.run.prices)).toBe(prices);
  });

  it('옛 저장(걸음 칸이 없다)도 돈다: 지난 정산 값에서 시작해 걷는다', () => {
    const g = rich();
    noEvents();
    tickN(g, 5);
    const s = g.run.stocks!;
    for (const d of STOCKS) { const x = s.q[d.id]; delete x.w; delete x.r; delete x.j; delete x.clue; }
    delete s.walk;
    expect(lives(g)).toEqual(closes(g));
    settleOnce(g, 2);
    for (const d of STOCKS) {
      expect(Number.isFinite(live(g, d.id))).toBe(true);
      expect(live(g, d.id)).toBeGreaterThanOrEqual(1);
    }
  });
});
