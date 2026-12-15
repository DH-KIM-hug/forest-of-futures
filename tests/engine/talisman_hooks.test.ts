// 두꺼비 점집 부적의 여섯 자리(U-89, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 3.4, 3.5, 3.7절).
// 부적은 시세와 청산 공식을 건드리지 않는다. 현금, 공짜 증거금, 이자, 배당만 움직이고, 거래 기록의 손익은 시세가 낸 그대로다.
import { afterEach, describe, expect, it } from 'vitest';
import { A, bare, kitOn, openFutures, settleOnce, tickN } from './helpers';
import { balance } from '../../src/engine/data';
import { closeBack, exitFee, exitMulOf, liqPrice } from '../../src/engine/futures';
import { freeBack } from '../../src/engine/futuresMath';
import { inAct2 } from '../../src/engine/act2';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { fixedInterest, interestDue, lenderRate } from '../../src/engine/selectors';
import { forecast, settlementShort } from '../../src/engine/settlement';
import { paidFeeRate } from '../../src/engine/fees';
import { stockCushion, stockDividends } from '../../src/engine/stockFx';
import { STOCKS, stockState, stockSummary } from '../../src/engine/stocks';
import { barnExtra, comebackBonus, interestMul, lifelineAmt, talismanFx, talismanId, wardRefund, wealthBonus } from '../../src/engine/talisman';
import { josa } from '../../src/engine/util';
import type { GameState, TalismanFx, TalismanTier } from '../../src/engine/types';

const TIERS: TalismanTier[] = ['silver', 'blue', 'purple'];
/** 그 효과의 세 장을 모두 레벨 lv 로(400 이면 거의 5%) */
function give(g: GameState, fx: TalismanFx, lv = 400): void {
  for (const t of TIERS) g.family.talisman.lv[talismanId(fx, t)] = lv;
}
/** 수수료를 내는 판(무료 거래를 다 썼다): 손에 100만, 200배까지 */
function trader(...fxs: TalismanFx[]): GameState {
  const g = bare();
  g.run.cash = 1_000_000;
  openFutures(g);
  g.run.futures.waiver = true;
  g.run.stats.freeTradesUsed = 10;
  for (const fx of fxs) give(g, fx);
  return g;
}
const open = (g: GameState, market: string, lev: number, margin = 10_000) => expect(A(g, { type: 'open', market, dir: 1, lev, margin }).ok).toBe(true);
const to = (g: GameState, market: string, price: number) => tickN(g, 1, { [market]: price });
const close = (g: GameState, market: string) => expect(A(g, { type: 'close', market }).ok).toBe(true);
const fin = (g: GameState, market: string) => g.run.recentFinishes![market];

/** BTH 50배 1만을 들고 값을 k 배로 옮겨 닫는다. 현금 변화를 돌려준다 */
function roundTrip(g: GameState, k: number): number {
  const p0 = g.run.prices.BTH;
  open(g, 'BTH', 50);
  to(g, 'BTH', p0 * k);
  const c0 = g.run.cash;
  close(g, 'BTH');
  return g.run.cash - c0;
}

describe('재물부', () => {
  it('재물부: 따고 닫은 판에 손익 × 효과, 거래 기록의 손익은 그대로', () => {
    const plain = trader();
    const got0 = roundTrip(plain, 1.005);
    const g = trader('wealth');
    const got = roundTrip(g, 1.005);
    const f = fin(g, 'BTH');
    expect(f.pnl).toBe(fin(plain, 'BTH').pnl);
    expect(f.roe).toBe(fin(plain, 'BTH').roe);
    expect(f.pnl).toBeGreaterThan(0);
    const bonus = wealthBonus(g, f.pnl);
    expect(bonus).toBe(Math.floor(f.pnl * talismanFx(g, 'wealth') + 1e-9));
    expect(bonus).toBeGreaterThan(0);
    expect(got - got0).toBe(bonus);
    expect(got).toBe(f.back + bonus);
    expect(g.run.stats.winBonus).toBe(bonus);
    expect(g.run.stats.lastBonus).toEqual(expect.objectContaining({ market: 'BTH', amount: bonus }));
    expect(g.run.eventLog.some((e) => e.kind === 'bonus' && e.text === '재물부가 딴 돈에 얹었다')).toBe(true);
  });

  it('재물부는 진 판, 강제 청산, 길잡이 판에 없다', () => {
    const lost = trader('wealth');
    const got = roundTrip(lost, 0.997);
    expect(fin(lost, 'BTH').pnl).toBeLessThan(0);
    expect(got).toBe(fin(lost, 'BTH').back);
    expect(lost.run.stats.winBonus).toBeUndefined();

    const dead = trader('wealth');
    open(dead, 'BTH', 50);
    const c0 = dead.run.cash;
    to(dead, 'BTH', liqPrice(dead.run.positions.BTH) * 0.99);
    expect(fin(dead, 'BTH').kind).toBe('liq');
    expect(dead.run.cash).toBe(c0);
    expect(dead.run.stats.winBonus).toBeUndefined();

    const tut = trader('wealth');
    tut.run.tutTrade = true;
    const plain = trader();
    plain.run.tutTrade = true;
    expect(roundTrip(tut, 1.005)).toBe(roundTrip(plain, 1.005));
    expect(tut.run.stats.winBonus).toBeUndefined();
  });

  it('효과는 2막 판정과 상관없이 든다(3.5절)', () => {
    const g = trader('wealth');
    expect(inAct2(g)).toBe(false);
    expect(wealthBonus(g, 10_000)).toBe(500);
    roundTrip(g, 1.005);
    expect(g.run.stats.winBonus).toBeGreaterThan(0);
  });
});

describe('액막이부', () => {
  it('액막이부: 강제 청산 때 넣은 돈 × 효과', () => {
    const g = trader('ward');
    open(g, 'BTH', 50);
    const c0 = g.run.cash;
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.99);
    expect(fin(g, 'BTH').kind).toBe('liq');
    const refund = wardRefund(g, 10_000);
    expect(refund).toBe(Math.floor(10_000 * talismanFx(g, 'ward') + 1e-9));
    expect(refund).toBeGreaterThan(0);
    expect(g.run.cash - c0).toBe(refund);
    expect(fin(g, 'BTH').talisman).toEqual({ ward: refund });
    expect(g.run.eventLog.some((e) => e.kind === 'liq:refund' && e.text === '액막이부가 증거금 일부를 돌려줬다')).toBe(true);
  });

  it('액막이부는 길잡이 판의 강제 청산에 없다', () => {
    const g = trader('ward');
    g.run.tutTrade = true;
    open(g, 'BTH', 50);
    expect(g.run.positions.BTH.tut).toBe(true);
    const c0 = g.run.cash;
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.99);
    expect(g.run.positions.BTH).toBeUndefined();
    expect(g.run.cash).toBe(c0);
    expect(g.run.eventLog.some((e) => e.kind === 'liq:refund')).toBe(false);
  });

  it('액막이부는 물타기로 넣은 돈을 두 번 세지 않는다', () => {
    const g = kitOn(trader('ward'));
    open(g, 'BTH', 50);
    expect(A(g, { type: 'addMargin', market: 'BTH', amount: 5_000 }).ok).toBe(true);
    expect(g.run.positions.BTH.margin0).toBe(15_000);
    const c0 = g.run.cash;
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.99);
    expect(fin(g, 'BTH').kind).toBe('liq');
    expect(g.run.cash - c0).toBe(Math.floor(15_000 * talismanFx(g, 'ward') + 1e-9));
  });

  it('청산 알림: 액막이부가 돌려준 돈이 있으면 그 돈을 말한다', () => {
    const g = trader('ward');
    open(g, 'BTH', 50);
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.99);
    const refund = fin(g, 'BTH').talisman!.ward!;
    const text = g.run.notices.filter((n) => n.text.includes('강제 청산')).at(-1)!.text;
    expect(text).toBe(`밤더리움 롱 50배 강제 청산. 증거금 10,000 가운데 ${josa(refund.toLocaleString('ko-KR'), '은', '는')} 액막이부가 돌려줬습니다.`);
  });

  it('청산 알림: 액막이부가 없으면 예전 그대로', () => {
    const g = trader();
    open(g, 'BTH', 50);
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.99);
    const text = g.run.notices.filter((n) => n.text.includes('강제 청산')).at(-1)!.text;
    expect(text).toBe('밤더리움 롱 50배 강제 청산. 증거금 10,000이 사라졌습니다.');
  });
});

describe('명줄부', () => {
  it('명줄부: 판마다 한 번 청산선에서 공짜 증거금, 닫을 때 갚지 않는다', () => {
    const g = trader('life');
    const p0 = g.run.prices.BTH;
    open(g, 'BTH', 50);
    const amt = lifelineAmt(g, 10_000);
    expect(amt).toBe(500);
    const liq0 = liqPrice(g.run.positions.BTH);
    to(g, 'BTH', liq0 * 0.9999);
    const p = g.run.positions.BTH;
    expect(p).toBeDefined();
    expect(p.held).toBe(true);
    expect(p.free).toBe(amt);
    expect(p.buf).toBeUndefined();
    expect(p.margin).toBe(10_000 + amt);
    expect(p.margin0).toBe(10_000);
    expect(g.run.stats.holdSaves).toBe(1);
    expect(g.run.stats.lastHold).toEqual(expect.objectContaining({ market: 'BTH', amount: amt }));
    expect(g.run.eventLog.some((e) => e.kind === 'hold' && e.text.includes('명줄부가') && !e.text.includes('오소리'))).toBe(true);
    to(g, 'BTH', p0);
    const c0 = g.run.cash;
    close(g, 'BTH');
    const f = fin(g, 'BTH');
    // 같은 값에 닫은 평범한 판과 거래 기록의 손익이 같다. 명줄부 돈은 현금에만 따로 들어온다
    const plain = trader();
    open(plain, 'BTH', 50);
    to(plain, 'BTH', p0);
    close(plain, 'BTH');
    expect(f.pnl).toBe(fin(plain, 'BTH').pnl);
    expect(f.back).toBe(fin(plain, 'BTH').back);
    expect(g.run.cash - c0).toBe(f.back + amt);
    expect(g.run.stats.lifeline).toBe(amt);
    expect(f.talisman).toEqual({ life: amt });
  });

  it('명줄부는 판마다 한 번: 두 번째로 닿으면 청산되고 공짜 증거금은 돌아오지 않는다', () => {
    const g = trader('life');
    open(g, 'BTH', 50);
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.9999);
    const q = g.run.positions.BTH;
    const c0 = g.run.cash;
    to(g, 'BTH', liqPrice(q) * 0.9999);
    expect(g.run.positions.BTH).toBeUndefined();
    expect(g.run.stats.holdSaves).toBe(1);
    expect(g.run.cash).toBe(c0);
    expect(fin(g, 'BTH').talisman).toBeUndefined();
  });

  it('명줄부는 길잡이 판을 청산선에서 붙잡지 않는다', () => {
    const g = trader('life');
    g.run.tutTrade = true;
    open(g, 'BTH', 50);
    expect(g.run.positions.BTH.tut).toBe(true);
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.9999);
    expect(g.run.positions.BTH).toBeUndefined();
    expect(g.run.stats.holdSaves).toBeUndefined();
    expect(g.run.stats.lastHold).toBeUndefined();
  });

  it('옛 p.buf 는 닫을 때 지금처럼 빠진다(명줄부 0)', () => {
    const g = trader();
    const p0 = g.run.prices.BTH;
    open(g, 'BTH', 50);
    const p = g.run.positions.BTH;
    p.buf = 500;
    p.margin += 500;
    to(g, 'BTH', p0);
    const fee = exitFee(p, exitMulOf(g.run, p));
    const c0 = g.run.cash;
    close(g, 'BTH');
    expect(g.run.cash - c0).toBe(Math.floor(10_500 - fee + 1e-9) - 500);
    expect(g.run.stats.lifeline).toBeUndefined();
  });

  it('명줄부 돈까지 까먹고 닫으면 남은 만큼만 돌아온다', () => {
    const g = trader('life');
    const p0 = g.run.prices.BTH;
    open(g, 'BTH', 10);
    to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.9999);
    const p = g.run.positions.BTH;
    expect(p.free).toBe(500);
    // 옛 청산가(진입가의 0.901)는 지났고 명줄부가 옮긴 청산가(0.896)는 아직이다
    const px = p0 * 0.8975;
    to(g, 'BTH', px);
    expect(g.run.positions.BTH).toBe(p);
    const left = freeBack(p, px, exitMulOf(g.run, p));
    expect(closeBack(p, px, exitMulOf(g.run, p))).toBe(0);
    const c0 = g.run.cash;
    close(g, 'BTH');
    expect(left).toBeGreaterThan(0);
    expect(left).toBeLessThan(500);
    expect(g.run.cash - c0).toBe(left);
    expect(fin(g, 'BTH').back).toBe(0);
    expect(fin(g, 'BTH').talisman).toEqual({ life: left });
  });

  it('반 익절한 판의 명줄부 돈은 남은 반쪽에 남는다', () => {
    const run = (life: boolean) => {
      const g = kitOn(life ? trader('life') : trader());
      const p0 = g.run.prices.BTH;
      open(g, 'BTH', 50);
      if (life) to(g, 'BTH', liqPrice(g.run.positions.BTH) * 0.9999);
      to(g, 'BTH', p0 * 1.005);
      const c0 = g.run.cash;
      const r = A(g, { type: 'half', market: 'BTH' });
      expect(r.ok).toBe(true);
      return { g, r, got: g.run.cash - c0 };
    };
    const plain = run(false);
    const life = run(true);
    const p = life.g.run.positions.BTH;
    expect(p.free).toBe(500);
    expect(p.margin).toBe(5_000 + 500);
    expect(p.margin0).toBe(5_000);
    expect(life.r.amount).toBe(plain.r.amount);
    expect(life.got).toBe(plain.got);
  });
});

describe('기사회생부', () => {
  /** DTC 200배: 청산가(진입가의 0.996) 코앞 0.9965 까지 갔다가 1.001 에 닫는다 */
  function save(g: GameState, dip = 0.9965): number {
    const p0 = g.run.refPrice.DTC;
    open(g, 'DTC', 200);
    to(g, 'DTC', p0 * dip);
    to(g, 'DTC', p0 * 1.001);
    const c0 = g.run.cash;
    close(g, 'DTC');
    return g.run.cash - c0;
  }

  it('기사회생부: 기사회생 판에 손익 × 효과, 재물부와 겹친다', () => {
    const plain = trader();
    const got0 = save(plain);
    expect(fin(plain, 'DTC').savePct).toBeDefined();
    const g = trader('comeback', 'wealth');
    const got = save(g);
    const f = fin(g, 'DTC');
    expect(f.savePct).toBeDefined();
    expect(f.pnl).toBe(fin(plain, 'DTC').pnl);
    const cb = comebackBonus(g, f.pnl);
    const w = wealthBonus(g, f.pnl);
    expect(cb).toBeGreaterThan(0);
    expect(w).toBeGreaterThan(0);
    expect(got - got0).toBe(cb + w);
    expect(g.run.stats.comebackBonus).toBe(cb);
    expect(g.run.stats.winBonus).toBe(w);
    expect(g.run.eventLog.some((e) => e.kind === 'bonus' && e.text === '기사회생부가 딴 돈에 얹었다')).toBe(true);
    // 기사회생이 아닌 판에는 없다
    const far = trader('comeback');
    save(far, 0.998);
    expect(fin(far, 'DTC').savePct).toBeUndefined();
    expect(far.run.stats.comebackBonus).toBeUndefined();
  });

  it('닫힌 판의 기록에 부적이 준 돈이 적힌다', () => {
    const plain = trader();
    open(plain, 'DTC', 200);
    to(plain, 'DTC', plain.run.refPrice.DTC * 0.9959);
    expect(fin(plain, 'DTC').kind).toBe('liq');
    expect(fin(plain, 'DTC').talisman).toBeUndefined();
    const none = trader();
    save(none);
    expect(fin(none, 'DTC').talisman).toBeUndefined();

    const g = trader('comeback', 'wealth', 'life');
    const got = save(g, 0.9959); // 청산가를 지났지만 명줄부가 붙잡는다
    const f = fin(g, 'DTC');
    expect(f.kind).toBe('close');
    expect(f.savePct).toBeDefined();
    expect(f.talisman).toEqual({ wealth: wealthBonus(g, f.pnl), comeback: comebackBonus(g, f.pnl), life: lifelineAmt(g, 10_000) });
    const t = f.talisman!;
    expect(got - f.back).toBe((t.wealth ?? 0) + (t.comeback ?? 0) + (t.life ?? 0));
  });
});

describe('이자막이부', () => {
  const debtor = () => {
    const g = bare();
    g.run.debts.shark2 = { principal: 200_000, inherited: 0, overdue: 0 };
    return g;
  };
  it('이자막이부: 이자 × (1 − 효과), 레벨 0 이면 지금 값과 같다', () => {
    const g = debtor();
    const ids = ['capital', 'shark1', 'shark2'] as const;
    const before = ids.map((id) => interestDue(g, id));
    ids.forEach((id, i) => expect(before[i]).toBe(Math.ceil(g.run.debts[id].principal * lenderRate(g, id) - 1e-9)));
    expect(interestMul(g)).toBe(1);
    give(g, 'interest');
    const mul = interestMul(g);
    expect(mul).toBeCloseTo(0.95, 9);
    ids.forEach((id, i) => expect(interestDue(g, id)).toBe(Math.ceil(before[i] * mul - 1e-9)));
    expect(interestDue(g, 'shark2')).toBeLessThan(before[2]);
  });

  it('이자막이부는 고정금리 몫(fixedInterest)에도 같은 배수', () => {
    const g = bare();
    g.run.debts.shark1 = { principal: 300_000, inherited: 300_000, overdue: 0, rateCap: lenderRate(g, 'shark1') / 2 };
    const f0 = fixedInterest(g, 'shark1');
    expect(f0).toBeGreaterThan(0);
    give(g, 'interest');
    expect(fixedInterest(g, 'shark1')).toBeCloseTo(f0 * interestMul(g), 9);
  });
});

describe('곳간부', () => {
  const DEFS0 = JSON.stringify(STOCKS);
  afterEach(() => {
    const back = JSON.parse(DEFS0) as typeof STOCKS;
    back.forEach((d, i) => Object.assign(STOCKS[i], d));
  });
  /** 빚 없는 부자 살림, 값이 안 움직이는 장 */
  function rich(): GameState {
    const g = createLiteGame({ seed: 3 });
    liteAfterLoan(g);
    g.run.debts.shark1.principal = 0;
    g.run.cash = 10_000_000;
    g.run.stats.freeTradesUsed = 10;
    stockState(g);
    for (const d of STOCKS) { d.scale = 0; if (d.mood) d.mood.p = 0; if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; } }
    return g;
  }

  it('곳간부: 배당 × (1 + 효과), 수수료 환급에는 붙지 않는다', () => {
    const g = rich();
    give(g, 'barn');
    expect(A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 23 }).ok).toBe(true);
    expect(A(g, { type: 'stock', op: 'buy', id: 'FRX', qty: 50 }).ok).toBe(true);
    settleOnce(g);
    const p = g.run.refPrice.FLY;
    A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 100_000 });
    tickN(g, 1, { FLY: p * 1.01 });
    A(g, { type: 'close', market: 'FLY' });
    const fees = g.run.stocks!.feeAcc!;
    expect(fees).toBeGreaterThan(0);
    const rebate = Math.floor(fees * 0.5 * 0.8);
    const div = stockDividends(g.run);
    expect(div).toBe(1035 + 50 * 125);
    const extra = barnExtra(g, div);
    expect(extra).toBe(Math.floor(div * talismanFx(g, 'barn') + 1e-9));
    expect(extra).toBeGreaterThan(0);
    const d0 = g.run.stocks!.dividendsTotal;
    settleOnce(g);
    expect(g.run.stocks!.dividendsTotal - d0).toBe(div + rebate + extra);
  });

  it('곳간부 몫은 정산 예고와 증권 탭의 들어올 돈에도 같은 값', () => {
    const g = rich();
    give(g, 'barn');
    g.run.debts.shark1.principal = 400_000;
    expect(A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 20 }).ok).toBe(true);
    settleOnce(g);
    const shown = stockSummary(g).div;
    expect(shown).toBe(900 + barnExtra(g, 900));
    // 정산 예고: 현금 + 주식이 메울 돈(곳간부 몫까지) 이 낼 돈과 같으면 모자라지 않다
    const { interest, living } = forecast(g);
    const need = Math.round(interest + living);
    g.run.cash = need - stockCushion(g.run) - barnExtra(g, stockDividends(g.run));
    expect(settlementShort(g)).toBe(false);
    g.run.cash -= 1;
    expect(settlementShort(g)).toBe(true);
    g.run.cash = 10_000_000;
    const d0 = g.run.stocks!.dividendsTotal;
    settleOnce(g);
    expect(g.run.stocks!.dividendsTotal - d0).toBe(shown);
  });
});

describe('200배 기준 판(3.4절, 3.7절)', () => {
  it('200배 기준 판: 여섯 효과를 다 채워도 평균은 손해다(3.4절)', () => {
    const g = trader('wealth', 'ward', 'life', 'comeback', 'interest', 'barn');
    const m = 10_000;
    const fee1 = m * 200 * paidFeeRate(g, 200);
    expect(fee1).toBeCloseTo(200, 6);
    const d = 1 - liqPrice({ entry: 1, dir: 1, margin: m, notional: m * 200 });
    expect(d).toBeCloseTo(0.004, 9);
    expect(balance.trading.maintenanceRate).toBe(0.001);
    // A. 손절을 청산선 바로 앞에, 익절을 같은 거리에
    const x = m * 200 * (d - 0.00005);
    const net = x - 2 * fee1;
    const W = net + wealthBonus(g, net) + comebackBonus(g, net);
    const L = -x - 2 * fee1;
    expect((W + L) / 2).toBeLessThan(0);
    // B. 두 배 아니면 청산
    const d2 = d + lifelineAmt(g, m) / (m * 200);
    const p = d2 / (0.005 + d2);
    const winNet = m - 2 * fee1;
    const W2 = winNet + wealthBonus(g, winNet) + comebackBonus(g, winNet) + lifelineAmt(g, m);
    const Q = -m - fee1 + wardRefund(g, m);
    expect(p * W2 + (1 - p) * Q).toBeLessThan(0);
  });
});
