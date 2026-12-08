// 재미 확장 3단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 1번): 불법 VIP 리딩방.
// 김족제비 대표가 뒤늦게 쫓아 외치는 픽을 따라 타거나(follow) 반대로 탄다(fade). 시세는 한 번도 건드리지 않는다.
// VIP 원금 보장 특약: 가입비를 내고 받은 픽으로 따면 성공 보수 청구서, 청산당하면 환불 요청(대개 방이 터진다).
import { afterEach, describe, expect, it } from 'vitest';
import { A, settleOnce, tickN, tickOf } from './helpers';
import { balance } from '../../src/engine/data';
import { stepMut } from '../../src/engine/game';
import { LEAD, issuePick, leadView, vipOffer } from '../../src/engine/leadroom';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { PLAIN_TRAIT, TRAIT_FEATURES } from '../../src/engine/liteTraits';
import { LITE_ENDING_TOTAL, factTags, liteEndingById, liteEndings, liteFacts, liteWeight } from '../../src/engine/liteEndings';
import { litePerks, nextMilestone } from '../../src/engine/liteFruit';
import { netWorth } from '../../src/engine/selectors';
import type { GameState } from '../../src/engine/types';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
const VIP0 = { ...LEAD.vip };
afterEach(() => { act1(false); Object.assign(LEAD.vip, VIP0); });

/** 라이트의 n 번째 생: 빚 40만, 손에 10만, FRX 열림. 확인서에 도장을 찍어 200배까지 */
function life(n = 1, seed = 3): GameState {
  act1(true);
  const g = createLiteGame({ seed });
  g.family.generation += n - 1;
  liteAfterLoan(g);
  if (n === 1) expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
  return g;
}
const px = (g: GameState, m = 'FLY') => g.run.refPrice[m];
const open = (g: GameState, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}) =>
  A(g, { type: 'open', market: o.market ?? 'FLY', dir: o.dir ?? 1, lev: o.lev ?? 10, margin: o.margin ?? 10_000 });
const to = (g: GameState, k: number, m = 'FLY') => tickN(g, 1, { [m]: px(g, m) * k });
const close = (g: GameState, m = 'FLY') => A(g, { type: 'close', market: m });
/** 한 판을 열고 값을 k 배로 옮긴 뒤 닫는다(청산당했으면 닫을 것이 없다) */
function trade(g: GameState, k = 1, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}): void {
  expect(open(g, o).ok).toBe(true);
  to(g, k, o.market);
  if (g.run.positions[o.market ?? 'FLY']) expect(close(g, o.market).ok).toBe(true);
  to(g, 1, o.market);
}
/** 리딩방에 초대받은 판(길잡이가 아닌 판 네 개를 닫았다) */
function joined(o: { seed?: number; cash?: number } = {}): GameState {
  const g = life(1, o.seed);
  for (let i = 0; i < 4; i++) trade(g);
  tickN(g, 1);
  expect(g.run.leadroom).toBeTruthy();
  g.run.cash = o.cash ?? 100_000;
  return g;
}
const room = (g: GameState) => g.run.leadroom!;
const texts = (g: GameState) => room(g).log.map((l) => l.text);
const said = (g: GameState, key: keyof typeof LEAD.lines) => LEAD.lines[key].some((s) => texts(g).some((t) => t === s || (s.includes('{') && new RegExp('^' + s.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{\w+\\?\}/g, '.+') + '$').test(t))));
const lead = (g: GameState, op: 'vip' | 'pay' | 'dash' | 'refund') => A(g, { type: 'leadroom', op });
/** 특약 제안이 나오는 때까지(초대 뒤 정산 두 번) */
function vipReady(o: { cash?: number; seed?: number } = {}): GameState {
  const g = joined(o);
  g.run.cash = 1_000_000;
  settleOnce(g, LEAD.vip.firstAfter);
  g.run.cash = o.cash ?? 100_000;
  room(g).pick = null;
  return g;
}
/** 특약을 사고 그 픽을 따라 탄 판 */
function vipRide(o: { cash?: number; lev?: number; margin?: number } = {}): { g: GameState; fee: number; dir: 1 | -1; market: string } {
  const g = vipReady(o);
  const fee = vipOffer(g)!.fee;
  expect(lead(g, 'vip').ok).toBe(true);
  const p = room(g).pick!;
  expect(open(g, { market: p.market, dir: p.dir, lev: o.lev ?? 100, margin: o.margin ?? 10_000 }).ok).toBe(true);
  return { g, fee, dir: p.dir, market: p.market };
}

describe('초대', () => {
  it('처음에는 방이 없다. 길잡이가 아닌 판을 네 개 닫으면 김족제비 대표의 초대가 온다', () => {
    const g = life();
    expect(g.run.leadroom).toBeUndefined();
    expect(leadView(g)).toBeNull();
    for (let i = 0; i < 3; i++) trade(g);
    expect(g.run.leadroom).toBeUndefined();
    trade(g);
    expect(g.run.leadroom).toBeTruthy();
    const v = leadView(g)!;
    expect(v.name).toBe('[VIP] 숲속 불기둥 1타 리딩방');
    expect(v.state).toBe('open');
    expect(v.lines[0]).toMatchObject({ who: 'weasel', name: '김족제비 대표', text: LEAD.lines.inviteTrades[0] });
    // 바람잡이 셋이 조금씩 늦게 따라 친다
    const bots = v.lines.slice(1, 4);
    expect(bots.map((l) => l.who).sort()).toEqual(['bot1', 'bot2', 'bot3']);
    expect(bots.map((l) => l.name).sort()).toEqual(['200배토끼', '빚다갚은오리', '성실한햄스터']);
    for (const b of bots) { expect(b.d).toBeGreaterThanOrEqual(500); expect(LEAD.lines.welcome).toContain(b.text); }
    expect(bots[0].d!).toBeLessThan(bots[1].d!);
    expect(bots[1].d!).toBeLessThan(bots[2].d!);
  });
  it('길잡이 판은 세지 않는다', () => {
    const g = life();
    g.run.tutTrade = true;
    for (let i = 0; i < 5; i++) trade(g);
    expect(g.run.leadroom).toBeUndefined();
  });
  it('처음 강제 청산당하면 그 자리에서 초대가 온다', () => {
    const g = life();
    trade(g, 0.98, { lev: 100 });
    expect(g.run.positions.FLY).toBeUndefined();
    expect(g.run.leadroom).toBeTruthy();
    expect(leadView(g)!.lines[0]).toMatchObject({ who: 'weasel', text: '방금 터지셨죠? 딱 한 번만 원금 복구 시켜드립니다' });
    // 그 말이 곧 특약 권유다: 쉬는 정산 없이 바로 살 수 있다
    expect(vipOffer(g)).not.toBeNull();
  });
  it('족제비 지인(이번 생의 사정)은 생이 열리자마자 방에 있다', () => {
    expect(TRAIT_FEATURES.leadroom).toBe(true); // 리딩방이 생겼으니 카드도 나온다
    const g = life(2);
    g.run.traitOffer = ['weasel_vip', 'scalper', PLAIN_TRAIT];
    expect(A(g, { type: 'pickTrait', id: 'weasel_vip' }).ok).toBe(true);
    tickN(g, 1);
    expect(leadView(g)!.lines[0]).toMatchObject({ who: 'weasel', text: LEAD.lines.inviteFriend[0] });
  });
  it('방이 없던 옛 저장도 그대로 돈다(픽이 붙지 않은 판, 방이 없는 살림)', () => {
    const g = life();
    expect(open(g).ok).toBe(true);
    delete g.run.leadroom;
    delete g.run.positions.FLY.leadroom;
    tickN(g, 5);
    expect(close(g).ok).toBe(true);
    expect(vipOffer(g)).toBeNull();
    expect(lead(g, 'vip').ok).toBe(false);
    expect(lead(g, 'refund').ok).toBe(false);
  });
});

describe('무료 픽', () => {
  it('90초에서 150초 사이에 하나씩: 종목, 방향, 배율. 60초 동안 산다', () => {
    const g = joined();
    const t0 = room(g).at;
    expect(room(g).pick ?? null).toBeNull();
    const due = room(g).nextPickAt;
    expect(due - t0).toBeGreaterThanOrEqual(90);
    expect(due - t0).toBeLessThanOrEqual(150);
    tickN(g, due - g.run.tick - 1);
    expect(room(g).pick ?? null).toBeNull();
    tickN(g, 1);
    const p = room(g).pick!;
    expect(Object.keys(LEAD.pick.markets)).toContain(p.market);
    expect([1, -1]).toContain(p.dir);
    expect(LEAD.pick.levs).toContain(p.lev);
    expect(p.until - p.at).toBe(60);
    const v = leadView(g)!;
    expect(v.pick).toMatchObject({ id: p.id, market: p.market, dir: p.dir, lev: p.lev, leftSec: 60, vip: false });
    // 대표가 외치고 바람잡이가 따라 친다
    const i = v.lines.findIndex((l) => l.who === 'weasel' && l.pick === p.id);
    expect(i).toBeGreaterThan(0);
    expect(v.lines[i].text).toContain(`${p.dir === 1 ? '롱' : '숏'} ${p.lev}배`);
    const after = v.lines.slice(i + 1);
    expect(after.length).toBeGreaterThanOrEqual(2);
    for (const l of after) { expect(l.who).toMatch(/^bot[123]$/); expect(LEAD.lines.pickBots).toContain(l.text); expect(l.d).toBeGreaterThanOrEqual(500); }
    // 60초 뒤에 사라지고, 다음 픽은 앞 픽에서 90초에서 150초 뒤
    tickN(g, 59);
    expect(room(g).pick?.id).toBe(p.id);
    tickN(g, 1);
    expect(room(g).pick ?? null).toBeNull();
    expect(room(g).nextPickAt - p.at).toBeGreaterThanOrEqual(90);
    expect(room(g).nextPickAt - p.at).toBeLessThanOrEqual(150);
  });
  it('방향은 지난 15초 동안 값이 간 쪽을 뒤늦게 쫓는다. 시세와 판의 난수는 건드리지 않는다', () => {
    const up = joined();
    for (let i = 1; i <= 20; i++) tickN(up, 1, { FLY: px(up) * (1 + 0.001 * i) });
    const before = { prices: { ...up.run.prices }, rng: up.run.rng };
    expect(issuePick(up, { market: 'FLY' })!.dir).toBe(1);
    expect(up.run.prices).toEqual(before.prices);
    expect(up.run.rng).toBe(before.rng);
    const down = joined();
    for (let i = 1; i <= 20; i++) tickN(down, 1, { FLY: px(down) * (1 - 0.001 * i) });
    expect(issuePick(down, { market: 'FLY' })!.dir).toBe(-1);
  });
  it('방이 있든 없든 그 생의 난수와 시세는 같다', () => {
    const a = joined({ seed: 9 });
    const b = structuredClone(a);
    delete b.run.leadroom;
    b.run.tradeLog = [];
    tickN(a, 400);
    tickN(b, 400);
    expect(room(a).seq).toBeGreaterThan(0);
    expect(b.run.leadroom).toBeUndefined();
    expect(a.run.rng).toBe(b.run.rng);
    expect(a.run.prices).toEqual(b.run.prices);
    expect(a.run.cash).toBe(b.run.cash);
  });
  it('날다람쥐코인이 가장 자주 나온다. 주식 종목은 나오지 않는다', () => {
    const g = joined();
    const n: Record<string, number> = {};
    for (let i = 0; i < 300; i++) { const p = issuePick(g)!; n[p.market] = (n[p.market] ?? 0) + 1; room(g).pick = null; }
    expect(Object.keys(n).sort()).toEqual(['BTH', 'DTC', 'FLY', 'MDT']);
    expect(n.FLY).toBeGreaterThan(Math.max(n.BTH, n.DTC, n.MDT));
    expect(n.SMS ?? 0).toBe(0);
  });
  it('외길 인생(날다람쥐코인밖에 못 여는 생)에는 날다람쥐 픽만 온다', () => {
    const g = life(2);
    g.run.traitOffer = ['fly_only', 'scalper', PLAIN_TRAIT];
    expect(A(g, { type: 'pickTrait', id: 'fly_only' }).ok).toBe(true);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    for (let i = 0; i < 4; i++) trade(g);
    for (let i = 0; i < 40; i++) { expect(issuePick(g)!.market).toBe('FLY'); room(g).pick = null; }
  });
  it('정산 시계가 멈춘 동안에는 픽의 시간도 멈춘다', () => {
    const g = joined();
    const p = issuePick(g)!;
    tickN(g, 10);
    for (let i = 0; i < 200; i++) stepMut(g, { type: 'tick', tick: tickOf(g), frozen: true });
    expect(leadView(g)!.pick).toMatchObject({ id: p.id, leftSec: 50 });
  });
});

describe('따라 타기와 반대로 타기', () => {
  it('픽이 살아 있는 동안 같은 종목에 들어가면 판에 적힌다: 같은 쪽이면 따라 타기, 반대쪽이면 인간지표', () => {
    const g = joined();
    const p = issuePick(g, { market: 'FLY', dir: 1 })!;
    expect(open(g, { dir: 1, lev: 10 }).ok).toBe(true);
    expect(g.run.positions.FLY.leadroom).toEqual({ id: p.id, mode: 'follow', vip: false, fee: 0 });
    expect(said(g, 'rideFollow')).toBe(true);
    const h = joined();
    const q = issuePick(h, { market: 'FLY', dir: 1 })!;
    expect(open(h, { dir: -1, lev: 10 }).ok).toBe(true);
    expect(h.run.positions.FLY.leadroom).toEqual({ id: q.id, mode: 'fade', vip: false, fee: 0 });
    expect(said(h, 'rideFade')).toBe(true);
  });
  it('다른 종목, 시간이 지난 픽, 이미 한 번 탄 픽에는 붙지 않는다', () => {
    const g = joined();
    issuePick(g, { market: 'FLY', dir: 1 });
    expect(open(g, { market: 'DTC' }).ok).toBe(true);
    expect(g.run.positions.DTC.leadroom).toBeUndefined();
    expect(open(g).ok).toBe(true);
    expect(g.run.positions.FLY.leadroom).toBeTruthy();
    expect(close(g).ok).toBe(true);
    expect(open(g).ok).toBe(true); // 같은 픽으로 한 번 더
    expect(g.run.positions.FLY.leadroom).toBeUndefined();
    const h = joined();
    issuePick(h, { market: 'FLY', dir: 1 });
    tickN(h, 60);
    expect(open(h).ok).toBe(true);
    expect(h.run.positions.FLY.leadroom).toBeUndefined();
  });
  it('따라 타서 땄다: 대표가 생색을 낸다. 무료방은 성공 보수가 없다', () => {
    const g = joined();
    issuePick(g, { market: 'FLY', dir: 1 });
    const twin = structuredClone(g);
    delete twin.run.leadroom; twin.run.tradeLog = [];
    trade(g, 1.01, { lev: 50 });
    trade(twin, 1.01, { lev: 50 });
    expect(said(g, 'followWin')).toBe(true);
    expect(leadView(g)!.bill).toBeNull();
    expect(g.run.cash).toBe(twin.run.cash); // 방은 돈을 주지도 받지도 않는다
  });
  it('따라 타서 잃었다: 뻔뻔한 발뺌. 청산당했으면 특약을 바로 권한다', () => {
    const g = joined();
    issuePick(g, { market: 'FLY', dir: 1 });
    trade(g, 0.999, { lev: 50 });
    expect(said(g, 'followLose')).toBe(true);
    expect(g.run.stats.leadroomFollowLiq ?? 0).toBe(0);
    expect(vipOffer(g)).toBeNull(); // 초대 뒤 정산 두 번이 안 지났다
    const h = joined();
    issuePick(h, { market: 'FLY', dir: 1 });
    trade(h, 0.98, { lev: 100 });
    expect(said(h, 'followLose')).toBe(true);
    expect(said(h, 'tempt')).toBe(true);
    expect(h.run.stats.leadroomFollowLiq).toBe(1);
    expect(vipOffer(h)).not.toBeNull();
  });
  it('반대로 타서 땄다: 번 돈이 방에 박제되고 대표가 급발진한다', () => {
    const g = joined();
    issuePick(g, { market: 'FLY', dir: 1 });
    const cash = g.run.cash;
    trade(g, 0.99, { dir: -1, lev: 50 });
    const pnl = g.run.cash - cash;
    expect(pnl).toBeGreaterThan(0);
    expect(texts(g)).toContain(`다로미 님이 대표님 픽 반대로 타서 +${pnl.toLocaleString('ko-KR')} 도토리 수익`);
    expect(said(g, 'fadeWin')).toBe(true);
    expect(room(g).fadeWins).toBe(1);
    expect(leadView(g)!.state).toBe('open');
  });
  it('한 생에 세 번 반대로 타서 따면 대표가 정산 세 번 동안 삐진다(픽이 없다)', () => {
    const g = joined();
    for (let i = 0; i < 3; i++) { room(g).pick = null; issuePick(g, { market: 'FLY', dir: 1 }); trade(g, 0.99, { dir: -1, lev: 50 }); }
    expect(room(g).fadeWins).toBe(3);
    expect(said(g, 'sulk')).toBe(true);
    expect(leadView(g)!.state).toBe('sulk');
    expect(issuePick(g)).toBeNull();
    g.run.cash = 1_000_000;
    settleOnce(g, 2);
    expect(room(g).pick ?? null).toBeNull();
    expect(leadView(g)!.state).toBe('sulk');
    settleOnce(g, 1);
    tickN(g, 1);
    expect(leadView(g)!.state).toBe('open');
    expect(said(g, 'sulkEnd')).toBe(true);
    tickN(g, 160);
    expect(room(g).seq).toBeGreaterThan(3);
  });
  it('반대로 타다 청산당했다: 조롱. 그냥 잃었으면 한마디', () => {
    const g = joined();
    issuePick(g, { market: 'FLY', dir: 1 });
    trade(g, 1.02, { dir: -1, lev: 100 });
    expect(said(g, 'fadeLiq')).toBe(true);
    expect(g.run.stats.leadroomFadeLiq).toBe(1);
    const h = joined();
    issuePick(h, { market: 'FLY', dir: 1 });
    trade(h, 1.001, { dir: -1, lev: 50 });
    expect(said(h, 'fadeLose')).toBe(true);
    expect(h.run.stats.leadroomFadeLiq ?? 0).toBe(0);
  });
});

describe('VIP 원금 보장 특약', () => {
  it('초대 뒤 정산 두 번이 지나면 권한다. 가입비는 손의 8%를 천 단위로, 3,000에서 25,000 사이', () => {
    const g = joined();
    expect(vipOffer(g)).toBeNull();
    g.run.cash = 1_000_000;
    settleOnce(g, 1);
    expect(vipOffer(g)).toBeNull();
    settleOnce(g, 1);
    const fee = (cash: number) => { g.run.cash = cash; return vipOffer(g)!; };
    expect(fee(100_000)).toMatchObject({ fee: 8_000, list: 8_000, free: false, ok: true });
    expect(fee(106_000)).toMatchObject({ fee: 8_000 });
    expect(fee(20_000)).toMatchObject({ fee: 3_000, ok: true });
    expect(fee(9_000)).toMatchObject({ fee: 3_000, ok: true });
    expect(fee(8_999)).toMatchObject({ fee: 3_000, ok: false }); // 가입비의 세 배는 손에 있어야 한다
    expect(fee(1_000_000)).toMatchObject({ fee: 25_000, ok: true });
    g.run.cash = 8_999;
    expect(lead(g, 'vip')).toMatchObject({ ok: false, code: 'cash' });
    expect(g.run.cash).toBe(8_999);
  });
  it('사면 가입비가 나가고 VIP 픽이 하나 온다. 그동안 무료 픽과 새 제안은 없다', () => {
    const g = vipReady();
    const nw = netWorth(g.run);
    expect(lead(g, 'vip').ok).toBe(true);
    expect(g.run.cash).toBe(92_000);
    expect(netWorth(g.run)).toBe(nw - 8_000);
    const p = room(g).pick!;
    expect(p).toMatchObject({ vip: true, fee: 8_000 });
    expect(p.until - p.at).toBe(60);
    expect(leadView(g)!.pick).toMatchObject({ vip: true });
    expect(said(g, 'vipPick')).toBe(true);
    expect(vipOffer(g)).toBeNull();
    expect(lead(g, 'vip').ok).toBe(false);
  });
  it('같은 종목, 같은 쪽, 25배 이상으로 타야 각서가 나온다', () => {
    const { g, fee } = vipRide({ lev: 25 });
    const pos = Object.values(g.run.positions)[0];
    expect(pos.leadroom).toMatchObject({ mode: 'follow', vip: true, fee });
    expect(said(g, 'vipOn')).toBe(true);
    const low = vipReady();
    expect(lead(low, 'vip').ok).toBe(true);
    const lp = room(low).pick!;
    expect(open(low, { market: lp.market, dir: lp.dir, lev: 10 }).ok).toBe(true);
    expect(low.run.positions[lp.market].leadroom).toMatchObject({ mode: 'follow', vip: false });
    expect(said(low, 'vipLow')).toBe(true);
    const fade = vipReady();
    expect(lead(fade, 'vip').ok).toBe(true);
    const fp = room(fade).pick!;
    expect(open(fade, { market: fp.market, dir: fp.dir === 1 ? -1 : 1, lev: 100 }).ok).toBe(true);
    expect(fade.run.positions[fp.market].leadroom).toMatchObject({ mode: 'fade', vip: false });
    expect(said(fade, 'vipFade')).toBe(true);
  });
  it('안 타고 60초가 지나면 가입비만 날린다. 다음 제안은 정산 다섯 번 뒤', () => {
    const g = vipReady();
    expect(lead(g, 'vip').ok).toBe(true);
    tickN(g, 60);
    expect(room(g).pick ?? null).toBeNull();
    expect(said(g, 'vipGone')).toBe(true);
    expect(g.run.cash).toBeLessThanOrEqual(92_000);
    const at = g.run.settleNo;
    g.run.cash = 1_000_000;
    settleOnce(g, 4 - (g.run.settleNo - at));
    expect(vipOffer(g)).toBeNull();
    settleOnce(g, 1);
    expect(g.run.settleNo - at).toBe(5);
    expect(vipOffer(g)).not.toBeNull();
  });
  it('따고 나오면 성공 보수 청구서: 번 돈의 15%, 30,000까지. 내면 우수 회원(다음 가입비 반값)', () => {
    const { g, dir, market } = vipRide({ lev: 100, margin: 10_000 });
    const cash0 = g.run.cash;
    to(g, 1 + dir * 0.006, market);
    expect(close(g, market).ok).toBe(true);
    const pnl = g.run.cash - cash0 - 10_000;
    expect(pnl).toBeGreaterThan(5_000);
    const bill = leadView(g)!.bill!;
    expect(bill).toEqual({ amount: Math.floor(pnl * 0.15), ok: true });
    expect(said(g, 'bill')).toBe(true);
    expect(vipOffer(g)).toBeNull();
    const cash = g.run.cash;
    expect(lead(g, 'pay').ok).toBe(true);
    expect(g.run.cash).toBe(cash - bill.amount);
    expect(leadView(g)!.bill).toBeNull();
    expect(leadView(g)!.member).toBe(true);
    expect(said(g, 'billPaid')).toBe(true);
    // 정산 다섯 번 뒤의 제안은 반값
    g.run.cash = 1_000_000;
    settleOnce(g, 5);
    g.run.cash = 100_000;
    expect(vipOffer(g)).toMatchObject({ fee: 4_000, list: 8_000 });
    expect(lead(g, 'vip').ok).toBe(true);
    expect(g.run.cash).toBe(96_000);
    expect(leadView(g)!.member).toBe(false); // 한 번 쓰면 끝
  });
  it('성공 보수는 30,000을 넘지 않는다. 손에 없으면 낼 수 없다', () => {
    const { g, dir, market } = vipRide({ cash: 1_000_000, lev: 100, margin: 200_000 });
    to(g, 1 + dir * 0.02, market);
    expect(close(g, market).ok).toBe(true);
    expect(leadView(g)!.bill).toEqual({ amount: 30_000, ok: true });
    g.run.cash = 29_999;
    expect(leadView(g)!.bill).toEqual({ amount: 30_000, ok: false });
    expect(lead(g, 'pay')).toMatchObject({ ok: false, code: 'cash' });
    expect(g.run.cash).toBe(29_999);
  });
  it('먹튀하고 차단: 돈은 안 나가고, 방에 박제되고, 정산 다섯 번 동안 쫓겨난다', () => {
    const { g, dir, market } = vipRide();
    to(g, 1 + dir * 0.006, market);
    expect(close(g, market).ok).toBe(true);
    const cash = g.run.cash;
    expect(lead(g, 'dash').ok).toBe(true);
    expect(g.run.cash).toBe(cash);
    expect(g.run.stats.leadroomDineDash).toBe(true);
    expect(said(g, 'dashNotice')).toBe(true);
    expect(said(g, 'kicked')).toBe(true);
    expect(leadView(g)!).toMatchObject({ state: 'banned', bill: null, pick: null });
    expect(issuePick(g)).toBeNull();
    expect(vipOffer(g)).toBeNull();
    const at = g.run.settleNo;
    g.run.cash = 1_000_000;
    settleOnce(g, 4);
    tickN(g, 1);
    expect(leadView(g)!.state).toBe('banned');
    settleOnce(g, 1);
    tickN(g, 1);
    expect(g.run.settleNo - at).toBeGreaterThanOrEqual(5);
    expect(leadView(g)!.state).toBe('open');
    expect(said(g, 'back')).toBe(true);
  });
  it('청구서에 정산 세 번 동안 답이 없으면 먹튀로 친다', () => {
    const { g, dir, market } = vipRide();
    to(g, 1 + dir * 0.006, market);
    expect(close(g, market).ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, 2);
    tickN(g, 1);
    expect(leadView(g)!.bill).not.toBeNull();
    expect(said(g, 'billNag')).toBe(true);
    settleOnce(g, 1);
    tickN(g, 1);
    expect(leadView(g)!.bill).toBeNull();
    expect(g.run.stats.leadroomDineDash).toBe(true);
    expect(leadView(g)!.state).toBe('banned');
  });
  it('청산당하면 환불을 요청할 수 있다. 방이 터지면 한 푼도 없고 방에는 한 줄만 남는다. 정산 네 번 뒤 2기 초대장', () => {
    LEAD.vip.blowProb = 1;
    const { g, dir, market } = vipRide({ lev: 100, margin: 10_000 });
    to(g, 1 - dir * 0.02, market);
    expect(g.run.positions[market]).toBeUndefined();
    expect(leadView(g)!.claim).toEqual({ margin: 10_000 });
    expect(said(g, 'claim')).toBe(true);
    expect(g.run.stats.leadroomFollowLiq).toBe(1);
    const cash = g.run.cash;
    expect(lead(g, 'refund')).toMatchObject({ ok: true, amount: 0 });
    expect(g.run.cash).toBe(cash);
    expect(g.run.stats.leadroomScammed).toBe(true);
    const v = leadView(g)!;
    expect(v).toMatchObject({ state: 'blown', claim: null, pick: null });
    expect(v.lines.map((l) => l.text)).toEqual(['알 수 없음 님이 나갔습니다']);
    expect(v.lines[0].who).toBe('sys');
    expect(issuePick(g)).toBeNull();
    expect(vipOffer(g)).toBeNull();
    expect(lead(g, 'refund').ok).toBe(false);
    g.run.cash = 1_000_000;
    settleOnce(g, 3);
    tickN(g, 1);
    expect(leadView(g)!.state).toBe('blown');
    settleOnce(g, 1);
    tickN(g, 1);
    const w = leadView(g)!;
    expect(w.state).toBe('open');
    expect(w.name).toBe('[초특급] 숲속 불기둥 2기');
    expect(w.lines.at(-1)!.text).toBe('2기 모집합니다. 지난 일은 잊으세요^^');
  });
  it('방이 안 터지면 위로금이 들어온다: min(잃은 증거금의 절반, 가입비의 2.5배, 25,000)', () => {
    LEAD.vip.blowProb = 0;
    const refund = (o: { cash: number; margin: number }) => {
      const { g, dir, market, fee } = vipRide({ cash: o.cash, lev: 100, margin: o.margin });
      to(g, 1 - dir * 0.02, market);
      const cash = g.run.cash, nw = netWorth(g.run);
      const r = lead(g, 'refund') as { ok: boolean; amount?: number };
      expect(r.ok).toBe(true);
      expect(g.run.cash - cash).toBe(r.amount);
      expect(netWorth(g.run) - nw).toBe(r.amount);
      expect(said(g, 'refund')).toBe(true);
      expect(leadView(g)!).toMatchObject({ state: 'open', claim: null });
      expect(g.run.stats.leadroomScammed ?? false).toBe(false);
      return { fee, amount: r.amount };
    };
    expect(refund({ cash: 100_000, margin: 10_000 })).toEqual({ fee: 8_000, amount: 5_000 }); // 증거금의 절반
    expect(refund({ cash: 100_000, margin: 60_000 })).toEqual({ fee: 8_000, amount: 20_000 }); // 가입비의 2.5배
    expect(refund({ cash: 1_000_000, margin: 200_000 })).toEqual({ fee: 25_000, amount: 25_000 }); // 25,000까지
  });
  it('환불은 잃은 돈보다 늘 적다(가입비와 증거금을 합치면 특약은 손해다)', () => {
    LEAD.vip.blowProb = 0;
    for (const margin of [1_000, 5_000, 30_000, 90_000]) {
      const g = vipReady({ cash: 100_000 });
      const nw = netWorth(g.run);
      expect(lead(g, 'vip').ok).toBe(true);
      const p = room(g).pick!;
      expect(open(g, { market: p.market, dir: p.dir, lev: 100, margin }).ok).toBe(true);
      to(g, 1 - p.dir * 0.02, p.market);
      expect(lead(g, 'refund').ok).toBe(true);
      expect(netWorth(g.run)).toBeLessThan(nw - margin * 0.5);
    }
  });
  it('각서를 정산 세 번 동안 안 쓰면 기한이 지난다. 청산이 아닌 손해에는 각서가 안 듣는다', () => {
    const { g, dir, market } = vipRide();
    to(g, 1 - dir * 0.02, market);
    g.run.cash = 1_000_000;
    settleOnce(g, 3);
    tickN(g, 1);
    expect(leadView(g)!.claim).toBeNull();
    expect(said(g, 'claimGone')).toBe(true);
    expect(lead(g, 'refund').ok).toBe(false);
    const h = vipRide();
    to(h.g, 1 - h.dir * 0.001, h.market);
    expect(close(h.g, h.market).ok).toBe(true);
    expect(leadView(h.g)!.claim).toBeNull();
    expect(said(h.g, 'vipLose')).toBe(true);
  });
  it('특약으로 청산당한 직후에는 바로 다시 권하지 않는다(정산 다섯 번을 쉰다)', () => {
    LEAD.vip.blowProb = 0;
    const { g, dir, market } = vipRide();
    to(g, 1 - dir * 0.02, market);
    expect(lead(g, 'refund').ok).toBe(true);
    expect(vipOffer(g)).toBeNull();
    g.run.cash = 1_000_000;
    settleOnce(g, 5);
    expect(vipOffer(g)).not.toBeNull();
  });
  it('족제비 지인: 첫 특약은 무료, 그다음부터 가입비 반값, 성공 보수는 25%', () => {
    const g = life(2);
    g.run.traitOffer = ['weasel_vip', 'scalper', PLAIN_TRAIT];
    expect(A(g, { type: 'pickTrait', id: 'weasel_vip' }).ok).toBe(true);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, LEAD.vip.firstAfter);
    tickN(g, 1);
    g.run.cash = 100_000;
    room(g).pick = null;
    expect(vipOffer(g)).toMatchObject({ fee: 0, list: 8_000, free: true, ok: true });
    expect(lead(g, 'vip').ok).toBe(true);
    expect(g.run.cash).toBe(100_000);
    const p = room(g).pick!;
    expect(open(g, { market: p.market, dir: p.dir, lev: 100, margin: 10_000 }).ok).toBe(true);
    const cash0 = g.run.cash;
    to(g, 1 + p.dir * 0.006, p.market);
    expect(close(g, p.market).ok).toBe(true);
    const pnl = g.run.cash - cash0 - 10_000;
    expect(leadView(g)!.bill!.amount).toBe(Math.floor(pnl * 0.25));
    expect(lead(g, 'dash').ok).toBe(true);
    g.run.cash = 1_000_000;
    settleOnce(g, 6);
    tickN(g, 1);
    g.run.cash = 100_000;
    expect(vipOffer(g)).toMatchObject({ fee: 4_000, list: 8_000, free: false });
    // 문자 두 배: 픽이 45초에서 75초 사이에 온다
    room(g).pick = null;
    const p2 = issuePick(g)!;
    expect(room(g).nextPickAt - p2.at).toBeGreaterThanOrEqual(45);
    expect(room(g).nextPickAt - p2.at).toBeLessThanOrEqual(75);
  });
});

describe('엔딩의 꼬리표', () => {
  it('방에서 겪은 일이 파산 엔딩의 꼬리표가 된다', () => {
    const g = joined();
    const tags = () => factTags(liteFacts(g)).filter((t) => t.startsWith('leadroom:')).sort();
    expect(tags()).toEqual([]);
    g.run.stats.leadroomScammed = true;
    expect(tags()).toEqual(['leadroom:scammed']);
    g.run.stats.leadroomDineDash = true;
    g.run.stats.leadroomFollowLiq = 2;
    g.run.stats.leadroomFadeLiq = 1;
    expect(tags()).toEqual(['leadroom:dineDash', 'leadroom:fadeLiq', 'leadroom:followLiq', 'leadroom:scammed']);
  });
  it('리딩방 엔딩 네 개(LE41~LE44): 그 일을 겪은 생에서 무게가 여섯 배다', () => {
    const want: [string, string, string][] = [
      ['LE41', '방폭된 방에 혼자 남음', 'leadroom:scammed'],
      ['LE42', '후기 알바 강제 취업', 'leadroom:followLiq'],
      ['LE43', '성공 보수 추심반', 'leadroom:dineDash'],
      ['LE44', '인간지표의 역습', 'leadroom:fadeLiq'],
    ];
    for (const [id, title, tag] of want) {
      const e = liteEndingById[id];
      expect(e, id).toBeTruthy();
      expect(e.title).toBe(title);
      expect(e.w).toEqual({ [tag]: 5 });
      expect(e.lines).toHaveLength(2);
      for (const l of e.lines) expect(l.length, `${id}: ${l}`).toBeLessThanOrEqual(44);
      expect(liteWeight(e, [tag], false)).toBe(6);
      expect(liteWeight(e, ['mode:overdue'], false)).toBe(1); // 방에 들어간 적 없는 생에서도 나올 수는 있다
      expect(e.cast).toContain('weasel');
    }
    expect(LITE_ENDING_TOTAL).toBe(44);
  });
  it('도감 완성은 그대로 마흔 개째다(마흔네 개 가운데 마흔 개)', () => {
    const book = (n: number) => Object.fromEntries(liteEndings.slice(0, n).map((e) => [e.id, { count: 1, firstAt: 2 }]));
    expect(litePerks(book(39)).complete).toBe(false);
    expect(litePerks(book(40)).complete).toBe(true);
    expect(nextMilestone(39)).toMatchObject({ at: 40, left: 1 });
    expect(nextMilestone(40)).toBeNull();
    expect(nextMilestone(44)).toBeNull();
    // 리딩방 엔딩 넷을 못 봐도 완성된다
    const noLead = Object.fromEntries(liteEndings.filter((e) => !/^LE4[1-4]$/.test(e.id)).map((e) => [e.id, { count: 1, firstAt: 2 }]));
    expect(litePerks(noLead).complete).toBe(true);
  });
});

describe('방을 읽은 자리', () => {
  it('새 줄은 안 읽은 줄이다. 읽으면 0, 그 뒤에 온 줄만 다시 센다. 읽기는 돈도 난수도 건드리지 않는다', () => {
    const g = joined();
    const v = leadView(g)!;
    expect(v.unread).toBe(v.lines.length);
    expect(v.unread).toBeGreaterThan(0);
    const rng = g.run.rng, lr = g.run.leadroom!.rng, cash = g.run.cash;
    expect(A(g, { type: 'inboxRead', what: 'room' }).ok).toBe(true);
    expect(leadView(g)!.unread).toBe(0);
    expect([g.run.rng, g.run.leadroom!.rng, g.run.cash]).toEqual([rng, lr, cash]);
    expect(issuePick(g, { market: 'FLY', dir: 1, lev: 100 })).not.toBeNull();
    const after = leadView(g)!;
    expect(after.unread).toBeGreaterThan(0);
    expect(after.unread).toBe(after.lines.filter((l) => l.n > g.run.leadroom!.readTo!).length);
  });
  it('방이 없으면 읽을 것도 없다', () => {
    const g = life(1);
    expect(A(g, { type: 'inboxRead', what: 'room' }).ok).toBe(false);
  });
});
