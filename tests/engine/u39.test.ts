// U-39(회차 2): 켜고 끄는 노드의 숫자 꼬리, 금리 상한이 붙은 코인 빚의 고정금리, 채권처 이름.
import { describe, expect, it } from 'vitest';
import { A, bare, fresh, kitOn, openFutures, tickN } from './helpers';
import { balance, lenderById, skillById, skillNodes } from '../../src/engine/data';
import { addFeeMul, applyBirth, exitFeeMul, nextCost, tailAt, tailRun, treeView } from '../../src/engine/skilltree';
import { feeRate } from '../../src/engine/fees';
import { talismanFx, talismanId, wardRefund } from '../../src/engine/talisman';
import { closeBack, entryFee, exitFee, liqPrice } from '../../src/engine/futures';
import { fixedInterest, interestDue } from '../../src/engine/selectors';
import { createLiteGame } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';

const T = balance.trading;
/** 오픈 기념 무료 거래(첫 10거래)를 다 쓴 뒤의 기본 수수료율(0.01%). 나무의 할인은 여기서부터 붙는다 */
const BASE = T.openingEvent.afterFeeRate;
function trader(levels: Record<string, number> = {}): GameState {
  const g = bare();
  openFutures(g);
  g.family.skill = { ...levels };
  applyBirth(g);
  g.run.stats.freeTradesUsed = 10;
  return g;
}
const tail = (id: string, lv: number) => skillById[id].tail!.cap * (1 - 0.85 ** lv);

describe('켜고 끄는 노드의 숫자 꼬리 (U-39 ⑨)', () => {
  it('꼬리 = tail.cap × (1 − 0.85^레벨): Lv1 에서 15%, 다가갈 뿐 닿지 않는다. 값은 다른 노드와 같은 식', () => {
    const d = skillById.A2;
    expect(tailAt(d, 0)).toBe(0);
    expect(tailAt(d, 1)).toBeCloseTo(0.25 * 0.15, 12);
    expect(tailAt(d, 60)).toBeLessThan(0.25);
    expect(tailAt(d, 60)).toBeGreaterThan(0.2499);
    expect(tailAt(skillById.A1, 5)).toBe(0); // 숫자 노드에는 꼬리가 없다(cap 이 그 숫자다)
    const g = fresh();
    g.family.skill = { R: 1, A1: 1, A2: 1 };
    expect(nextCost(g, 'A2')).toBe(Math.ceil(2 * 1.6)); // 2단계 노드: 열기 2 → Lv2 는 4
    g.family.skill.A2 = 3;
    expect(nextCost(g, 'A2')).toBe(Math.ceil(2 * 1.6 ** 3 - 1e-9));
  });
  it('모든 노드가 끝없이 오른다: 다음 값이 없는 노드가 없다', () => {
    const g = fresh();
    g.family.skill = Object.fromEntries(skillNodes.map((n) => [n.id, 40]));
    for (const v of treeView(g)) { expect(v.cost, v.id).not.toBeNull(); if (v.kind === 'binary') expect(v.tail!.next!).toBeGreaterThan(v.tail!.now); }
  });
  it('R = 10배 이하 · B4 = 전부 걸기 · C3b = 한도를 걸어 둔 동안 · A3b = 뒤집어 들어갈 때의 수수료. B3a 는 수수료를 건드리지 않는다(U-47: 고배율 축하금)', () => {
    const g = trader({ R: 4, B3a: 2, B4: 3, C3b: 5, A3b: 1 });
    expect(feeRate(g, 10)).toBeCloseTo(BASE * (1 - tail('R', 4)), 12);
    expect(feeRate(g, 25)).toBeCloseTo(BASE, 12);
    expect(feeRate(g, 200)).toBeCloseTo(BASE, 12); // U-47: B3a 는 이제 축하금, 200배 수수료 할인 없음
    expect(feeRate(g, 25, { allIn: true })).toBeCloseTo(BASE * (1 - tail('B4', 3)), 12);
    expect(feeRate(g, 25, { flip: true })).toBeCloseTo(BASE * (1 - tail('A3b', 1)), 12);
    g.run.dayLossLimit = 30000;
    expect(feeRate(g, 25)).toBeCloseTo(BASE * (1 - tail('C3b', 5)), 12);
  });
  it('전부 걸기 행동은 B4 의 꼬리만큼 싼 수수료로 들어간다. 절반 걸기는 그대로', () => {
    const g = trader({ B4: 6 });
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 25, marginPct: 100 });
    expect(g.run.positions.DTC.feeRate).toBeCloseTo(BASE * (1 - tail('B4', 6)), 12);
    const h = trader({ B4: 6 });
    A(h, { type: 'open', market: 'DTC', dir: 1, lev: 25, marginPct: 50 });
    expect(h.run.positions.DTC.feeRate).toBe(BASE); // 할인 없음(판에는 무료 거래 뒤의 기본 수수료율이 적힌다)
  });
  it('반대 단추(A3b): 방금 정리한 종목의 반대쪽에 같은 틱에 들어갈 때만 할인된다', () => {
    const g = trader({ A3b: 3 });
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 25 });
    A(g, { type: 'close', market: 'DTC' });
    A(g, { type: 'open', market: 'DTC', dir: -1, lev: 10, marginPct: 25, flip: true });
    expect(g.run.positions.DTC.feeRate).toBeCloseTo(BASE * (1 - tail('A3b', 3)), 12);
    // 정리 없이 flip 만 붙이면 할인이 없다
    const h = trader({ A3b: 3 });
    A(h, { type: 'open', market: 'DTC', dir: -1, lev: 10, marginPct: 25, flip: true });
    expect(h.run.positions.DTC.feeRate).toBe(BASE); // 할인 없음(판에는 무료 거래 뒤의 기본 수수료율이 적힌다)
    // 같은 방향으로 다시 들어가는 것도 뒤집기가 아니다
    const k = trader({ A3b: 3 });
    A(k, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 25 });
    A(k, { type: 'close', market: 'DTC' });
    A(k, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 25, flip: true });
    expect(k.run.positions.DTC.feeRate).toBe(BASE);
  });
  it('A2 = 나올 때 수수료, C1 = 손절로 나올 때 수수료', () => {
    const g = trader({ A2: 4, C1: 2 });
    expect(exitFeeMul(g.run, 'close')).toBeCloseTo(1 - tail('A2', 4), 12);
    expect(exitFeeMul(g.run, 'tp')).toBeCloseTo(1 - tail('A2', 4), 12);
    expect(exitFeeMul(g.run, 'sl')).toBeCloseTo((1 - tail('A2', 4)) * (1 - tail('C1', 2)), 12);
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 20000, sl: null });
    const p = { ...g.run.positions.DTC };
    const cash = g.run.cash;
    A(g, { type: 'close', market: 'DTC' });
    const xf = exitFee(p, exitFeeMul(g.run, 'close'));
    expect(xf).toBeLessThan(entryFee(p.notional));
    expect(g.run.cash).toBe(cash + p.margin - xf); // 제자리 정리: 증거금 − 할인된 나가는 수수료
    expect(closeBack(p, p.entry, exitFeeMul(g.run, 'close'))).toBe(p.margin - xf);
    // 손절로 닫히면 C1 까지 붙는다
    const h = trader({ C1: 6 });
    A(h, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 20000, sl: -10 });
    const q = { ...h.run.positions.DTC };
    const c2 = h.run.cash;
    tickN(h, 1, { DTC: q.entry * 0.985 });
    expect(h.run.positions.DTC).toBeUndefined();
    const loss = Math.round(q.notional * 0.01); // 손절가 = ROE −10% = 시세 −1%
    expect(h.run.cash).toBe(c2 + q.margin - loss - exitFee(q, exitFeeMul(h.run, 'sl')));
    expect(exitFee(q, exitFeeMul(h.run, 'sl'))).toBeLessThan(exitFee(q));
  });
  it('C3a = 추가 진입 수수료', () => {
    const g = trader({ C3a: 5 });
    expect(addFeeMul(g.run)).toBeCloseTo(1 - tail('C3a', 5), 12);
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10000 });
    const f0 = g.run.positions.DTC.feesPaid;
    A(g, { type: 'add', market: 'DTC', margin: 10000 });
    expect(g.run.positions.DTC.feesPaid - f0).toBe(entryFee(100000, BASE * addFeeMul(g.run)));
    expect(g.run.positions.DTC.feesPaid - f0).toBeLessThan(f0);
  });
  it('B3b 의 꼬리(청산 때 물타기 돈 일부)는 액막이부로 옮겼다(U-89): 나무만으로는 돌아오지 않고, 액막이부는 넣은 돈 전부(margin0)에서 한 번 셈한다', () => {
    const tree = kitOn(trader({ B3b: 4 })); // 물타기는 완납 선물(U-90)
    tree.run.futures.levCap = 200;
    A(tree, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    A(tree, { type: 'addMargin', market: 'DTC', amount: 4000 });
    expect(tree.run.positions.DTC.marginAdded).toBe(4000);
    const cash0 = tree.run.cash;
    tickN(tree, 1, { DTC: 66000 });
    expect(tree.run.positions.DTC).toBeUndefined();
    expect(tree.run.cash).toBe(cash0);

    const g = kitOn(trader({ B3b: 4 }));
    for (const t of ['silver', 'blue', 'purple'] as const) g.family.talisman.lv[talismanId('ward', t)] = 4;
    g.run.futures.levCap = 200;
    A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000 });
    A(g, { type: 'addMargin', market: 'DTC', amount: 4000 });
    expect(g.run.positions.DTC.margin0).toBe(14000);
    const cash = g.run.cash;
    tickN(g, 1, { DTC: 66000 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(g.run.lastClose!.liq).toBe(true);
    expect(g.run.cash).toBe(cash + wardRefund(g, 14000));
    expect(wardRefund(g, 14000)).toBe(Math.floor(14000 * talismanFx(g, 'ward') + 1e-9));
  });
  it('원칙: 꼬리를 전부 Lv40 까지 키워도 수수료는 0보다 크고, 청산가와 청산되는 틱은 나무 없는 판과 같다', () => {
    const all = Object.fromEntries(skillNodes.map((n) => [n.id, 40]));
    const g = trader(all), h = trader();
    g.run.futures.levCap = 200; h.run.futures.levCap = 200;
    g.run.dayLossLimit = 10_000_000;
    expect(feeRate(g, 200, { allIn: true, flip: true })).toBeGreaterThan(0);
    expect(feeRate(g, 10, { allIn: true, flip: true })).toBeGreaterThan(0);
    expect(exitFeeMul(g.run, 'sl')).toBeGreaterThan(0);
    expect(addFeeMul(g.run)).toBeGreaterThan(0);
    for (const x of [g, h]) A(x, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10000, sl: null });
    expect(liqPrice(g.run.positions.DTC)).toBe(liqPrice(h.run.positions.DTC));
    for (const x of [g, h]) tickN(x, 1, { DTC: liqPrice(h.run.positions.DTC) * 1.00005 });
    expect(!!g.run.positions.DTC).toBe(!!h.run.positions.DTC);
    for (const x of [g, h]) tickN(x, 1, { DTC: 60000 });
    expect(g.run.positions.DTC).toBeUndefined();
    expect(h.run.positions.DTC).toBeUndefined();
    for (const n of skillNodes) if (n.tail) expect(tailRun(g.run, n.id), n.id).toBeLessThan(n.tail.cap);
  });
});

describe('금리 상한이 붙은 코인 빚은 고정금리다 (U-39 ⑥)', () => {
  /** 라이트의 새 판에 도감 덤(코인 빚 이자 −10%, liteFruit.ts applyLitePerks)이 붙은 자리: 코인 빚 30만의 상한 0.72% < 오소리 0.8% */
  const capped = () => { const g = createLiteGame(); g.run.debts.shark1.rateCap = 0.008 * 0.9; return g; };
  it('금리 2배 사건에도 상한이 붙은 몫의 이자 2,160 은 그대로: 3,760 → 5,360(7,520 이 아니다)', () => {
    const g = capped();
    expect(interestDue(g, 'shark1')).toBe(2160);
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(2160, 6);
    A(g, { type: 'borrow', lender: 'shark1' });
    A(g, { type: 'borrow', lender: 'shark1' });
    expect(interestDue(g, 'shark1')).toBe(2160 + 1600); // 새로 빌린 20만 × 0.8%
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2160 + 1600 * 2);
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(2160, 6);
  });
  it('상한이 붙은 몫만 있는 생은 금리 인상이 지나가도 이자가 같다', () => {
    const g = capped();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2160);
  });
  it('갚아 나가면 고정금리 몫도 준다. 다 갚으면 0', () => {
    const g = capped();
    g.run.cash = 300000;
    A(g, { type: 'stamp', lender: 'shark1', mult: 10 });
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(200000 * 0.0072, 6);
    A(g, { type: 'stamp', lender: 'shark1', mult: 'all' });
    expect(fixedInterest(g, 'shark1')).toBe(0);
  });
  it('상한이 오소리 금리와 같으면(도감 덤이 없는 코인 빚) 고정 몫이 없고 전부 두 배', () => {
    const g = createLiteGame();
    expect(fixedInterest(g, 'shark1')).toBe(0);
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(4800); // 30만 × 0.8% × 2
  });
  it('금리 상한이 없는 빚(새로 빌린 돈)은 전부 두 배', () => {
    const g = bare();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    expect(interestDue(g, 'shark1')).toBe(2400); // 15만 × 0.8% × 2
    expect(fixedInterest(g, 'shark1')).toBe(0);
  });
});

describe('이름 통일 (U-39 ⑦)', () => {
  it('채권처 데이터의 이름이 지도, 이야기와 같다', () => {
    expect(lenderById.capital.name).toBe('숲속 캐피탈');
    expect(lenderById.capital.npc).toBe('창구 너구리');
    expect(lenderById.shark1.name).toBe('오소리 대부');
    expect(lenderById.shark1.npc).toBe('오소리 대부');
  });
});
