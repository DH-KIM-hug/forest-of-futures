// 마진콜 전화(완납 선물)로 넣은 돈과 두꺼비 점집 명줄부. 강제 청산 때 돌아온 돈의 기록.
// 옛 나무의 B2 꼬리(오소리가 얹어 주는 돈), C4 장부 정리, A3a 긴 창은 환생 나무와 함께 걷어냈다(U-90).
import { describe, expect, it } from 'vitest';
import { A, bare, kitOn, openFutures, tickN } from './helpers';
import { liqPrice } from '../../src/engine/futures';
import { lifelineAmt, talismanId } from '../../src/engine/talisman';
import type { GameState, TalismanFx } from '../../src/engine/types';

function trader(): GameState {
  const g = bare();
  openFutures(g);
  g.run.stats.freeTradesUsed = 10;
  return g;
}
/** 두꺼비 점집 부적(U-89): 그 효과의 세 장을 모두 레벨 lv 로 */
function give(g: GameState, fx: TalismanFx, lv: number): void {
  for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId(fx, t)] = lv;
}

describe('마진콜 전화로 넣은 돈', () => {
  it('전화를 받아 넣은 돈은 넣은 돈(margin0)에 든다. 오소리가 얹어 주는 돈은 없다', () => {
    const g = kitOn(trader());
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 }); // 청산까지 가는 길의 60%를 지났다: 전화가 온다
    expect(g.run.marginCall?.market).toBe('DTC');
    const cash0 = g.run.cash;
    expect(A(g, { type: 'addMargin', market: 'DTC', amount: 5000 })).toEqual({ ok: true, amount: 5000 });
    const p = g.run.positions.DTC;
    expect(p.buf).toBeUndefined();
    expect(p.margin).toBe(15000);
    expect(p.margin0).toBe(15000);
    expect(g.run.cash).toBe(cash0 - 5000);
  });
  it('전화로 넣은 뒤 명줄부가 잡으면 명줄부 돈은 따로 얹힌다', () => {
    const g = kitOn(trader());
    give(g, 'life', 5);
    const ref = g.run.prices.DTC;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    tickN(g, 1, { DTC: ref * 0.925 });
    A(g, { type: 'addMargin', market: 'DTC', amount: 2000 });
    const q = g.run.positions.DTC;
    tickN(g, 1, { DTC: liqPrice(q) * 0.9996 }); // 청산가에 닿았다
    const held = lifelineAmt(g, 12000); // 명줄부는 넣은 돈(margin0) 기준
    expect(held).toBeGreaterThan(0);
    const p = g.run.positions.DTC;
    expect(p).toBeDefined();
    expect(p.held).toBe(true);
    expect(p.free).toBe(held);
    expect(p.margin).toBe(12000 + held);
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
