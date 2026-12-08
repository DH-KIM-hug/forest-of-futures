// 재미 확장 3단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 6번): 폰 문자함으로 오는 돌발 딜 6종.
// 한 번에 한 통, 60초 뒤 조용히 사라진다. 받아도 거절해도 무시해도 벌은 없다. 시세는 어떤 딜도 건드리지 않는다.
// 돌려막기와 공짜 돈을 막는 장치(한도 영구 반납, 생에 한 번, 쉬는 정산)가 숫자 그대로 지켜지는지 본다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A, settleOnce, tickN, tickOf } from './helpers';
import { balance } from '../../src/engine/data';
import { happyHourLeft } from '../../src/engine/dealFx';
import { levCapNow } from '../../src/engine/futures';
import { DEALS, DEAL_META, dealById, dealLog, dealView, offerDeal } from '../../src/engine/inbox';
import { createGame, stepMut } from '../../src/engine/game';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { PLAIN_TRAIT } from '../../src/engine/liteTraits';
import { interestDue, lenderLimit, netWorth } from '../../src/engine/selectors';
import { forecast, settlementShort } from '../../src/engine/settlement';
import { feeRate } from '../../src/engine/skilltree';
import type { GameState } from '../../src/engine/types';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
const META0 = { ...DEAL_META };
beforeEach(() => { DEAL_META.rollProb = 0; }); // 무작위 딜은 시험이 부를 때만
afterEach(() => { act1(false); Object.assign(DEAL_META, META0); });

/** 라이트의 n 번째 생: 빚 40만(오소리), 손에 10만, FRX 열림. 첫 10거래 무료가 켜져 있다 */
function life(n = 1, seed = 3): GameState {
  act1(true);
  const g = createLiteGame({ seed });
  g.family.generation += n - 1;
  liteAfterLoan(g);
  return g;
}
/** 조용한 정산 세 번을 지난 판(이자를 낼 돈은 넉넉히) */
function grown(o: { cash?: number; seed?: number; paid?: boolean } = {}): GameState {
  const g = life(1, o.seed);
  g.run.cash = 1_000_000;
  settleOnce(g, DEAL_META.quietSettlements);
  g.run.cash = o.cash ?? 100_000;
  if (o.paid ?? true) g.run.stats.freeTradesUsed = 10;
  return g;
}
const px = (g: GameState, m = 'FLY') => g.run.refPrice[m];
const open = (g: GameState, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}) =>
  A(g, { type: 'open', market: o.market ?? 'FLY', dir: o.dir ?? 1, lev: o.lev ?? 200, margin: o.margin ?? 10_000 });
const to = (g: GameState, k: number, m = 'FLY') => tickN(g, 1, { [m]: px(g, m) * k });
const close = (g: GameState, m = 'FLY') => A(g, { type: 'close', market: m });
const waiver = (g: GameState) => expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
const deal = (g: GameState) => g.run.inbox?.deal ?? null;
const yes = (g: GameState) => A(g, { type: 'deal', id: deal(g)!.id, accept: true });
const no = (g: GameState) => A(g, { type: 'deal', id: deal(g)!.id, accept: false });
/** 캐피탈을 만난 적이 있는 살림(소개를 한 번 받았다) */
const metCapital = (g: GameState) => { g.run.stats['borrow.capital'] = 1; };
const metCrow = (g: GameState) => { g.run.stats['borrow.shark2'] = 1; g.run.shark2Open = true; };

describe('딜 여섯 통 (data/deals_lite.json)', () => {
  it('계획서의 여섯 통이 그 순서로 있다', () => {
    expect(DEALS.map((d) => d.id)).toEqual(['credit_trim', 'calm_oath', 'happy_hour', 'raccoon_secret', 'crow_delay', 'high_lev_bet']);
    expect(DEALS.map((d) => d.from)).toEqual(['boss', 'boss', 'frx', 'teller', 'crow', 'collector']);
    expect(DEAL_META).toMatchObject({ quietSettlements: 3, rollProb: 0, gapSettlements: 3, expireSec: 60 });
    expect(META0.rollProb).toBe(0.28);
    for (const d of DEALS) { expect(d.cooldown, d.id).toBeGreaterThanOrEqual(12); expect(d.cooldown, d.id).toBeLessThanOrEqual(15); }
    expect(dealById.high_lev_bet.cooldown).toBe(15);
    expect(DEALS.filter((d) => d.situational).map((d) => d.id)).toEqual(['raccoon_secret', 'crow_delay']);
    expect(DEALS.filter((d) => d.once).map((d) => d.id)).toEqual(['raccoon_secret']);
  });
  it('글: 제목 한 줄, 대사 한두 줄, 단추 둘. 가운데점과 괄호가 없다', () => {
    for (const d of DEALS) {
      expect(d.lines.length, d.id).toBeGreaterThanOrEqual(1);
      expect(d.lines.length, d.id).toBeLessThanOrEqual(2);
      for (const s of [d.title, d.yes, d.no, d.done, ...d.lines, ...(d.win ? [d.win] : []), ...(d.lose ? [d.lose] : [])]) {
        expect(s, d.id).not.toMatch(/[·()（）]/);
        expect(s.length, d.id).toBeGreaterThan(0);
        expect(s.length, `${d.id}: ${s}`).toBeLessThanOrEqual(44);
      }
      expect(d.title.length, d.id).toBeLessThanOrEqual(10);
      expect(d.yes.length, d.id).toBeLessThanOrEqual(5);
      expect(d.no.length, d.id).toBeLessThanOrEqual(5);
    }
  });
});

describe('언제 오는가', () => {
  it('생의 첫 세 번 정산은 조용하다(조건이 맞는 딜이 있어도)', () => {
    DEAL_META.rollProb = 1;
    const g = life();
    g.run.cash = 1_000_000; // 목돈 정리의 조건
    for (let i = 0; i < 3; i++) { expect(deal(g)).toBeNull(); settleOnce(g); expect(g.run.settleNo).toBe(i + 1); }
    // 세 번째 정산이 끝난 자리부터 뽑는다(조건이 맞는 딜 가운데 하나: 목돈 정리 아니면 한 판 내기)
    expect(['credit_trim', 'high_lev_bet']).toContain(deal(g)?.id);
  });
  it('정산마다 28% 로 뽑는다: 0 이면 안 오고 1 이면 온다. 한 번에 한 통', () => {
    const g = grown({ cash: 300_000 });
    settleOnce(g, 4);
    expect(deal(g)).toBeNull();
    DEAL_META.rollProb = 1;
    settleOnce(g);
    expect(deal(g)).not.toBeNull();
    const at = deal(g)!.at;
    expect(offerDeal(g, 'happy_hour')).toBe(false); // 이미 한 통이 와 있다
    expect(deal(g)!.at).toBe(at);
  });
  it('60초가 지나면 조용히 사라진다. 벌은 없다', () => {
    const g = grown({ cash: 300_000 });
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    const before = { cash: g.run.cash, debt: g.run.debts.shark1.principal, limit: lenderLimit(g, 'shark1') };
    expect(deal(g)!.until - deal(g)!.at).toBe(60);
    expect(dealView(g)!.leftSec).toBe(60);
    tickN(g, 59);
    expect(deal(g)?.id).toBe('credit_trim');
    expect(dealView(g)!.leftSec).toBe(1);
    tickN(g, 1);
    expect(deal(g)).toBeNull();
    expect(dealView(g)).toBeNull();
    expect(g.run.inbox!.log!.at(-1)).toMatchObject({ id: 'credit_trim', result: 'expired' });
    // 정산 한 번이 지났다: 이자와 생활비만 나갔다
    expect(g.run.debts.shark1.principal).toBe(before.debt);
    expect(lenderLimit(g, 'shark1')).toBe(before.limit);
    expect(g.run.cash).toBe(before.cash - 4_200);
  });
  it('지난 문자가 끝나면 정산 세 번은 새 문자가 없다', () => {
    const g = grown({ cash: 300_000 });
    DEAL_META.rollProb = 1;
    settleOnce(g);
    const first = deal(g)!.id; // 목돈 정리 아니면 한 판 내기
    expect(no(g).ok).toBe(true);
    expect(deal(g)).toBeNull();
    const ended = g.run.settleNo;
    g.run.cash = 300_000;
    settleOnce(g, 2);
    expect(deal(g)).toBeNull();
    settleOnce(g);
    expect(g.run.settleNo - ended).toBe(3);
    // 같은 딜은 쉬는 중이다: 조건이 맞는 다른 딜이 온다
    expect(deal(g)).not.toBeNull();
    expect(deal(g)!.id).not.toBe(first);
  });
  it('같은 딜은 쉬는 정산이 지나야 다시 온다', () => {
    const g = grown({ cash: 300_000 });
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    expect(no(g).ok).toBe(true);
    const at = g.run.settleNo;
    g.run.cash = 2_000_000;
    settleOnce(g, dealById.credit_trim.cooldown - 1);
    g.run.cash = 300_000;
    expect(offerDeal(g, 'credit_trim')).toBe(false);
    settleOnce(g);
    expect(g.run.settleNo - at).toBe(dealById.credit_trim.cooldown);
    g.run.cash = 300_000;
    expect(offerDeal(g, 'credit_trim')).toBe(true);
  });
  it('정산 시계가 멈춘 동안(장면을 보는 중)에는 문자의 시간도, 해피아워도 멈춘다. 새 문자도 오지 않는다', () => {
    const frozen = (g: GameState, n: number) => { for (let i = 0; i < n; i++) stepMut(g, { type: 'tick', tick: tickOf(g), frozen: true }); };
    const g = grown({ cash: 300_000 });
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    tickN(g, 10);
    frozen(g, 100);
    expect(dealView(g)!.leftSec).toBe(50);
    expect(yes(g).ok).toBe(true);
    frozen(g, 500);
    expect(happyHourLeft(g.run)).toBe(120);
    tickN(g, 20);
    expect(happyHourLeft(g.run)).toBe(100);
    // 멈춘 동안에는 조건이 맞아도 오지 않는다
    const h = grown({ cash: 10_000 });
    metCapital(h);
    frozen(h, 5);
    expect(deal(h)).toBeNull();
    tickN(h, 1);
    expect(deal(h)?.id).toBe('raccoon_secret');
  });
  it('딜을 뽑는 난수는 판의 난수와 따로다(딜이 와도 그 생의 사건 순서는 같다)', () => {
    const a = grown({ cash: 300_000, seed: 11 }), b = grown({ cash: 300_000, seed: 11 });
    DEAL_META.rollProb = 1;
    settleOnce(a, 6);
    DEAL_META.rollProb = 0;
    settleOnce(b, 6);
    expect((a.run.inbox?.log?.length ?? 0) + (deal(a) ? 1 : 0)).toBeGreaterThan(0);
    expect(deal(b)).toBeNull();
    expect(a.run.rng).toBe(b.run.rng);
  });
  it('라이트가 아닌 생에는 오지 않는다', () => {
    DEAL_META.rollProb = 1;
    const g = createGame({ seed: 3 });
    g.run.cash = 5_000_000;
    settleOnce(g, 6);
    expect(g.run.inbox?.deal ?? null).toBeNull();
    expect(offerDeal(g, 'credit_trim')).toBe(false);
  });
  it('없는 딜, 오지 않은 딜은 받을 수 없다', () => {
    const g = grown({ cash: 300_000 });
    expect(A(g, { type: 'deal', id: 'credit_trim', accept: true }).ok).toBe(false);
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    expect(A(g, { type: 'deal', id: 'happy_hour', accept: true }).ok).toBe(false);
    expect(A(g, { type: 'deal', id: 'nope', accept: false }).ok).toBe(false);
    expect(deal(g)?.id).toBe('credit_trim');
  });
});

describe('목돈 정리(credit_trim): 지금 갚고 한도도 반납하면 정산 다섯 번 오소리 이자 면제', () => {
  it('조건: 오소리 빚 10만 이상, 손에 max(15만, 빚의 4할) 이상, 오소리 한도 20만 초과', () => {
    const g = grown({ cash: 159_000 });
    expect(offerDeal(g, 'credit_trim')).toBe(false); // 빚 40만의 4할 = 16만
    g.run.cash = 160_000;
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    const h = grown({ cash: 500_000 });
    h.run.debts.shark1.principal = 90_000;
    expect(offerDeal(h, 'credit_trim')).toBe(false);
    const k = grown({ cash: 500_000 });
    k.run.lenderLimitCut = { shark1: 300_000 }; // 한도 20만: 더 반납할 것이 없다
    expect(offerDeal(k, 'credit_trim')).toBe(false);
  });
  it('돈: 손의 4할을 만 단위로, 10만에서 min(오소리 빚, 한도 − 20만)까지', () => {
    const x = (cash: number, debt = 400_000) => { const g = grown({ cash }); g.run.debts.shark1.principal = debt; return offerDeal(g, 'credit_trim') ? deal(g)!.x : null; };
    expect(x(160_000)).toBe(100_000); // 6만 4천은 아래 끝 10만으로
    expect(x(300_000)).toBe(120_000);
    expect(x(1_000_000)).toBe(300_000); // 위 끝: 한도 50만 − 20만
    expect(x(1_000_000, 150_000)).toBe(150_000); // 위 끝: 오소리 빚
  });
  it('받으면 그 돈을 갚고, 그만큼 한도가 영영 준다(갚고 다시 빌릴 수 없다). 정산 다섯 번 오소리 이자가 0', () => {
    const g = grown({ cash: 300_000 });
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    const v = dealView(g)!;
    expect(v).toMatchObject({ id: 'credit_trim', from: 'boss', fromName: '오소리 대부', title: '목돈 정리', yes: '갚는다', no: '됐어요', ok: true });
    expect(v.lines).toEqual(['지금 120,000 갚고, 한도도 120,000 반납해.', '그럼 정산 다섯 번은 이자 안 받는다.']);
    const room = lenderLimit(g, 'shark1') - g.run.debts.shark1.principal;
    const nw = netWorth(g.run);
    expect(yes(g).ok).toBe(true);
    expect(deal(g)).toBeNull();
    expect(g.run.cash).toBe(180_000);
    expect(g.run.debts.shark1.principal).toBe(280_000);
    expect(lenderLimit(g, 'shark1')).toBe(380_000);
    expect(lenderLimit(g, 'shark1') - g.run.debts.shark1.principal).toBe(room); // 빌릴 수 있는 돈은 그대로다
    expect(netWorth(g.run)).toBe(nw);
    expect(g.run.inbox!.log!.at(-1)).toMatchObject({ id: 'credit_trim', result: 'yes', x: 120_000 });
    for (let i = 0; i < 5; i++) {
      expect(interestDue(g, 'shark1'), `정산 ${i + 1}`).toBe(0);
      const cash = g.run.cash;
      settleOnce(g);
      expect(g.run.cash).toBe(cash - 1_000); // 생활비만
    }
    expect(interestDue(g, 'shark1')).toBe(280_000 * 0.008);
    // 한도는 돌아오지 않는다
    expect(lenderLimit(g, 'shark1')).toBe(380_000);
  });
  it('면제는 오소리 이자만이다(캐피탈, 까마귀는 그대로 낸다)', () => {
    const g = grown({ cash: 300_000 });
    g.run.debts.capital.principal = 100_000;
    g.run.debts.shark2.principal = 50_000;
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    expect(yes(g).ok).toBe(true);
    expect(interestDue(g, 'shark1')).toBe(0);
    expect(interestDue(g, 'capital')).toBe(1_500);
    expect(interestDue(g, 'shark2')).toBe(4_000);
  });
  it('온 뒤에 돈을 써 버렸으면 받을 수 없다(문자는 남는다)', () => {
    const g = grown({ cash: 300_000 });
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    g.run.cash = 50_000;
    expect(dealView(g)).toMatchObject({ ok: false });
    expect(yes(g)).toMatchObject({ ok: false, code: 'cash' });
    expect(deal(g)?.id).toBe('credit_trim');
    expect(g.run.debts.shark1.principal).toBe(400_000);
  });
});

describe('얌전히 살기(calm_oath): 정산 세 번 50배까지만, 그동안 오소리 이자 절반', () => {
  const after100 = (): GameState => {
    const g = grown();
    waiver(g);
    expect(open(g, { lev: 100 }).ok).toBe(true);
    to(g, 1);
    expect(close(g).ok).toBe(true);
    return g;
  };
  it('조건: 오소리 빚이 있고, 지난 세 판 안에 100배 넘는 판이 있다', () => {
    const g = grown();
    waiver(g);
    expect(offerDeal(g, 'calm_oath')).toBe(false); // 거래가 없다
    for (let i = 0; i < 2; i++) { expect(open(g, { lev: 50 }).ok).toBe(true); to(g, 1); expect(close(g).ok).toBe(true); }
    expect(offerDeal(g, 'calm_oath')).toBe(false);
    expect(open(g, { lev: 100 }).ok).toBe(true); to(g, 1); expect(close(g).ok).toBe(true);
    const h = structuredClone(g);
    expect(offerDeal(h, 'calm_oath')).toBe(true);
    // 그 뒤로 얌전한 판이 셋 이어지면 조건에서 빠진다
    for (let i = 0; i < 3; i++) { expect(open(g, { lev: 10 }).ok).toBe(true); to(g, 1); expect(close(g).ok).toBe(true); }
    expect(offerDeal(g, 'calm_oath')).toBe(false);
    const k = after100();
    k.run.debts.shark1.principal = 0;
    expect(offerDeal(k, 'calm_oath')).toBe(false);
  });
  it('받으면 정산 세 번 동안 50배 위로는 못 열고, 그동안 오소리 이자가 절반이다. 지나면 돌아온다', () => {
    const g = after100();
    expect(offerDeal(g, 'calm_oath')).toBe(true);
    expect(levCapNow(g.run)).toBe(200);
    expect(yes(g).ok).toBe(true);
    expect(g.run.levCapOverride).toEqual({ cap: 50, settlesLeft: 3 });
    expect(levCapNow(g.run)).toBe(50);
    expect(open(g, { lev: 100 })).toMatchObject({ ok: false, code: 'cap' });
    expect(open(g, { lev: 50 }).ok).toBe(true);
    expect(close(g).ok).toBe(true);
    for (let i = 0; i < 3; i++) {
      expect(levCapNow(g.run), `정산 ${i + 1}`).toBe(50);
      expect(interestDue(g, 'shark1')).toBe(1_600);
      settleOnce(g);
    }
    expect(g.run.levCapOverride ?? null).toBeNull();
    expect(levCapNow(g.run)).toBe(200);
    expect(interestDue(g, 'shark1')).toBe(3_200);
    expect(open(g, { lev: 200 }).ok).toBe(true);
  });
  it('약속하기 전에 들고 있던 100배 판은 그대로지만, 더 얹을 수는 없다', () => {
    const g = after100();
    expect(open(g, { lev: 100 }).ok).toBe(true);
    expect(offerDeal(g, 'calm_oath')).toBe(true);
    expect(yes(g).ok).toBe(true);
    expect(g.run.positions.FLY.lev).toBe(100);
    expect(A(g, { type: 'add', market: 'FLY', margin: 5_000 })).toMatchObject({ ok: false, code: 'cap' });
    expect(open(g, { lev: 100, margin: 5_000 })).toMatchObject({ ok: false, code: 'cap' });
    expect(close(g).ok).toBe(true);
  });
  it('고장 난 폰(50배 아래가 안 눌리는 생)에는 오지 않는다', () => {
    const g = life(2);
    g.run.traitOffer = ['broken_phone', 'scalper', PLAIN_TRAIT];
    expect(A(g, { type: 'pickTrait', id: 'broken_phone' }).ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, 3);
    waiver(g);
    expect(open(g, { lev: 100 }).ok).toBe(true); to(g, 1); expect(close(g).ok).toBe(true);
    expect(offerDeal(g, 'calm_oath')).toBe(false);
  });
});

describe('번개 해피아워(happy_hour): 받은 때부터 2분, 여는 판마다 수수료 0', () => {
  it('조건: 첫 10거래 무료를 다 쓴 뒤', () => {
    const g = grown({ paid: false });
    expect(offerDeal(g, 'happy_hour')).toBe(false);
    g.run.stats.freeTradesUsed = 10;
    expect(offerDeal(g, 'happy_hour')).toBe(true);
  });
  it('받으면 120초 동안 여는 판은 들어갈 때도 나올 때도 수수료가 없다. 지나면 원래대로', () => {
    const g = grown();
    waiver(g);
    const paid = feeRate(g, 200, { market: 'FLY' });
    expect(paid).toBeGreaterThan(0);
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    expect(dealView(g)!.lines).toEqual(['지금부터 2분, 여는 판마다 수수료 0.']);
    expect(yes(g).ok).toBe(true);
    expect(happyHourLeft(g.run)).toBe(120);
    expect(feeRate(g, 200, { market: 'FLY' })).toBe(0);
    const cash = g.run.cash;
    expect(open(g, { lev: 200, margin: 10_000 }).ok).toBe(true);
    expect(g.run.cash).toBe(cash - 10_000); // 들어갈 때 수수료 없음
    expect(g.run.positions.FLY.feesPaid).toBe(0);
    tickN(g, 119);
    expect(happyHourLeft(g.run)).toBe(1);
    expect(feeRate(g, 200, { market: 'FLY' })).toBe(0);
    tickN(g, 1);
    expect(happyHourLeft(g.run)).toBe(0);
    expect(feeRate(g, 200, { market: 'FLY' })).toBe(paid);
    // 해피아워에 연 판은 끝난 뒤에 닫아도 나올 때 수수료가 없다
    const before = g.run.cash;
    expect(close(g).ok).toBe(true);
    expect(g.run.cash).toBe(before + 10_000);
    // 끝난 뒤에 여는 판은 낸다
    const c2 = g.run.cash;
    expect(open(g, { lev: 200, margin: 10_000 }).ok).toBe(true);
    expect(g.run.cash).toBeLessThan(c2 - 10_000);
  });
  it('어차피 다 무료인 생(외길 인생)에는 오지 않는다. 해피아워 중에도 다시 오지 않는다', () => {
    const g = life(2);
    g.run.traitOffer = ['fly_only', 'scalper', PLAIN_TRAIT];
    expect(A(g, { type: 'pickTrait', id: 'fly_only' }).ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, 3);
    g.run.stats.freeTradesUsed = 10;
    expect(offerDeal(g, 'happy_hour')).toBe(false);
    const h = grown();
    expect(offerDeal(h, 'happy_hour')).toBe(true);
    expect(yes(h).ok).toBe(true);
    h.run.inbox!.seen = {}; h.run.inbox!.lastEnd = -99;
    expect(offerDeal(h, 'happy_hour')).toBe(false);
  });
});

describe('쉿(raccoon_secret): 시드가 말랐을 때 창구 너구리가 한도 밖으로 10만', () => {
  it('조건이 맞는 순간 바로 온다(정산 추첨을 기다리지 않는다): 손과 건 돈을 더해 3만 아래, 캐피탈을 만난 뒤', () => {
    const g = grown({ cash: 29_999 });
    tickN(g, 1);
    expect(deal(g)).toBeNull(); // 캐피탈을 모른다
    metCapital(g);
    tickN(g, 1);
    expect(deal(g)?.id).toBe('raccoon_secret');
    // 건 돈이 있으면 시드가 마른 것이 아니다
    const h = grown({ cash: 100_000 });
    metCapital(h);
    waiver(h);
    expect(open(h, { lev: 10, margin: 80_000 }).ok).toBe(true);
    expect(h.run.cash).toBeLessThan(30_000);
    tickN(h, 2);
    expect(deal(h)).toBeNull();
  });
  it('받으면 손에 10만, 캐피탈 빚도 10만(한도를 넘겨서). 정산 세 번 캐피탈 이자가 두 배', () => {
    const g = grown({ cash: 10_000 });
    metCapital(g);
    g.run.debts.capital.principal = lenderLimit(g, 'capital'); // 한도까지 찬 살림
    const debt = g.run.debts.capital.principal;
    tickN(g, 1);
    expect(dealView(g)).toMatchObject({ id: 'raccoon_secret', from: 'teller', fromName: '창구 너구리', title: '쉿' });
    expect(dealView(g)!.lines[0]).toBe('지점장님 자리 비우셨어요. 한도 넘겨서 100,000 빼 드릴까요?');
    const nw = netWorth(g.run);
    expect(yes(g).ok).toBe(true);
    expect(g.run.cash).toBe(110_000);
    expect(g.run.debts.capital.principal).toBe(debt + 100_000);
    expect(g.run.debts.capital.principal).toBeGreaterThan(lenderLimit(g, 'capital'));
    expect(netWorth(g.run)).toBe(nw);
    const base = Math.ceil((debt + 100_000) * 0.015);
    for (let i = 0; i < 3; i++) { expect(interestDue(g, 'capital')).toBe(base * 2); g.run.cash = 200_000; settleOnce(g); }
    expect(interestDue(g, 'capital')).toBe(base);
    expect(interestDue(g, 'shark1')).toBe(3_200); // 오소리는 그대로
  });
  it('생에 한 번뿐이다(거절해도, 놓쳐도)', () => {
    const g = grown({ cash: 10_000 });
    metCapital(g);
    tickN(g, 1);
    expect(no(g).ok).toBe(true);
    g.run.cash = 500_000;
    settleOnce(g, 20);
    g.run.cash = 10_000;
    tickN(g, 3);
    expect(deal(g)?.id ?? null).not.toBe('raccoon_secret');
    expect(offerDeal(g, 'raccoon_secret')).toBe(false);
  });
});

describe('시간 장사(crow_delay): 정산을 못 낼 때 수고비 5,000 으로 정산 한 번 건너뛰기', () => {
  /** 이자가 5,000 을 넘는 살림(까마귀 빚 5만 = 4,000) */
  const heavy = (cash: number): GameState => { const g = grown({ cash }); g.run.debts.shark2.principal = 50_000; return g; };
  it('조건이 맞는 순간 바로 온다: 다음 정산을 못 내고, 손에 5,000 이상', () => {
    const g = heavy(8_000);
    expect(forecast(g).interest + forecast(g).living).toBe(8_200);
    expect(settlementShort(g)).toBe(true);
    tickN(g, 1);
    expect(deal(g)?.id).toBe('crow_delay');
    const h = heavy(4_999);
    tickN(h, 1);
    expect(deal(h)).toBeNull();
    const k = heavy(9_000); // 낼 수 있다
    tickN(k, 1);
    expect(deal(k)).toBeNull();
  });
  it('받으면 5,000 을 내고 다음 정산이 60초 미뤄진다', () => {
    const g = heavy(8_000);
    tickN(g, 1);
    const left = g.run.settleIn, no0 = g.run.settleNo;
    expect(dealView(g)!.lines).toEqual(['수고비 5,000 내면 이번 정산은 한 번 건너뛰어 주지.']);
    expect(yes(g).ok).toBe(true);
    expect(g.run.cash).toBe(3_000);
    expect(g.run.settleIn).toBe(left + 60);
    tickN(g, left);
    expect(g.run.settleNo).toBe(no0); // 원래 종이 칠 때 치지 않았다
    expect(g.run.over).toBe(false);
  });
  it('까마귀를 만나기 전에는 모르는 번호로 온다. 만난 뒤에는 까마귀 사장', () => {
    const g = grown({ cash: 8_000 });
    g.run.debts.shark1.principal = 900_000; // 오소리 이자 7,200
    tickN(g, 1);
    expect(dealView(g)).toMatchObject({ id: 'crow_delay', from: 'unknown', fromName: '모르는 번호' });
    const h = heavy(8_000);
    metCrow(h);
    tickN(h, 1);
    expect(dealView(h)).toMatchObject({ id: 'crow_delay', from: 'crow', fromName: '까마귀 사장', title: '시간 장사' });
  });
  it('온 뒤에 5,000 이 없어졌으면 받을 수 없다', () => {
    const g = heavy(8_000);
    tickN(g, 1);
    g.run.cash = 4_000;
    expect(dealView(g)).toMatchObject({ ok: false });
    expect(yes(g)).toMatchObject({ ok: false, code: 'cash' });
    expect(g.run.cash).toBe(4_000);
  });
});

describe('한 판 내기(high_lev_bet): 다음 판에 3만 이상을 100배 넘게 걸어, +50% 넘겨 따고 나오면 빚 25,000 탕감', () => {
  const bet = (): GameState => {
    const g = grown();
    waiver(g);
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    expect(yes(g).ok).toBe(true);
    expect(g.run.inbox!.bet).toBeTruthy();
    return g;
  };
  it('조건: 총 빚 10만 이상, 손에 3만 이상', () => {
    const g = grown({ cash: 29_000 });
    expect(offerDeal(g, 'high_lev_bet')).toBe(false);
    g.run.cash = 30_000;
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    const h = grown();
    h.run.debts.shark1.principal = 90_000;
    expect(offerDeal(h, 'high_lev_bet')).toBe(false);
    h.run.debts.capital.principal = 10_000;
    expect(offerDeal(h, 'high_lev_bet')).toBe(true);
  });
  it('성공: 100배 넘게 걸어 수수료를 내고도 +50% 넘게 따고 나왔다. 오소리 빚 25,000 이 지워진다', () => {
    const g = bet();
    expect(open(g, { lev: 100, margin: 30_000 }).ok).toBe(true);
    to(g, 1.006); // 100배에 +0.6% = +60%
    const cash = g.run.cash;
    expect(close(g).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(375_000);
    expect(g.run.cash).toBeGreaterThan(cash + 15_000);
    expect(g.run.inbox!.bet ?? null).toBeNull();
    expect(g.run.inbox!.log!.at(-1)).toMatchObject({ id: 'high_lev_bet', result: 'win', x: 25_000 });
    expect(interestDue(g, 'shark1')).toBe(3_000);
  });
  it('실패: 배율이 모자라거나, 건 돈이 3만에 못 미치거나, +50% 에 못 미치거나, 청산당했다. 정산 두 번 이자가 1.5배', () => {
    for (const how of ['lowlev', 'thin', 'small', 'liq'] as const) {
      const g = bet();
      g.run.debts.capital.principal = 100_000;
      expect(open(g, { lev: how === 'lowlev' ? 50 : 100, margin: how === 'thin' ? 10_000 : 30_000 }).ok, how).toBe(true);
      if (how === 'liq') { to(g, 0.98); expect(g.run.positions.FLY, how).toBeUndefined(); }
      else { to(g, how === 'lowlev' ? 1.02 : how === 'thin' ? 1.006 : 1.003); expect(close(g).ok).toBe(true); }
      expect(g.run.debts.shark1.principal, how).toBe(400_000);
      expect(g.run.inbox!.log!.at(-1), how).toMatchObject({ id: 'high_lev_bet', result: 'lose' });
      expect(g.run.inbox!.bet ?? null).toBeNull();
      for (let i = 0; i < 2; i++) {
        expect(interestDue(g, 'shark1'), how).toBe(4_800);
        expect(interestDue(g, 'capital'), how).toBe(2_250);
        settleOnce(g);
      }
      expect(interestDue(g, 'shark1'), how).toBe(3_200);
      expect(interestDue(g, 'capital'), how).toBe(1_500);
    }
  });
  it('받기 전에 들고 있던 판은 내기가 아니다. 그다음에 여는 판이 내기다', () => {
    const g = grown();
    waiver(g);
    expect(open(g, { market: 'DTC', lev: 10, margin: 10_000 }).ok).toBe(true);
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    expect(yes(g).ok).toBe(true);
    tickN(g, 1);
    expect(close(g, 'DTC').ok).toBe(true);
    expect(g.run.inbox!.bet).toBeTruthy(); // 아직 살아 있다
    expect(open(g, { lev: 200, margin: 30_000 }).ok).toBe(true);
    to(g, 1.004); // 200배에 +0.4% = +80%
    expect(close(g).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(375_000);
  });
  it('오소리 빚이 모자라면 남은 탕감은 캐피탈, 까마귀 순으로 간다', () => {
    const g = grown();
    waiver(g);
    g.run.debts.shark1.principal = 10_000;
    g.run.debts.capital.principal = 95_000;
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    expect(yes(g).ok).toBe(true);
    expect(open(g, { lev: 100, margin: 30_000 }).ok).toBe(true);
    to(g, 1.006);
    expect(close(g).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(0);
    expect(g.run.debts.capital.principal).toBe(80_000);
  });
  it('약속(얌전히 살기)으로 50배에 묶인 동안에는 오지 않는다. 내기 중에도 다시 오지 않는다', () => {
    const g = grown();
    waiver(g);
    g.run.levCapOverride = { cap: 50, settlesLeft: 2 };
    expect(offerDeal(g, 'high_lev_bet')).toBe(false);
    const h = bet();
    h.run.inbox!.seen = {}; h.run.inbox!.lastEnd = -99;
    expect(offerDeal(h, 'high_lev_bet')).toBe(false);
  });
});

describe('전광판 검증과 저장', () => {
  it('어느 딜도 받는 순간 순자산을 올리지 않는다(내기의 탕감은 판을 이긴 뒤에만)', () => {
    const cases: [string, (g: GameState) => void][] = [
      ['credit_trim', (g) => { g.run.cash = 300_000; }],
      ['calm_oath', (g) => { waiver(g); open(g, { lev: 100 }); to(g, 1); close(g); }],
      ['happy_hour', () => {}],
      ['raccoon_secret', (g) => { metCapital(g); g.run.cash = 10_000; }],
      ['crow_delay', (g) => { g.run.debts.shark2.principal = 50_000; g.run.cash = 8_000; }],
      ['high_lev_bet', () => {}],
    ];
    for (const [id, prep] of cases) {
      const g = grown();
      prep(g);
      if (!deal(g)) expect(offerDeal(g, id), id).toBe(true);
      expect(deal(g)!.id, id).toBe(id);
      const nw = netWorth(g.run);
      expect(yes(g).ok, id).toBe(true);
      expect(netWorth(g.run), id).toBeLessThanOrEqual(nw);
    }
  });
  it('문자함이 없던 옛 저장도 그대로 돈다', () => {
    const g = grown({ cash: 300_000 });
    delete g.run.inbox; delete g.run.lenderLimitCut; delete g.run.levCapOverride; delete g.run.feeFreeUntilTick;
    expect(dealView(g)).toBeNull();
    expect(happyHourLeft(g.run)).toBe(0);
    expect(levCapNow(g.run)).toBe(50);
    expect(interestDue(g, 'shark1')).toBe(3_200);
    settleOnce(g, 2);
    expect(g.run.over).toBe(false);
    expect(offerDeal(g, 'credit_trim')).toBe(true);
  });
});

describe('문자함이 읽은 자리와 지난 문자', () => {
  it('새 문자는 안 읽은 것이다. 읽으면 그 문자만 읽은 것이 되고, 다음 문자는 다시 안 읽은 것이다', () => {
    const g = grown({ cash: 400_000 });
    expect(A(g, { type: 'inboxRead', what: 'deal' }).ok).toBe(false); // 온 문자가 없다
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    expect(dealView(g)!.unread).toBe(true);
    const rng = g.run.rng, cash = g.run.cash;
    expect(A(g, { type: 'inboxRead', what: 'deal' }).ok).toBe(true);
    expect(dealView(g)!.unread).toBe(false);
    expect(g.run.rng).toBe(rng);
    expect(g.run.cash).toBe(cash);
    expect(deal(g)!.until).toBeGreaterThan(g.run.tick); // 읽어도 시계는 그대로 간다
    no(g);
    settleOnce(g, DEAL_META.gapSettlements);
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    expect(dealView(g)!.unread).toBe(true);
  });
  it('지난 문자는 끝난 차례대로 남는다: 받은 것, 거절한 것, 지나간 것, 내기의 끝', () => {
    const g = grown({ cash: 400_000 });
    expect(dealLog(g)).toEqual([]);
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    yes(g);
    expect(dealLog(g)).toEqual([{ id: 'happy_hour', from: 'frx', fromName: 'FRX 숲거래소', title: '번개 해피아워', result: 'yes', text: dealById.happy_hour.done }]);
    settleOnce(g, DEAL_META.gapSettlements);
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    no(g);
    expect(dealLog(g).at(-1)).toMatchObject({ id: 'credit_trim', result: 'no', text: '' });
    settleOnce(g, DEAL_META.gapSettlements);
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    tickN(g, DEAL_META.expireSec);
    expect(dealLog(g).at(-1)).toMatchObject({ id: 'high_lev_bet', result: 'expired', text: '' });
    expect(dealLog(g).map((l) => l.id)).toEqual(['happy_hour', 'credit_trim', 'high_lev_bet']);
  });
  it('내기의 끝은 돈이 들어간 한 줄로 남는다', () => {
    const g = grown({ cash: 400_000 });
    waiver(g);
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    yes(g);
    expect(open(g, { lev: 100, margin: 30_000 }).ok).toBe(true);
    to(g, 1.02);
    expect(close(g).ok).toBe(true);
    expect(dealLog(g).at(-1)).toMatchObject({ id: 'high_lev_bet', result: 'win', fromName: '추심원', text: '내기 성공. 빚 25,000 지움.' });
  });
});
