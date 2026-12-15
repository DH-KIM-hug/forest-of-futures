import { expect, it } from 'vitest';
import { A, bare, flatBars, kitOn, openFutures, tickN } from './helpers';
import { closeBack, liqPrice, processBar, stopPrice } from '../../src/engine/futures';
import { recordQuote, type TradeTrace } from '../../src/engine/tradeReplay';
import { talismanId } from '../../src/engine/talisman';

function opened(skill: Record<string, number> = {}) {
  const g = bare();
  openFutures(g);
  g.run.skill = skill;
  expect(A(g, { type: 'open', market: 'BTH', dir: 1, lev: 50, margin: 10000, sl: -50, tp: 100 }).ok).toBe(true);
  return g;
}

it('진입부터 익절까지 받은 시세와 체결가를 구분하고 실제 손익을 보관한다', () => {
  const g = opened();
  const p = g.run.positions.BTH;
  const trigger = p.entry * 1.025, exit = stopPrice(p, 100);
  tickN(g, 1, { BTH: trigger });
  const done = g.run.recentFinishes!.BTH;
  expect(done).toMatchObject({ market: 'BTH', openTick: 0, dir: 1, lev: 50, sec: 1, kind: 'tp', exit, pnl: g.run.cash - 100000 });
  expect(done.trace?.quotes.map(([sec, price]) => [sec, price])).toEqual([[0, p.entry], [1, trigger], [1, exit]]);
  expect(done.trace?.lines).toEqual([{ sec: 0, entry: p.entry, liq: liqPrice(p), tp: exit, sl: stopPrice(p, -50) }]);
});

it('시세와 함께 순수익률과 그때의 정산금 부족 여부를 남긴다', () => {
  const g = opened();
  const p = g.run.positions.BTH;
  const first = p.trace!.quotes[0];
  expect(first[2]).toBe((closeBack(p, p.entry) - p.margin0 - p.feesPaid) / p.margin0 * 100);
  expect(first[3]).toBe(false);
  g.run.cash = 0;
  tickN(g, 1);
  expect(p.trace!.quotes.at(-1)?.[3]).toBe(true);
  tickN(g, 1, { BTH: stopPrice(p, 110) });
  expect(g.run.recentFinishes!.BTH.settlementShort).toBe(false);
});

it('따라가는 손절선과 실제 양수 손익을 보관한다', () => {
  const g = kitOn(opened({ C1: 1 })); // 따라오는 손절은 완납 선물(U-90)
  const p = g.run.positions.BTH;
  tickN(g, 1, { BTH: p.entry * 1.018 });
  const sl = stopPrice(p, p.slRoe!);
  tickN(g, 1, { BTH: p.entry * 1.011 });
  const done = g.run.recentFinishes!.BTH;
  expect(done).toMatchObject({ kind: 'sl', exit: sl, pnl: g.run.cash - 100000 });
  expect(done.pnl).toBeGreaterThan(0);
  expect(done.trace?.lines.at(-1)).toMatchObject({ sec: 1, sl });
});

it('명줄부로 한 번 버틴 뒤에는 같은 판을 계속 기록하고 다음 강제청산에서만 닫는다', () => {
  const g = opened();
  for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId('life', t)] = 5;
  const p = g.run.positions.BTH;
  A(g, { type: 'stops', market: 'BTH', sl: null, tp: null });
  tickN(g, 1, { BTH: liqPrice(p) });
  expect(g.run.recentFinishes?.BTH).toBeUndefined();
  expect(p.held).toBe(true);
  expect(p.trace?.lines.at(-1)?.liq).toBe(liqPrice(p));
  tickN(g, 1, { BTH: liqPrice(p) * 0.99 });
  expect(g.run.recentFinishes?.BTH).toMatchObject({ kind: 'liq', sec: 2, pnl: g.run.cash - 100000 });
});

it('옛 저장과 봉으로 건너뛴 판에서도 종료 장면은 남긴다', () => {
  const g = opened();
  delete g.run.positions.BTH.trace;
  tickN(g, 1, { BTH: 0.1 });
  expect(g.run.recentFinishes!.BTH.trace).toBeUndefined();
  expect(g.run.recentFinishes!.BTH.kind).toBe('liq');
  const h = opened();
  processBar(h, flatBars(h, 1).find(b => b.market === 'BTH')!);
  expect(h.run.positions.BTH.trace?.incomplete).toBe(true);
});

it('긴 판을 줄여도 처음과 끝, 구간의 고저 순서를 보존한다', () => {
  const trace: TradeTrace = { quotes: [], lines: [], bucketSec: 1 };
  for (let sec = 0; sec < 86400; sec++) recordQuote(trace, sec, sec === 150 ? 110 : sec === 155 ? 90 : 100);
  expect(trace.quotes.length).toBeLessThanOrEqual(320);
  expect(trace.quotes[0]).toEqual([0, 100]);
  expect(trace.quotes.at(-1)).toEqual([86399, 100]);
  expect(trace.quotes.filter(q => q[1] !== 100)).toEqual([[150, 110], [155, 90]]);
  expect(trace.quotes.map(q => q[0])).toEqual(trace.quotes.map(q => q[0]).sort((a, b) => a - b));
});
