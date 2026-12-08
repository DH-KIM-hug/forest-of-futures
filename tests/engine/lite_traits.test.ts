// 재미 확장 2단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 2번): 환생 때 고르는 「이번 생의 사정」 카드.
// 둘째 생부터 카드 세 장(무작위 둘 + 평범한 다로미) 가운데 하나를 고른다. 카드는 수수료, 생활비, 빌릴 수 있는 돈, 쓸 수 있는 단추만 바꾼다.
// 시세와 청산 공식은 어떤 카드도 건드리지 않고, 고른다고 재산이 늘지도 않는다(전광판 검증 ranking/src/verify.ts 의 시작 재산 그대로).
import { afterEach, describe, expect, it } from 'vitest';
import { A, settleOnce, tickN } from './helpers';
import { balance } from '../../src/engine/data';
import { closeBackNow, exitFee, exitMulKept, exitMulOf, feesIfClosed, liqPrice } from '../../src/engine/futures';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { LITE_TRAITS, PLAIN_TRAIT, TRAIT_FEATURES, drawTraitOffer, liteTraitById, traitAllFree, traitOf, traitPending } from '../../src/engine/liteTraits';
import { migrate } from '../../src/engine/save';
import { interestDue, lenderLimit, lenderRate, livingDue, netWorth } from '../../src/engine/selectors';
import { forecast } from '../../src/engine/settlement';
import { exitFeeMul, feeEventLeft, feeRate, paidFeeRate, popBonusRate, popRateCap } from '../../src/engine/skilltree';
import type { GameState } from '../../src/engine/types';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
afterEach(() => { act1(false); TRAIT_FEATURES.leadroom = true; });

/** 라이트의 n 번째 생: 첫 대출을 받은 자리(빚 40만, 손에 10만, FRX 열림). 시제품처럼 첫 10거래 무료가 켜져 있다 */
function life(n: number, seed = 3): GameState {
  act1(true);
  const g = createLiteGame({ seed });
  g.family.generation += n - 1;
  liteAfterLoan(g);
  return g;
}
/** 둘째 생에서 그 카드를 고른 판. paid = 무료 거래를 다 쓴 살림(수수료가 보이게) */
function withTrait(id: string, o: { paid?: boolean; seed?: number } = {}): GameState {
  const g = life(2, o.seed);
  g.run.traitOffer = [id, id === 'plain' ? 'no_ramen' : 'scalper', PLAIN_TRAIT].filter((x, i, a) => a.indexOf(x) === i);
  expect(A(g, { type: 'pickTrait', id }).ok).toBe(true);
  if (o.paid) g.run.stats.freeTradesUsed = 10;
  return g;
}
const px = (g: GameState, m = 'FLY') => g.run.refPrice[m];
const open = (g: GameState, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}) =>
  A(g, { type: 'open', market: o.market ?? 'FLY', dir: o.dir ?? 1, lev: o.lev ?? 200, margin: o.margin ?? 10_000 });
const to = (g: GameState, k: number, m = 'FLY') => tickN(g, 1, { [m]: px(g, m) * k });
const close = (g: GameState, m = 'FLY') => A(g, { type: 'close', market: m });
const waiver = (g: GameState) => expect(A(g, { type: 'signWaiver' }).ok).toBe(true);

describe('카드 열 장 (data/traits_lite.json)', () => {
  it('계획서의 열 장이 그 순서로 있고, 평범한 다로미가 마지막이다', () => {
    expect(LITE_TRAITS.map((t) => t.id)).toEqual(['broken_phone', 'no_seatbelt', 'scalper', 'no_ramen', 'fly_only', 'boss_promo', 'beast_heart', 'weasel_vip', 'credit_cut', 'plain']);
    expect(LITE_TRAITS.map((t) => t.name)).toEqual(['고장 난 폰', '뜯긴 안전벨트', '단타 중독', '라면 끊기', '외길 인생', '오소리 특판', '야수의 심장', '족제비 지인', '신용불량 각오', '평범한 다로미']);
    expect(PLAIN_TRAIT).toBe('plain');
    expect(liteTraitById.plain.effect).toEqual({});
  });
  it('카드의 글은 짧고, 가운데점과 괄호가 없다(화면 글 규칙)', () => {
    for (const t of LITE_TRAITS) {
      for (const s of [t.name, t.perk, t.flaw, ...Object.values(t.lock ?? {})]) {
        expect(s, t.id).not.toMatch(/[·()（）]/);
        expect(s.length, `${t.id}: ${s}`).toBeLessThanOrEqual(22);
        expect(s.length, t.id).toBeGreaterThan(0);
      }
    }
  });
});

describe('카드 세 장을 받고 하나를 고른다', () => {
  it('첫 생에는 카드가 없다', () => {
    const g = life(1);
    expect(g.run.traitOffer).toBeUndefined();
    expect(traitPending(g.run)).toBe(false);
    expect(A(g, { type: 'pickTrait', id: 'plain' }).ok).toBe(false);
    expect(traitOf(g.run)).toBeNull();
  });
  it('둘째 생부터: 서로 다른 개성 카드 둘과 평범한 다로미. 같은 판에서는 다시 뽑아도 같다', () => {
    const g = life(2);
    const offer = g.run.traitOffer!;
    expect(offer).toHaveLength(3);
    expect(offer[2]).toBe('plain');
    expect(offer[0]).not.toBe(offer[1]);
    expect(offer.slice(0, 2)).not.toContain('plain');
    for (const id of offer) expect(liteTraitById[id]).toBeDefined();
    expect(drawTraitOffer(g)).toEqual(offer);
    expect(traitPending(g.run)).toBe(true);
    // 고르기 전에 껐다 켜도 같은 세 장이다(다시 뽑기로 고르지 못한다)
    const back = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(back.run.traitOffer).toEqual(offer);
    expect(traitPending(back.run)).toBe(true);
  });
  it('생마다, 살림마다 다른 카드가 나온다. 준비되지 않은 카드(리딩방이 꺼진 동안의 족제비 지인)는 나오지 않는다', () => {
    expect(TRAIT_FEATURES.leadroom).toBe(true); // 3단계: 리딩방이 생겼다
    TRAIT_FEATURES.leadroom = false;
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) for (const n of [2, 3]) { const o = life(n, seed).run.traitOffer!; seen.add(o[0]); seen.add(o[1]); }
    expect([...seen].sort()).toEqual(['beast_heart', 'boss_promo', 'broken_phone', 'credit_cut', 'fly_only', 'no_ramen', 'no_seatbelt', 'scalper']);
    TRAIT_FEATURES.leadroom = true;
    const all = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) { const o = drawTraitOffer(life(2, seed)); all.add(o[0]); all.add(o[1]); }
    expect(all.has('weasel_vip')).toBe(true);
  });
  it('받은 카드 가운데 하나만, 한 번만 고른다', () => {
    const g = life(2);
    const [a, b] = g.run.traitOffer!;
    const other = LITE_TRAITS.find((t) => t.id !== 'plain' && t.id !== a && t.id !== b)!.id;
    expect(A(g, { type: 'pickTrait', id: other })).toMatchObject({ ok: false, code: 'offer' });
    expect(A(g, { type: 'pickTrait', id: 'nope' }).ok).toBe(false);
    expect(A(g, { type: 'pickTrait', id: a }).ok).toBe(true);
    expect(g.run.traitId).toBe(a);
    expect(g.run.traitOffer).toBeUndefined();
    expect(traitPending(g.run)).toBe(false);
    expect(traitOf(g.run)!.id).toBe(a);
    expect(A(g, { type: 'pickTrait', id: b })).toMatchObject({ ok: false, code: 'picked' });
    expect(g.run.traitId).toBe(a);
    const back = migrate(JSON.parse(JSON.stringify(g)))!;
    expect(back.run.traitId).toBe(a);
  });
  it('라이트가 아닌 생에는 카드가 통하지 않는다. 카드 칸이 없는 옛 저장은 평범한 생이다', () => {
    const g = life(2);
    const base = { fee: feeRate(g, 200), living: livingDue(g), limit: lenderLimit(g, 'shark1'), rate: lenderRate(g, 'shark1') };
    g.run.traitId = 'no_ramen';
    expect(livingDue(g)).toBe(0);
    g.run.lite = false;
    expect(traitOf(g.run)).toBeNull();
    g.run.lite = true;
    delete g.run.traitId; delete g.run.traitOffer;
    expect(traitOf(g.run)).toBeNull();
    expect({ fee: feeRate(g, 200), living: livingDue(g), limit: lenderLimit(g, 'shark1'), rate: lenderRate(g, 'shark1') }).toEqual(base);
    g.run.traitId = 'gone_card'; // 없어진 카드의 저장
    expect(traitOf(g.run)).toBeNull();
    expect(livingDue(g)).toBe(base.living);
  });
  it('어느 카드를 골라도 재산은 그대로다(전광판 검증의 시작 재산을 넘지 않는다)', () => {
    TRAIT_FEATURES.leadroom = true;
    for (const t of LITE_TRAITS) {
      const g = life(2);
      const before = netWorth(g.run);
      g.run.traitOffer = [t.id, 'plain'];
      expect(A(g, { type: 'pickTrait', id: t.id }).ok, t.id).toBe(true);
      expect(netWorth(g.run), t.id).toBe(before);
    }
  });
  it('평범한 다로미는 아무것도 바꾸지 않는다', () => {
    const a = life(2), b = withTrait('plain');
    expect(b.run.traitId).toBe('plain');
    expect({ ...b.run, traitId: undefined, traitOffer: undefined }).toEqual({ ...a.run, traitId: undefined, traitOffer: undefined });
    expect(feeRate(b, 200)).toBe(feeRate(a, 200));
    expect(livingDue(b)).toBe(livingDue(a));
  });
});

describe('고장 난 폰: 100배, 200배는 수수료 없음. 50배 아래는 안 눌린다', () => {
  it('50배 아래로는 열 수 없다. 확인서에 발도장을 찍으면 100배, 200배가 열린다', () => {
    const g = withTrait('broken_phone', { paid: true });
    for (const lev of [1, 10, 50]) expect(open(g, { lev })).toMatchObject({ ok: false, code: 'trait' });
    expect(open(g, { lev: 100 })).toMatchObject({ ok: false, code: 'cap' }); // 아직 확인서를 안 찍었다
    waiver(g);
    expect(open(g, { lev: 100 }).ok).toBe(true);
  });
  it('100배, 200배는 무료 거래를 다 쓴 뒤에도 들어갈 때도 나올 때도 수수료가 없다. 청산가는 그대로다', () => {
    const g = withTrait('broken_phone', { paid: true });
    waiver(g);
    const cash0 = g.run.cash;
    expect(open(g, { lev: 200 }).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 10_000);
    const p = g.run.positions.FLY;
    expect(p.feesPaid).toBe(0);
    expect(exitFee(p)).toBe(0);
    const plain = withTrait('plain', { paid: true });
    waiver(plain);
    expect(open(plain, { lev: 200 }).ok).toBe(true);
    expect(plain.run.positions.FLY.feesPaid).toBe(200);
    expect(liqPrice(p)).toBe(liqPrice(plain.run.positions.FLY));
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0);
  });
});

describe('뜯긴 안전벨트: 수수료 반값. 익절, 손절 예약을 못 건다', () => {
  it('수수료가 반이다', () => {
    const g = withTrait('no_seatbelt', { paid: true }), plain = withTrait('plain', { paid: true });
    expect(feeRate(g, 50)).toBeCloseTo(feeRate(plain, 50) / 2, 12);
    expect(open(g, { lev: 50 }).ok).toBe(true);
    expect(g.run.positions.FLY.feesPaid).toBe(25); // 50만 × 0.01% ÷ 2
    expect(exitFee(g.run.positions.FLY)).toBe(25);
  });
  it('주문에 붙여 보낸 익절, 손절은 걸리지 않고, 든 판에도 걸 수 없다', () => {
    const g = withTrait('no_seatbelt');
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 50, margin: 10_000, sl: -50, tp: 100 }).ok).toBe(true);
    expect(g.run.positions.FLY).toMatchObject({ slRoe: null, tpRoe: null });
    expect(A(g, { type: 'stops', market: 'FLY', sl: -25, tp: null })).toMatchObject({ ok: false, code: 'trait' });
    expect(g.run.positions.FLY).toMatchObject({ slRoe: null, tpRoe: null });
    // 예약이 풀리는 것은 막지 않는다
    expect(A(g, { type: 'stops', market: 'FLY', sl: null, tp: null }).ok).toBe(true);
  });
});

describe('단타 중독: 20초 안에 닫으면 수수료 환급. 1분 넘게 들면 생활비 두 배', () => {
  it('20초 안에 닫은 판은 수수료를 다 돌려받는다(나올 때 수수료도 없다)', () => {
    const g = withTrait('scalper', { paid: true });
    waiver(g);
    const cash0 = g.run.cash;
    expect(open(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 10_000 - 200);
    tickN(g, 20);
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0);
    expect(g.run.recentFinishes!.FLY.pnl).toBe(0);
  });
  it('21초째에 닫으면 평소대로 낸다. 강제 청산은 돌려받지 않는다', () => {
    const g = withTrait('scalper', { paid: true });
    waiver(g);
    const cash0 = g.run.cash;
    expect(open(g).ok).toBe(true);
    tickN(g, 21);
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 400);
    const cash1 = g.run.cash;
    expect(open(g).ok).toBe(true);
    to(g, 0.99);
    expect(g.run.positions.FLY).toBeUndefined();
    expect(g.run.cash).toBe(cash1 - 10_000 - 200);
  });
  it('한 판을 1분 넘게 들면 그 정산의 생활비가 두 배다. 닫은 뒤의 정산은 다시 평소대로다', () => {
    const g = withTrait('scalper');
    expect(livingDue(g)).toBe(1_000);
    expect(open(g, { lev: 10 }).ok).toBe(true);
    tickN(g, 60);
    expect(livingDue(g)).toBe(1_000);
    tickN(g, 1);
    expect(livingDue(g)).toBe(2_000);
    expect(forecast(g).living).toBe(2_000);
    expect(close(g).ok).toBe(true);
    expect(livingDue(g)).toBe(2_000); // 닫아도 이번 정산은 두 배다
    settleOnce(g);
    expect(g.run.lastSettlement!.living).toBe(2_000);
    expect(livingDue(g)).toBe(1_000);
    settleOnce(g);
    expect(g.run.lastSettlement!.living).toBe(1_000);
  });
  it('1분 안에 닫는 판만 하면 생활비는 그대로다', () => {
    const g = withTrait('scalper');
    expect(open(g, { lev: 10 }).ok).toBe(true);
    tickN(g, 30);
    expect(close(g).ok).toBe(true);
    settleOnce(g);
    expect(g.run.lastSettlement!.living).toBe(1_000);
  });
});

describe('라면 끊기: 생활비 0. 오소리 한도가 10만 적다', () => {
  it('정산에 생활비가 나가지 않는다', () => {
    const g = withTrait('no_ramen');
    expect(livingDue(g)).toBe(0);
    const cash0 = g.run.cash;
    settleOnce(g);
    expect(g.run.lastSettlement!.living).toBe(0);
    expect(cash0 - g.run.cash).toBe(interestDue(life(2), 'shark1'));
  });
  it('오소리 한도는 40만이라 시작 빚에서 더 빌릴 수 없다', () => {
    const g = withTrait('no_ramen');
    expect(lenderLimit(g, 'shark1')).toBe(400_000);
    expect(lenderLimit(life(2), 'shark1')).toBe(500_000);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(false);
  });
  it('세 번 이어 청산돼도 라면값은 없다(낼 생활비가 없다)', () => {
    const g = withTrait('no_ramen');
    waiver(g);
    for (let i = 0; i < 3; i++) { expect(open(g, { margin: 1_000 }).ok).toBe(true); to(g, 0.99); to(g, 1); }
    expect(g.run.liqStreak).toBe(3);
    expect(g.run.livingWaiveNext).toBeUndefined();
  });
});

describe('외길 인생: 날다람쥐코인만. 수수료 없음, 고비 보상 +0.5%p', () => {
  it('다른 종목에는 들어갈 수 없다', () => {
    const g = withTrait('fly_only');
    expect(open(g, { market: 'DTC', lev: 10 })).toMatchObject({ ok: false, code: 'trait' });
    expect(open(g, { market: 'FLY', lev: 10 }).ok).toBe(true);
  });
  it('날다람쥐코인은 무료 거래를 다 쓴 뒤에도 수수료가 없다', () => {
    const g = withTrait('fly_only', { paid: true });
    const cash0 = g.run.cash;
    expect(open(g, { lev: 50 }).ok).toBe(true);
    expect(g.run.positions.FLY.feesPaid).toBe(0);
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0);
  });
  it('고비 보상이 0.5%p 는다. 나무의 상한(3%)은 넘지 않는다(전광판 검증의 상한)', () => {
    const g = withTrait('fly_only');
    expect(popBonusRate(g.run)).toBeCloseTo(0.005, 12); // 나무의 고비 보상이 없는 생에도 받는다
    g.run.skill = { R: 1 };
    expect(popBonusRate(g.run)).toBeCloseTo(0.015, 12);
    g.run.skill = { R: 60 };
    expect(popBonusRate(g.run)).toBeLessThanOrEqual(popRateCap());
    expect(popBonusRate(g.run)).toBeCloseTo(popRateCap(), 6);
    const plain = withTrait('plain');
    expect(popBonusRate(plain.run)).toBe(0);
  });
  it('나무의 고비 보상이 없는 생도 +50% 고비에서 넣은 돈의 0.5%를 받는다', () => {
    const g = withTrait('fly_only');
    waiver(g);
    expect(open(g).ok).toBe(true);
    const cash0 = g.run.cash;
    to(g, 1.003); // 200배, +60%
    expect(g.run.cash - cash0).toBe(50);
    expect(g.run.stats.popBonus).toBe(50);
  });
});

describe('오소리 특판: 손에 5만 더, 빚도 5만 더. 오소리 이자 1.25배', () => {
  it('고르는 순간 손에 15만, 오소리 빚 45만', () => {
    const base = life(2);
    const g = withTrait('boss_promo');
    expect(g.run.cash).toBe(base.run.cash + 50_000);
    expect(g.run.debts.shark1.principal).toBe(450_000);
    expect(netWorth(g.run)).toBe(netWorth(base.run));
  });
  it('오소리 이자가 정산마다 1.0%다(물려받은 코인 빚 몫도). 캐피탈과 까마귀는 그대로다', () => {
    const g = withTrait('boss_promo'), base = life(2);
    expect(lenderRate(g, 'shark1')).toBeCloseTo(0.01, 12);
    expect(interestDue(g, 'shark1')).toBe(4_500);
    expect(interestDue(base, 'shark1')).toBe(3_200);
    expect(lenderRate(g, 'capital')).toBe(lenderRate(base, 'capital'));
    expect(lenderRate(g, 'shark2')).toBe(lenderRate(base, 'shark2'));
  });
});

describe('야수의 심장: 청산 코앞까지 간 판은 나올 때 수수료 없음. 반 익절, 물타기를 못 한다', () => {
  it('위험 0.7을 넘겼던 판은 나올 때 수수료가 없다. 안 넘긴 판은 낸다', () => {
    const g = withTrait('beast_heart', { paid: true });
    waiver(g);
    let cash0 = g.run.cash;
    expect(open(g).ok).toBe(true);
    to(g, 0.9971); // 청산가(0.996)까지의 길 가운데 72%
    expect(g.run.positions.FLY.maxDanger).toBeGreaterThanOrEqual(0.7);
    to(g, 1);
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 200); // 들어갈 때만 냈다
    cash0 = g.run.cash;
    expect(open(g).ok).toBe(true);
    to(g, 0.999); to(g, 1);
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 400);
  });
  it('나무에 반 익절, 물타기가 있어도 쓸 수 없다. 마진콜 전화로 넣는 돈은 그대로 된다', () => {
    const g = withTrait('beast_heart');
    waiver(g);
    g.run.skill = { R: 1, A1: 1, B2: 1, B3b: 1 };
    expect(open(g).ok).toBe(true);
    to(g, 1.002);
    expect(A(g, { type: 'half', market: 'FLY' })).toMatchObject({ ok: false, code: 'trait' });
    expect(A(g, { type: 'addMargin', market: 'FLY', amount: 5_000 })).toMatchObject({ ok: false, code: 'trait' });
    g.run.marginCall = { market: 'FLY', tick: g.run.tick };
    expect(A(g, { type: 'addMargin', market: 'FLY', amount: 5_000 }).ok).toBe(true);
  });
});

describe('신용불량 각오: 캐피탈, 까마귀 이자 25% 깎임. 오소리는 더 안 빌려준다', () => {
  it('캐피탈과 까마귀의 금리가 4분의 3이다. 오소리는 그대로다', () => {
    const g = withTrait('credit_cut'), base = life(2);
    expect(lenderRate(g, 'capital')).toBeCloseTo(lenderRate(base, 'capital') * 0.75, 12);
    expect(lenderRate(g, 'shark2')).toBeCloseTo(lenderRate(base, 'shark2') * 0.75, 12);
    expect(lenderRate(g, 'shark1')).toBe(lenderRate(base, 'shark1'));
    g.run.debts.capital.principal = 200_000;
    base.run.debts.capital.principal = 200_000;
    expect(interestDue(g, 'capital')).toBe(2_250);
    expect(interestDue(base, 'capital')).toBe(3_000);
  });
  it('오소리에게는 더 빌릴 수 없다. 갚은 뒤에도 마찬가지다', () => {
    const g = withTrait('credit_cut');
    expect(lenderLimit(g, 'shark1')).toBe(400_000);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(false);
    expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(300_000);
    expect(lenderLimit(g, 'shark1')).toBe(300_000);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(false);
  });
});

describe('화면과 엔진이 같은 숫자를 쓴다', () => {
  it('지금 닫으면 돌아오는 돈(closeBackNow)과 닫은 판의 기록이 같다: 단타 중독의 환급 시간 안', () => {
    const g = withTrait('scalper', { paid: true });
    waiver(g);
    expect(open(g).ok).toBe(true);
    to(g, 1.001);
    const p = g.run.positions.FLY;
    const net = closeBackNow(g.run, p, g.run.prices.FLY) - p.margin0 - p.feesPaid;
    expect(feesIfClosed(g.run, p)).toBe(0);
    expect(exitMulOf(g.run, p)).toBe(0);
    expect(exitMulKept(g.run, p)).toBe(exitFeeMul(g.run)); // 걸어 둔 출구의 셈은 곧 끝나는 환급 시간을 치지 않는다
    expect(close(g).ok).toBe(true);
    const rec = g.run.recentFinishes!.FLY;
    expect(rec.pnl).toBe(net);
    expect(rec.pnl).toBe(2_000); // 200만 × 0.1%, 수수료 없이
    expect(rec).toMatchObject({ exitFree: true, feeBack: 200 });
    expect(g.run.stats.scalpRefund).toBe(200);
  });
  it('환급 시간이 지난 판과 평범한 생의 판에는 그 표시가 없다', () => {
    const g = withTrait('scalper', { paid: true });
    waiver(g);
    expect(open(g).ok).toBe(true);
    tickN(g, 21);
    expect(feesIfClosed(g.run, g.run.positions.FLY)).toBe(400);
    expect(close(g).ok).toBe(true);
    expect(g.run.recentFinishes!.FLY.exitFree).toBeUndefined();
    expect(g.run.recentFinishes!.FLY.feeBack).toBeUndefined();
    const plain = withTrait('plain', { paid: true });
    waiver(plain);
    expect(open(plain).ok).toBe(true);
    expect(close(plain).ok).toBe(true);
    expect(plain.run.recentFinishes!.FLY.exitFree).toBeUndefined();
    expect(plain.run.recentFinishes!.FLY.pnl).toBe(-400);
  });
  it('야수의 심장: 위험을 넘긴 판은 걸어 둔 출구의 셈에서도 나올 때 수수료가 없다. 더 넣으면 다시 잰다', () => {
    const g = withTrait('beast_heart', { paid: true });
    waiver(g);
    expect(open(g).ok).toBe(true);
    to(g, 0.9971);
    const p = g.run.positions.FLY;
    expect(exitMulKept(g.run, p, 'sl')).toBe(0);
    expect(feesIfClosed(g.run, p)).toBe(200);
    to(g, 1);
    expect(A(g, { type: 'add', market: 'FLY', margin: 10_000 }).ok).toBe(true);
    expect(exitMulOf(g.run, g.run.positions.FLY)).toBe(exitFeeMul(g.run)); // 크기가 바뀐 판은 처음부터 다시
    expect(close(g).ok).toBe(true);
    expect(g.run.recentFinishes!.FLY.exitFree).toBeUndefined();
  });
  it('단타 중독: 20초 안의 반 익절도 그 몫의 수수료를 돌려받는다', () => {
    const g = withTrait('scalper', { paid: true });
    waiver(g);
    g.run.skill = { R: 1, A1: 1 };
    expect(open(g, { margin: 20_000 }).ok).toBe(true);
    const fee = g.run.positions.FLY.feesPaid;
    to(g, 1.002);
    const cash0 = g.run.cash;
    const r = A(g, { type: 'half', market: 'FLY' });
    expect(r.ok).toBe(true);
    // 반쪽 증거금 1만 + 반쪽 손익(200만 × 0.2%) + 돌려받은 반쪽 수수료, 나올 때 수수료 없음
    expect(g.run.cash - cash0).toBe(10_000 + 4_000 + fee / 2);
    expect(r.amount).toBe(4_000);
  });
});

describe('첫 10거래 무료와 함께', () => {
  it('카드로 수수료가 없는 판도 무료 거래를 하나 쓴다(수는 연 판으로 센다)', () => {
    const g = withTrait('broken_phone');
    waiver(g);
    expect(feeEventLeft(g.run)).toBe(10);
    expect(open(g, { lev: 100 }).ok).toBe(true);
    expect(feeEventLeft(g.run)).toBe(9);
    expect(close(g).ok).toBe(true);
  });
  it('어느 판이든 수수료가 없는 생: 고장 난 폰, 외길 인생', () => {
    expect(traitAllFree(withTrait('broken_phone').run)).toBe(true);
    expect(traitAllFree(withTrait('fly_only').run)).toBe(true);
    for (const id of ['no_seatbelt', 'scalper', 'no_ramen', 'boss_promo', 'beast_heart', 'credit_cut', 'plain']) expect(traitAllFree(withTrait(id).run), id).toBe(false);
    expect(traitAllFree(life(2).run)).toBe(false);
  });
  it('무료 거래를 다 쓴 뒤의 수수료율: 뜯긴 안전벨트는 반, 외길 인생은 종목을 몰라도 0', () => {
    const belt = withTrait('no_seatbelt'), plain = withTrait('plain'), fly = withTrait('fly_only');
    expect(paidFeeRate(belt, 200)).toBeCloseTo(paidFeeRate(plain, 200) / 2, 12);
    expect(paidFeeRate(fly, 200)).toBe(0);
    expect(feeRate(fly, 10, { market: 'FLY' })).toBe(0);
  });
  it('무료 거래로 연 고장 난 폰의 판은 반 익절 뒤에 더 넣어도 수수료가 없다', () => {
    const g = withTrait('broken_phone');
    waiver(g);
    g.run.skill = { R: 1, A1: 1 };
    expect(open(g, { lev: 100, margin: 20_000 }).ok).toBe(true);
    to(g, 1.004);
    expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(true);
    const cash0 = g.run.cash;
    expect(A(g, { type: 'add', market: 'FLY', margin: 10_000 }).ok).toBe(true);
    expect(g.run.cash).toBe(cash0 - 10_000);
    expect(g.run.positions.FLY.feeRate ?? 0).toBe(0);
  });
  it('오소리 특판: 도감 덤으로 깎인 코인 빚 이자에도 1.25배가 붙는다', () => {
    const g = life(2);
    g.run.debts.shark1.rateCap = 0.0072; // 도감 10개의 덤(−10%)
    g.run.traitOffer = ['boss_promo', 'plain'];
    expect(A(g, { type: 'pickTrait', id: 'boss_promo' }).ok).toBe(true);
    expect(g.run.debts.shark1.rateCap).toBeCloseTo(0.009, 12);
  });
});
