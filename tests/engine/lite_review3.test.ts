// 재미 확장 3단계(폰 문자함, 리딩방)를 새 눈으로 검토해 찾은 결함을 고친 자리(2026-12-08).
// 규칙의 본문은 tests/engine/lite_deals.test.ts, tests/engine/lite_leadroom.test.ts. 여기는 그 틈만 본다.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { A, flatBars, kitOn, settleOnce, tickN } from './helpers';
import { happyHourLeft } from '../../src/engine/dealFx';
import { DEAL_META, dealById, dealView, offerDeal } from '../../src/engine/inbox';
import { LEAD, issuePick, leadState, leadView, vipOffer } from '../../src/engine/leadroom';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { catchUp } from '../../src/engine/offline';
import type { GameState } from '../../src/engine/types';

const META0 = { ...DEAL_META };
const VIP0 = { ...LEAD.vip };
beforeEach(() => { DEAL_META.rollProb = 0; });
afterEach(() => { Object.assign(DEAL_META, META0); Object.assign(LEAD.vip, VIP0); });

/** 라이트의 첫 생: 빚 40만, 손에 10만. 확인서에 도장을 찍어 200배까지 */
function life(seed = 3): GameState {
  const g = createLiteGame({ seed });
  liteAfterLoan(g);
  expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
  return g;
}
const px = (g: GameState, m = 'FLY') => g.run.refPrice[m];
const open = (g: GameState, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}) =>
  A(g, { type: 'open', market: o.market ?? 'FLY', dir: o.dir ?? 1, lev: o.lev ?? 10, margin: o.margin ?? 10_000 });
const to = (g: GameState, k: number, m = 'FLY') => tickN(g, 1, { [m]: px(g, m) * k });
const close = (g: GameState, m = 'FLY') => A(g, { type: 'close', market: m });
const lead = (g: GameState, op: 'vip' | 'pay' | 'dash' | 'refund') => A(g, { type: 'leadroom', op });
const room = (g: GameState) => g.run.leadroom!;
const said = (g: GameState, key: keyof typeof LEAD.lines) => room(g).log.some((l) => (LEAD.lines[key] as string[]).includes(l.text));

/** 리딩방에 초대받은 판(길잡이가 아닌 판 네 개를 닫았다) */
function joined(o: { seed?: number; cash?: number } = {}): GameState {
  const g = life(o.seed);
  for (let i = 0; i < 4; i++) { expect(open(g).ok).toBe(true); to(g, 1); expect(close(g).ok).toBe(true); to(g, 1); }
  tickN(g, 1);
  expect(g.run.leadroom).toBeTruthy();
  g.run.cash = o.cash ?? 100_000;
  g.run.stats.freeTradesUsed = 10;
  return g;
}
/** 특약 제안이 나오는 때까지(초대 뒤 정산 두 번) */
function vipReady(o: { cash?: number; seed?: number } = {}): GameState {
  const g = joined(o);
  g.run.cash = 1_000_000;
  settleOnce(g, LEAD.vip.firstAfter);
  g.run.cash = o.cash ?? 300_000;
  room(g).pick = null;
  return g;
}
/** 특약을 사고 그 픽을 따라 탄 판 */
function vipRide(o: { cash?: number; margin?: number } = {}): { g: GameState; dir: 1 | -1; market: string; other: string } {
  const g = vipReady(o);
  expect(lead(g, 'vip').ok).toBe(true);
  const p = room(g).pick!;
  expect(open(g, { market: p.market, dir: p.dir, lev: 100, margin: o.margin ?? 20_000 }).ok).toBe(true);
  expect(g.run.positions[p.market].leadroom?.vip).toBe(true);
  return { g, dir: p.dir, market: p.market, other: p.market === 'FLY' ? 'DTC' : 'FLY' };
}
/** 조용한 정산 세 번을 지난 판(문자가 올 수 있다) */
function grown(cash = 100_000): GameState {
  const g = life();
  g.run.cash = 1_000_000;
  settleOnce(g, DEAL_META.quietSettlements);
  g.run.cash = cash;
  g.run.stats.freeTradesUsed = 10;
  return g;
}
/** 한 판 내기를 받은 판 */
function bet(): GameState {
  const g = grown();
  expect(offerDeal(g, 'high_lev_bet')).toBe(true);
  expect(A(g, { type: 'deal', id: 'high_lev_bet', accept: true }).ok).toBe(true);
  return g;
}

describe('자리를 비운 사이(offline.ts catchUp): 정산 시계가 멈추면 문자와 방의 시계도 멈춘다', () => {
  it('60초 넘게 비웠다 돌아와도 문자, 해피아워, 픽, 다음 픽까지의 남은 시간이 그대로다', () => {
    const g = joined();
    const run = g.run;
    room(g).pick = null;
    const k = issuePick(g, { market: 'FLY', dir: 1, lev: 50 })!;
    run.inbox = { rng: 7, deal: { id: 'high_lev_bet', at: run.tick, until: run.tick + 60, x: 25_000 } };
    run.feeFreeUntilTick = run.tick + 120;
    const read = () => ({
      deal: dealView(g)!.leftSec, happy: happyHourLeft(run), pick: leadView(g)!.pick!.leftSec,
      next: room(g).nextPickAt - run.tick, settleIn: run.settleIn, settleNo: run.settleNo,
    });
    const before = read(), tick0 = run.tick;
    catchUp(g, flatBars(g, 3), 180);
    expect(run.tick).toBe(tick0 + 180);
    expect(read()).toEqual(before);
    tickN(g, 1);
    expect(run.inbox!.deal?.id).toBe('high_lev_bet');
    expect(room(g).pick?.id).toBe(k.id);
    expect(happyHourLeft(run)).toBe(before.happy - 1);
  });

  it('이미 끝난 해피아워는 돌아와도 되살아나지 않는다', () => {
    const g = joined();
    g.run.feeFreeUntilTick = g.run.tick - 5;
    catchUp(g, flatBars(g, 3), 180);
    expect(happyHourLeft(g.run)).toBe(0);
  });
});

describe('리딩방: 특약 한 판과 삐짐', () => {
  it('특약 판을 든 동안에는 대표가 삐지지 않는다. 그 판이 끝나면 삐지고, 삐진 동안에도 각서의 환불 요청은 받는다', () => {
    const { g, dir, market, other } = vipRide();
    const r = room(g);
    r.fadeWins = LEAD.fade.sulkWins - 1;
    issuePick(g, { market: other, dir: 1, lev: 50 });
    expect(open(g, { market: other, dir: -1, lev: 10 }).ok).toBe(true);
    to(g, 0.98, other);
    expect(close(g, other).ok).toBe(true);
    expect(r.fadeWins).toBe(LEAD.fade.sulkWins);
    expect(leadState(r)).toBe('open'); // 특약 판이 아직 돈다
    expect(g.run.positions[market]).toBeTruthy();
    to(g, dir === 1 ? 0.97 : 1.03, market); // 특약 판이 청산당한다
    expect(g.run.positions[market]).toBeUndefined();
    expect(r.claim).toBeTruthy();
    tickN(g, 1);
    expect(leadState(r)).toBe('sulk');
    expect(said(g, 'sulk')).toBe(true);
    expect(leadView(g)!.claim).toBeTruthy();
    expect(lead(g, 'refund').ok).toBe(true);
    expect(r.claim ?? null).toBeNull();
  });

  it('사 놓고 아직 안 탄 특약 픽은 삐짐이 지우지 않는다. 그 픽이 지나간 뒤에 삐진다', () => {
    const g = vipReady();
    const r = room(g);
    r.fadeWins = LEAD.fade.sulkWins - 1;
    issuePick(g, { market: 'DTC', dir: 1, lev: 50 });
    expect(open(g, { market: 'DTC', dir: -1, lev: 10 }).ok).toBe(true);
    r.pick = null; // 그 픽은 지나갔다
    expect(lead(g, 'vip').ok).toBe(true);
    const vip = room(g).pick!;
    expect(vip.vip).toBe(true);
    to(g, 0.98, 'DTC');
    expect(close(g, 'DTC').ok).toBe(true);
    expect(room(g).pick?.id).toBe(vip.id);
    expect(leadState(r)).toBe('open');
    expect(leadView(g)!.pick?.vip).toBe(true);
    tickN(g, LEAD.vip.validSec + 1);
    expect(said(g, 'vipGone')).toBe(true);
    expect(leadState(r)).toBe('sulk');
  });

  it('쫓겨난 방에는 삐짐이 풀렸다는 말이 올라오지 않는다', () => {
    const g = vipReady();
    const r = room(g);
    r.sulkUntil = g.run.settleNo + LEAD.fade.sulkSettles;
    r.bill = { amount: 5_000, at: g.run.settleNo };
    expect(lead(g, 'dash').ok).toBe(true);
    expect(leadState(r)).toBe('banned');
    g.run.cash = 1_000_000;
    settleOnce(g, LEAD.fade.sulkSettles);
    tickN(g, 1);
    expect(leadState(r)).toBe('banned');
    expect(said(g, 'sulkEnd')).toBe(false);
  });
});

describe('리딩방: 특약 픽이 나오는 종목과 다시 권하는 때', () => {
  it('특약 픽도 날다람쥐코인뿐이다(U-88). 날다람쥐코인을 들고 있는 동안에는 특약을 팔지 않는다. 다른 코인을 든 것은 상관없다', () => {
    const g = vipReady({ cash: 2_000_000 });
    const r = room(g);
    expect(open(g, { market: 'DTC' }).ok).toBe(true);
    for (let i = 0; i < 12; i++) {
      r.vipAt = 0; r.pick = null;
      expect(lead(g, 'vip').ok).toBe(true);
      expect(r.pick!.market, `${i}`).toBe('FLY');
    }
    r.vipAt = 0; r.pick = null;
    expect(open(g, { market: 'FLY' }).ok).toBe(true);
    const cash = g.run.cash;
    expect(vipOffer(g)).toBeNull();
    expect(lead(g, 'vip').ok).toBe(false);
    expect(g.run.cash).toBe(cash);
  });

  it('특약 한 판이 도는 중에 다른 판이 청산당해도 특약을 다시 권하지 않는다. 그 판이 끝나면 쉬는 정산을 지킨다', () => {
    const { g, market, other } = vipRide();
    const r = room(g);
    expect(open(g, { market: other, lev: 100 }).ok).toBe(true);
    to(g, 0.97, other);
    expect(g.run.positions[other]).toBeUndefined();
    expect(r.vipTempt ?? false).toBe(false);
    expect(close(g, market).ok).toBe(true);
    expect(r.vipAt).toBe(g.run.settleNo + LEAD.vip.cooldown);
    r.bill = null;
    tickN(g, LEAD.vip.validSec + 2);
    expect(g.run.settleNo).toBeLessThan(r.vipAt!);
    expect(vipOffer(g)).toBeNull();
  });

  it('방이 터졌다 다시 열려도 지난 기수의 권유는 남지 않는다', () => {
    const g = vipReady();
    const r = room(g);
    r.vipTempt = true;
    r.blownUntil = g.run.settleNo;
    tickN(g, 1);
    expect(leadState(r)).toBe('open');
    expect(r.gen).toBe(2);
    expect(vipOffer(g)).toBeNull();
  });

  it('반 익절로 나눠 닫아도 성공 보수는 그 판에서 번 돈 전부에 붙는다', () => {
    const bill = (half: boolean): number => {
      const { g, dir, market } = vipRide({ margin: 40_000 });
      g.run.skill = { ...(g.run.skill ?? {}), A1: 1 };
      kitOn(g); // 반 익절은 완납 선물(U-90)
      to(g, dir === 1 ? 1.02 : 0.98, market);
      if (half) expect(A(g, { type: 'half', market }).ok).toBe(true);
      expect(close(g, market).ok).toBe(true);
      return room(g).bill!.amount;
    };
    const whole = bill(false), split = bill(true);
    expect(whole).toBeGreaterThan(5_000);
    expect(Math.abs(whole - split)).toBeLessThanOrEqual(1);
  });
});

describe('한 판 내기: 걸어야 내기다', () => {
  it('3만 이상을 걸어야 이긴다. 작은 판으로는 따고 나와도 탕감이 없다', () => {
    const d = dealById.high_lev_bet;
    expect(d.p.minBet).toBe(30_000);
    expect(d.lines[0]).toContain('3만');
    const g = bet();
    expect(open(g, { lev: 100, margin: 10_000 }).ok).toBe(true);
    to(g, 1.006);
    expect(close(g).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(400_000);
    expect(g.run.inbox!.log!.at(-1)).toMatchObject({ id: 'high_lev_bet', result: 'lose' });
  });

  it('3만을 걸고 반 익절로 줄여 나와도, 처음 건 돈으로 가린다', () => {
    const g = bet();
    g.run.skill = { ...(g.run.skill ?? {}), A1: 1 };
    kitOn(g); // 반 익절은 완납 선물(U-90)
    expect(open(g, { lev: 100, margin: 30_000 }).ok).toBe(true);
    to(g, 1.008);
    expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(true);
    expect(close(g).ok).toBe(true);
    expect(g.run.debts.shark1.principal).toBe(375_000);
  });

  it('내기가 걸린 동안에는 얌전히 살기(배율 상한 50배)가 오지 않는다', () => {
    const g = grown();
    expect(open(g, { lev: 100 }).ok).toBe(true);
    to(g, 1);
    expect(close(g).ok).toBe(true);
    expect(offerDeal(g, 'high_lev_bet')).toBe(true);
    expect(A(g, { type: 'deal', id: 'high_lev_bet', accept: true }).ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, DEAL_META.gapSettlements);
    g.run.cash = 100_000;
    expect(g.run.inbox!.bet).toBeTruthy();
    expect(offerDeal(g, 'calm_oath')).toBe(false);
    g.run.inbox!.bet = null;
    expect(offerDeal(g, 'calm_oath')).toBe(true);
  });
});

describe('끝난 생', () => {
  it('끝난 생에서는 판이 닫히지 않고, 내기도 가려지지 않고, 읽음도 적히지 않는다', () => {
    const g = bet();
    expect(open(g, { lev: 100, margin: 30_000 }).ok).toBe(true);
    to(g, 1.006);
    g.run.inbox!.deal = { id: 'happy_hour', at: g.run.tick, until: g.run.tick + 60, x: 0 };
    g.run.over = true;
    expect(close(g).ok).toBe(false);
    expect(g.run.positions.FLY).toBeTruthy();
    expect(g.run.debts.shark1.principal).toBe(400_000);
    expect(g.run.inbox!.bet).toBeTruthy();
    expect(A(g, { type: 'inboxRead', what: 'deal' }).ok).toBe(false);
    expect(g.run.inbox!.deal!.read ?? false).toBe(false);
    const h = joined();
    h.run.over = true;
    const readTo = room(h).readTo;
    expect(A(h, { type: 'inboxRead', what: 'room' }).ok).toBe(false);
    expect(room(h).readTo).toBe(readTo);
  });
});
