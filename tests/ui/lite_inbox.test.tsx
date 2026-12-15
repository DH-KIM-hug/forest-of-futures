// @vitest-environment happy-dom
// 재미 확장 3단계의 화면 쪽(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 「통합 UI 그릇」): 폰 문자함.
// 돌발 딜 문자와 리딩방이 한 그릇에 온다. 머리의 봉투, 거래 탭 시세 줄의 띠(6초 뒤 작은 봉투로 접힌다), 눌렀을 때만 열리는 아래쪽 장.
// 규칙은 tests/engine/lite_deals.test.ts, tests/engine/lite_leadroom.test.ts.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { balance } from '../../src/engine/data';
import { happyHourLeft } from '../../src/engine/dealFx';
import { DEAL_META, dealById, dealView, offerDeal } from '../../src/engine/inbox';
import { LEAD, issuePick, leadView } from '../../src/engine/leadroom';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { setGuideOff } from '../../src/ui/proto/guide';
import { INBOX_STRIP_MS, closeInbox, inboxBadge, openInbox, pickSide, useInbox } from '../../src/ui/proto/lite/inboxUi';
import { LiteHud } from '../../src/ui/proto/lite/LiteHud';
import { useLiteUnlock } from '../../src/ui/proto/lite/liteUnlock';
import { REFUND_WAIT_MS } from '../../src/ui/proto/lite/LeadRoom';
import { InboxIcon, InboxMark, PhoneInbox } from '../../src/ui/proto/lite/PhoneInbox';
import { useProto } from '../../src/ui/proto/protoStore';
import { ProtoTrade } from '../../src/ui/proto/Trade';
import { useUI } from '../../src/ui/uiStore';
import { levRuler, orderPreview } from '../../src/ui/vm/trade';
import { A, kitOn, settleOnce, tickN } from '../engine/helpers';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
const META0 = { ...DEAL_META };
const VIP0 = { ...LEAD.vip };

function life(seed = 3): GameState {
  const g = createLiteGame({ seed });
  liteAfterLoan(g);
  expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
  return g;
}
/** 조용한 정산 세 번을 지난 판(문자가 올 수 있다) */
function grown(cash = 400_000): GameState {
  const g = life();
  g.run.cash = 1_000_000;
  settleOnce(g, DEAL_META.quietSettlements);
  g.run.cash = cash;
  g.run.stats.freeTradesUsed = 10;
  return g;
}
const px = (g: GameState, m = 'FLY') => g.run.refPrice[m];
const open = (g: GameState, o: { market?: string; lev?: number; margin?: number; dir?: 1 | -1 } = {}) =>
  A(g, { type: 'open', market: o.market ?? 'FLY', dir: o.dir ?? 1, lev: o.lev ?? 10, margin: o.margin ?? 10_000 });
const to = (g: GameState, k: number, m = 'FLY') => tickN(g, 1, { [m]: px(g, m) * k });
/** 리딩방에 초대받은 판(길잡이가 아닌 판 네 개를 닫았다) */
function joined(cash = 100_000): GameState {
  const g = life();
  for (let i = 0; i < 4; i++) { expect(open(g).ok).toBe(true); to(g, 1); expect(A(g, { type: 'close', market: 'FLY' }).ok).toBe(true); }
  tickN(g, 1);
  expect(g.run.leadroom).toBeTruthy();
  g.run.cash = cash;
  g.run.leadroom!.pick = null;
  return g;
}

let host: HTMLDivElement;
let root: Root;
const mount = (el: React.ReactElement) => act(() => { root.render(el); });
const tap = (el: Element | null | undefined) => { expect(el).toBeTruthy(); act(() => { (el as HTMLElement).click(); }); };
const $ = (sel: string) => host.querySelector(sel);
const $$ = (sel: string) => [...host.querySelectorAll(sel)];
const set = (g: GameState) => act(() => { useGame.getState().setGame(g); });
/** 판을 손으로 바꾼 뒤 화면에 알린다(엔진은 제자리에서 고친다) */
const poke = (g: GameState) => act(() => { useGame.getState().setGame({ ...g }); });
const game = () => useGame.getState().g;

beforeEach(() => {
  act1(true);
  DEAL_META.rollProb = 0;
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'phone' });
  useInbox.setState({ open: false, tab: 'sms', side: null });
  useGame.getState().setSpeed(1);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  Object.assign(DEAL_META, META0);
  Object.assign(LEAD.vip, VIP0);
  act1(false);
});

describe('알림이 읽는 모양 (inboxUi.ts)', () => {
  it('문자도 방도 없으면 칸이 없다', () => {
    expect(inboxBadge(life())).toEqual({ has: false, unread: false, live: false, tab: 'sms', strip: null });
  });
  it('새 문자: 빨간 점, 띠에는 보낸 이와 제목. 읽으면 점이 꺼지고 띠도 걷히지만 답을 기다리는 동안은 볼 것이 남는다', () => {
    const g = grown();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    expect(inboxBadge(g)).toMatchObject({ has: true, unread: true, live: true, tab: 'sms', strip: { from: 'frx', name: 'FRX 숲거래소', text: '번개 해피아워' } });
    A(g, { type: 'inboxRead', what: 'deal' });
    expect(inboxBadge(g)).toMatchObject({ has: true, unread: false, live: true, strip: null });
    A(g, { type: 'deal', id: 'happy_hour', accept: false });
    expect(inboxBadge(g)).toMatchObject({ has: true, unread: false, live: false, strip: null }); // 지난 문자가 남아 칸은 있다
  });
  it('방의 새 줄: 굵은 줄 가운데 가장 새것이 띠에 온다. 살아 있는 픽은 읽은 뒤에도 볼 것이다', () => {
    const g = joined();
    A(g, { type: 'inboxRead', what: 'room' });
    expect(inboxBadge(g)).toMatchObject({ has: true, unread: false, live: false, strip: null });
    const k = issuePick(g, { market: 'FLY', dir: 1, lev: 100 })!;
    const b = inboxBadge(g);
    expect(b).toMatchObject({ unread: true, live: true, tab: 'room' });
    expect(b.strip).toMatchObject({ from: 'weasel', name: '', text: '날다람쥐코인 롱 100배' }); // 얼굴이 보낸 이를 말한다. 픽은 짧게
    A(g, { type: 'inboxRead', what: 'room' });
    expect(inboxBadge(g)).toMatchObject({ unread: false, live: true, strip: null });
    tickN(g, LEAD.pick.validSec);
    expect(leadView(g)!.pick).toBeNull();
    A(g, { type: 'inboxRead', what: 'room' });
    expect(inboxBadge(g).live).toBe(false);
    expect(k.id).toBeGreaterThan(0);
  });
  it('문자와 방이 같이 새것이면 문자가 먼저다', () => {
    const g = joined(400_000);
    g.run.cash = 1_000_000; settleOnce(g, DEAL_META.quietSettlements); g.run.cash = 400_000;
    g.run.stats.freeTradesUsed = 10;
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    expect(inboxBadge(g)).toMatchObject({ tab: 'sms', strip: { name: 'FRX 숲거래소' } });
  });
});

describe('문자함 (PhoneInbox.tsx)', () => {
  it('누르기 전에는 없다. 열면 아래쪽 장이 뜨고, 시계는 멈추지 않는다', () => {
    const g = grown();
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    set(g);
    mount(<PhoneInbox />);
    expect($('[data-inbox]')).toBeNull();
    act(() => openInbox());
    expect($('[role="dialog"]')?.getAttribute('aria-label')).toBe('문자함');
    expect($('[data-inbox]')!.getAttribute('data-inbox')).toBe('sms');
    expect(useGame.getState().speed).toBe(1);
    expect($('[data-inbox-tab]')).toBeNull(); // 방이 없으면 칸을 나누지 않는다
    tap($('[data-inbox-close]'));
    expect($('[data-inbox]')).toBeNull();
  });
  it('문자 한 통: 보낸 이 얼굴, 제목 한 줄, 대사 한두 줄, 단추 둘. 여는 순간 읽은 것이 된다', () => {
    const g = grown();
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    const v = dealView(game())!;
    const card = $('[data-deal="credit_trim"]')!;
    expect(card.querySelector('[data-face="boss"]')).toBeTruthy();
    expect(card.querySelector('small')!.textContent).toBe('오소리 대부');
    expect(card.querySelector('h3')!.textContent).toBe('목돈 정리');
    expect([...card.querySelectorAll('p')].map((p) => p.textContent)).toEqual(v.lines);
    expect(v.lines.length).toBeLessThanOrEqual(2);
    expect([...card.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['갚는다', '됐어요']);
    expect(card.textContent).not.toMatch(/·|\d+초/); // 남은 시간은 숫자로 적지 않는다
    expect(dealView(game())!.unread).toBe(false);
  });
  it('받는다: 엔진에 넘기고, 카드가 걷히고, 남긴 한 줄이 지난 문자에 선다', () => {
    const g = grown();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    tap($('[data-deal-yes]'));
    expect(happyHourLeft(game().run)).toBeGreaterThan(0);
    expect($('[data-deal]')).toBeNull();
    const old = $('[data-deal-old="happy_hour"]')!;
    expect(old.getAttribute('data-result')).toBe('yes');
    expect(old.textContent).toContain(dealById.happy_hour.done);
  });
  it('거절: 아무것도 바뀌지 않고 지난 문자에 「거절」로 남는다. 놓친 문자는 「놓침」', () => {
    const g = grown();
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    const cash = game().run.cash, debt = game().run.debts.shark1.principal;
    tap($('[data-deal-no]'));
    expect([game().run.cash, game().run.debts.shark1.principal]).toEqual([cash, debt]);
    expect($('[data-deal-old="credit_trim"]')!.textContent).toContain('목돈 정리, 거절');
    const g2 = game();
    settleOnce(g2, DEAL_META.gapSettlements);
    expect(offerDeal(g2, 'happy_hour')).toBe(true);
    tickN(g2, DEAL_META.expireSec);
    poke(g2);
    expect($('[data-deal-old="happy_hour"]')!.textContent).toContain('번개 해피아워, 놓침');
    expect($('[data-deal]')).toBeNull();
  });
  it('온 뒤에 돈을 써 버렸으면 받는 단추가 눌리지 않는다', () => {
    const g = grown();
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    g.run.cash = 1_000;
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    expect(($('[data-deal-yes]') as HTMLButtonElement).disabled).toBe(true);
    expect(($('[data-deal-no]') as HTMLButtonElement).disabled).toBe(false);
  });
  it('온 문자가 없으면 한 줄만', () => {
    set(joined());
    mount(<PhoneInbox />);
    act(() => openInbox('sms'));
    expect($('.pi-empty')!.textContent).toBe('온 문자가 없다.');
  });
  it('든 판이 있으면 머리에 그 손익이 적힌다. 엔딩이 오면 저절로 닫힌다', () => {
    const g = grown();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    expect(open(g, { lev: 10, margin: 10_000 }).ok).toBe(true);
    to(g, 1.01);
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    expect(Number($('[data-inbox-pos]')!.getAttribute('data-inbox-pos'))).toBeGreaterThan(0);
    expect($('[data-inbox-pos]')!.className).toContain('up');
    g.run.over = true;
    poke(g);
    expect($('[data-inbox]')).toBeNull();
    expect(useInbox.getState().open).toBe(false);
  });
});

describe('리딩방 (LeadRoom.tsx)', () => {
  it('초대받은 뒤에는 문자함에 방 칸이 생긴다. 방 이름, 방장, 대화가 보이고 연 데까지 읽은 것이 된다', () => {
    set(joined());
    mount(<PhoneInbox />);
    act(() => openInbox());
    expect($$('[data-inbox-tab]').map((b) => b.textContent)).toEqual(['문자', '리딩방']);
    expect($('[data-inbox]')!.getAttribute('data-inbox')).toBe('room');
    expect($('.exp-vip-title')!.textContent).toBe(LEAD.room.name);
    expect($('.exp-vip-sub')!.textContent).toBe('방장 김족제비 대표');
    expect($('.exp-vip-avatar [data-face="weasel"]')).toBeTruthy();
    const v = leadView(game())!;
    expect($$('.exp-vip-chat li').map((li) => li.querySelector('span')!.textContent)).toEqual(v.lines.map((l) => l.text));
    expect(v.unread).toBe(0);
    expect($('.pi-room')!.textContent).not.toContain('·');
    expect($('.exp-vip-signal')!.textContent).toBe(LEAD.ui.wait);
    tap($('[data-inbox-tab="sms"]'));
    expect($('[data-sms]')).toBeTruthy();
  });
  it('보는 동안 온 바람잡이 줄은 벌린 시간만큼 늦게 하나씩 뜬다', () => {
    const g = joined();
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    const before = $$('.exp-vip-chat li').length;
    expect(issuePick(g, { market: 'FLY', dir: 1, lev: 100 })).not.toBeNull();
    const fresh = leadView(g)!.lines.slice(before);
    expect(fresh.filter((l) => l.d).length).toBeGreaterThanOrEqual(2);
    poke(g);
    expect($$('.exp-vip-chat li').length).toBe(before + 1); // 대표의 픽만 바로
    expect($$('.exp-vip-chat li').at(-1)!.getAttribute('data-kind')).toBe('host');
    act(() => { vi.advanceTimersByTime(Math.max(...fresh.map((l) => l.d ?? 0)) + 50); });
    expect($$('.exp-vip-chat li').length).toBe(before + fresh.length);
  });
  it('픽이 오면 타점 칸에 종목, 방향, 배율이 적히고 단추 둘이 선다. 따라 탄다는 거래 화면을 그 종목과 방향으로 맞춘다', () => {
    const g = joined();
    expect(issuePick(g, { market: 'DTC', dir: -1, lev: 50 })).not.toBeNull();
    useProto.getState().setTab('map');
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    expect($('.exp-vip-signal')!.textContent).toBe('도토코인 숏 50배');
    expect($('.exp-vip-signal')!.getAttribute('data-locked')).toBe('false');
    expect($$('[data-ride]').map((b) => b.textContent)).toEqual(['따라 탄다', '반대로 탄다']);
    const positions = Object.keys(game().run.positions).length;
    tap($('[data-ride="follow"]'));
    expect(useUI.getState().trade).toMatchObject({ market: 'DTC', lev: 50 });
    expect(useInbox.getState().side).toMatchObject({ dir: -1 });
    expect(useProto.getState().tab).toBe('phone');
    expect(useInbox.getState().open).toBe(false);
    expect(Object.keys(game().run.positions).length).toBe(positions); // 판은 다로미가 직접 연다
  });
  it('반대로 탄다는 반대쪽으로 맞춘다. 잠긴 배율은 건드리지 않는다', () => {
    const g = joined();
    g.run.levCapOverride = { cap: 50, settlesLeft: 3 }; // 오소리와 약속 중: 50배까지만
    A(g, { type: 'inboxRead', what: 'room' });
    expect(issuePick(g, { market: 'FLY', dir: 1, lev: 200 })).not.toBeNull();
    useUI.getState().setTrade({ market: 'DTC', lev: 5 });
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox());
    tap($('[data-ride="fade"]'));
    expect(useInbox.getState().side).toMatchObject({ dir: -1 });
    expect(useUI.getState().trade.market).toBe('FLY');
    expect(useUI.getState().trade.lev).toBe(5);
  });
  it('이미 탄 픽에는 단추가 없다', () => {
    const g = joined();
    expect(issuePick(g, { market: 'FLY', dir: 1, lev: 50 })).not.toBeNull();
    expect(open(g, { lev: 50 }).ok).toBe(true);
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    expect($('[data-ride]')).toBeNull();
  });
  it('VIP 특약: 권하는 동안 타점은 흐리다. 가입하면 가입비가 나가고 VIP 타점이 읽힌다', () => {
    const g = joined();
    g.run.leadroom!.vipTempt = true;
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    expect($('.exp-vip-signal')!.getAttribute('data-locked')).toBe('true');
    const buy = $('[data-vip-buy]') as HTMLButtonElement;
    expect($('[data-vip]')!.textContent).toContain(LEAD.ui.vipTitle);
    expect(buy.textContent).toBe('가입 8,000');
    tap(buy);
    expect(game().run.cash).toBe(92_000);
    expect($('[data-vip]')).toBeNull();
    expect($('.exp-vip-signal')!.getAttribute('data-locked')).toBe('false');
    expect($('.exp-vip-signal')!.textContent).toMatch(/(롱|숏) \d+배$/);
    expect($('[data-pick-vip]')).toBeTruthy();
  });
  it('가입비의 세 배가 없으면 단추가 눌리지 않고 까닭을 적는다', () => {
    const g = joined(5_000);
    g.run.leadroom!.vipTempt = true;
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    const buy = $('[data-vip-buy]') as HTMLButtonElement;
    expect(buy.disabled).toBe(true);
    expect(buy.textContent).toBe(LEAD.ui.vipPoor);
  });
  it('성공 보수 청구서: 낸다, 먹튀하고 차단', () => {
    const g = joined();
    g.run.leadroom!.bill = { amount: 12_000, at: g.run.settleNo };
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    expect($$('[data-bill] button').map((b) => b.textContent)).toEqual(['낸다 12,000', '먹튀하고 차단']);
    tap($('[data-bill-pay]'));
    expect(game().run.cash).toBe(88_000);
    expect($('[data-bill]')).toBeNull();
    expect($('.exp-vip-sub')!.textContent).toBe('방장 김족제비 대표, 우수 회원');
    const g2 = game();
    g2.run.leadroom!.bill = { amount: 9_000, at: g2.run.settleNo };
    poke(g2);
    tap($('[data-bill-dash]'));
    expect(game().run.cash).toBe(88_000);
    expect(leadView(game())!.state).toBe('banned');
    expect($('.exp-vip-signal')!.textContent).toBe(LEAD.lines.kicked[0]);
    expect($('[data-room-foot]')!.children.length).toBe(0);
  });
  it('각서: 환불을 누르면 숨죽이는 사이를 지나 답이 온다. 방이 터지면 얼굴도 대화도 사라진다', () => {
    LEAD.vip.blowProb = 1;
    const g = joined();
    g.run.leadroom!.claim = { margin: 20_000, fee: 8_000, at: g.run.settleNo };
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    const ask = $('[data-claim-ask]') as HTMLButtonElement;
    expect(ask.textContent).toBe(LEAD.ui.claimAsk);
    tap(ask);
    expect(($('[data-claim-ask]') as HTMLButtonElement).disabled).toBe(true);
    expect($('[data-claim-ask]')!.textContent).toBe(LEAD.ui.claimWait);
    expect(leadView(game())!.state).toBe('open'); // 아직 아무 일도 없다
    act(() => { vi.advanceTimersByTime(REFUND_WAIT_MS + 20); });
    expect(leadView(game())!.state).toBe('blown');
    expect(game().run.cash).toBe(100_000);
    expect($('.exp-vip-signal')!.textContent).toBe(LEAD.lines.blown[0]);
    expect($('.exp-vip-avatar [data-face="gone"]')).toBeTruthy();
    expect($('.exp-vip-sub')!.textContent).toBe(LEAD.cast.gone);
    expect($$('.exp-vip-chat li').map((li) => li.textContent)).toEqual([LEAD.lines.left[0]]);
    expect($('[data-claim]')).toBeNull();
  });
  it('각서: 방이 안 터지면 위로금이 들어온다', () => {
    LEAD.vip.blowProb = 0;
    const g = joined();
    g.run.leadroom!.claim = { margin: 20_000, fee: 8_000, at: g.run.settleNo };
    set(g);
    mount(<PhoneInbox />);
    act(() => openInbox('room'));
    tap($('[data-claim-ask]'));
    act(() => { vi.advanceTimersByTime(REFUND_WAIT_MS + 20); });
    expect(game().run.cash).toBe(110_000);
    expect($('[data-claim]')).toBeNull();
  });
});

describe('머리의 봉투와 거래 탭의 띠', () => {
  it('머리의 봉투: 문자가 오기 전에는 칸이 없다. 새 문자가 오면 빨간 점, 누르면 문자함', () => {
    const g = grown();
    set(g);
    mount(<><InboxIcon /><PhoneInbox /></>);
    expect($('[data-hud-inbox]')).toBeNull();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    poke(g);
    expect($('[data-hud-inbox]')!.getAttribute('data-hud-inbox')).toBe('new');
    expect($('[data-hud-inbox] .pi-dot')).toBeTruthy();
    tap($('[data-hud-inbox]'));
    expect($('[data-deal="happy_hour"]')).toBeTruthy();
    act(() => closeInbox());
    expect($('[data-hud-inbox]')!.getAttribute('data-hud-inbox')).toBe('read');
    expect($('[data-hud-inbox] .pi-dot')).toBeNull();
  });
  it('거래 탭: 볼 것이 없으면 시세 줄은 원래 글 그대로다(새 칸이 늘지 않는다)', () => {
    set(grown());
    mount(<div className="pt-quote"><InboxMark>현재가</InboxMark></div>);
    expect($('.pt-quote')!.innerHTML).toBe('<span>현재가</span>');
  });
  it('거래 탭: 새 문자가 오면 띠가 6초 펼쳐졌다가 작은 봉투로 접힌다. 든 판이 있어도 화면을 덮지 않는다', () => {
    const g = grown();
    expect(open(g, { lev: 100, margin: 10_000 }).ok).toBe(true);
    set(g);
    mount(<><div className="pt-quote"><InboxMark>현재가</InboxMark></div><PhoneInbox /></>);
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    poke(g);
    const strip = $('[data-inbox-strip]')!;
    expect(strip.textContent).toBe('오소리 대부목돈 정리');
    expect(strip.querySelector('[data-face="boss"]')).toBeTruthy();
    expect($('[data-inbox-fold]')!.getAttribute('data-inbox-fold')).toBe('new');
    expect($('[data-inbox]')).toBeNull(); // 누르기 전에는 문자함이 열리지 않는다
    expect($('[role="dialog"]')).toBeNull();
    act(() => { vi.advanceTimersByTime(INBOX_STRIP_MS + 20); });
    expect($('[data-inbox-strip]')).toBeNull();
    expect($('[data-inbox-fold] .pi-dot')).toBeTruthy();
    tap($('[data-inbox-fold]'));
    expect($('[data-deal="credit_trim"]')).toBeTruthy();
    expect($('.pt-quote')!.innerHTML).toBe('<span>현재가</span>'); // 문자함이 열린 동안에는 봉투가 비킨다
  });
  it('거래 탭: 띠를 누르면 그 소식이 있는 칸으로 열린다. 문자가 끝나면 봉투도 사라진다', () => {
    const g = joined();
    A(g, { type: 'inboxRead', what: 'room' });
    set(g);
    mount(<><div className="pt-quote"><InboxMark>현재가</InboxMark></div><PhoneInbox /></>);
    expect($('[data-inbox-fold]')).toBeNull();
    expect(issuePick(g, { market: 'FLY', dir: 1, lev: 100 })).not.toBeNull();
    poke(g);
    expect($('[data-inbox-strip]')!.textContent).toBe('날다람쥐코인 롱 100배');
    expect($('[data-inbox-strip] [data-face="weasel"]')).toBeTruthy();
    tap($('[data-inbox-strip]'));
    expect($('[data-inbox]')!.getAttribute('data-inbox')).toBe('room');
    act(() => closeInbox());
    expect($('[data-inbox-fold]')!.getAttribute('data-inbox-fold')).toBe('read'); // 픽이 살아 있는 동안
    tickN(g, LEAD.pick.validSec);
    A(g, { type: 'inboxRead', what: 'room' });
    poke(g);
    expect($('.pt-quote')!.innerHTML).toBe('<span>현재가</span>');
  });
  it('시세 줄에 시장 사정이 적혀 있을 때는 그 글을 지우지 않고 봉투가 옆에 선다', () => {
    const g = grown();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    set(g);
    mount(<div className="pt-quote"><InboxMark keep>시장이 멈췄습니다</InboxMark></div>);
    expect($('.pt-quote span')!.textContent).toBe('시장이 멈췄습니다');
    expect($('[data-inbox-fold]')).toBeTruthy();
  });
});

describe('약속 중인 배율 눈금 (vm/trade.ts)', () => {
  it('얌전히 살기를 약속한 동안 50배 위 눈금은 잠기고, 까닭은 약속이다. 확인서 도장으로는 열리지 않는다', () => {
    const g = grown();
    const free = levRuler(g).filter((n) => n.locked).map((n) => n.lev);
    expect(free).toEqual([]);
    g.run.levCapOverride = { cap: 50, settlesLeft: 3 };
    const ruler = levRuler(g);
    expect(ruler.filter((n) => n.locked).map((n) => n.lev)).toEqual([100, 200]);
    for (const n of ruler.filter((x) => x.locked)) {
      expect(n.lockText).toBe('오소리와 약속했다. 정산 3번은 50배까지만.');
      expect(n.seal).toBe(false);
    }
    expect(orderPreview(g, 'FLY', 1, 100, 25).reason).toBe('오소리와 약속했다. 정산 3번은 50배까지만.');
    g.run.levCapOverride = { cap: 50, settlesLeft: 1 };
    expect(levRuler(g).find((n) => n.lev === 200)!.lockText).toBe('오소리와 약속했다. 정산 1번은 50배까지만.');
    delete g.run.levCapOverride;
    expect(levRuler(g).some((n) => n.locked)).toBe(false);
  });
  it('확인서를 안 쓴 생에서도 약속 중에는 도장 칸이 아니라 약속이 까닭이다', () => {
    const g = createLiteGame({ seed: 3 });
    liteAfterLoan(g);
    const before = levRuler(g).filter((n) => n.seal).map((n) => n.lev);
    expect(before.length).toBeGreaterThan(0); // 도장 한 번이면 열리는 칸이 있다
    g.run.levCapOverride = { cap: 50, settlesLeft: 2 };
    const sworn = levRuler(g).filter((n) => n.lev > 50);
    expect(sworn.every((n) => n.locked && !n.seal && n.lockText === '오소리와 약속했다. 정산 2번은 50배까지만.')).toBe(true);
  });
});

describe('끼운 자리 (LiteHud.tsx, Trade.tsx)', () => {
  /** 종목이 다 열린 기기에서 주문 화면을 띄운다 */
  const show = (g: GameState) => {
    setGuideOff(true);
    useLiteUnlock.setState({ trades: 99, queue: [] });
    useGame.getState().setGame(g);
    useUI.getState().setTrade({ market: 'FLY', lev: 10, sl: null, tp: null, slK: null, tpK: null });
    mount(<ProtoTrade />);
  };
  it('마을 탭의 머리: 문자가 온 뒤에 봉투 칸이 아이콘 줄 끝에 생긴다', () => {
    const g = grown();
    useProto.getState().setTab('map');
    set(g);
    mount(<LiteHud />);
    expect($('.lt-icons [data-hud-inbox]')).toBeNull();
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    poke(g);
    expect($('.lt-icons')!.lastElementChild!.getAttribute('data-hud-inbox')).toBe('new');
  });
  it('마을 탭의 정산 시계: 까마귀에게 시간을 사서 정산이 한 번 미뤄져도 띠가 거꾸로 가지 않는다', () => {
    const g = grown();
    useProto.getState().setTab('map');
    g.run.shark2Open = true;
    g.run.stats['borrow.shark2'] = 1;
    g.run.debts.shark1.principal = 900_000;
    g.run.cash = 6_000; // 낼 돈에 모자란다
    expect(offerDeal(g, 'crow_delay')).toBe(true);
    const before = g.run.settleIn;
    A(g, { type: 'deal', id: 'crow_delay', accept: true });
    expect(g.run.settleIn).toBeGreaterThan(before);
    set(g);
    mount(<LiteHud />);
    const bar = $('[data-lite-settle] > i') as HTMLElement;
    expect(bar.style.width).toBe('0%');
    expect($('[data-lite-settle]')!.getAttribute('data-lite-settle')).toBe(String(g.run.settleIn));
  });
  it('거래 탭: 문자가 없으면 시세 줄은 그대로다. 문자가 오면 시세 줄 안에 띠가 뜨고 주문 단추는 그대로 눌린다', () => {
    const g = grown();
    show(g);
    expect($('.pt-quote [data-inbox-fold]')).toBeNull();
    expect($$('.pt-quote > span').map((e) => e.textContent)).toContain('현재가');
    const kids = $('.pt-quote')!.children.length;
    expect(offerDeal(g, 'credit_trim')).toBe(true);
    poke(g);
    expect($('.pt-quote [data-inbox-strip]')!.textContent).toBe('오소리 대부목돈 정리');
    expect($('.pt-quote')!.children.length).toBe(kids + 1); // 가운데 글 자리에 봉투, 그 위에 띠 하나
    expect($('[role="dialog"]')).toBeNull();
    expect(($('.lt-submit') as HTMLButtonElement).disabled).toBe(false);
    act(() => { vi.advanceTimersByTime(INBOX_STRIP_MS + 20); });
    expect($('.pt-quote [data-inbox-strip]')).toBeNull();
    expect($('.pt-quote')!.children.length).toBe(kids);
  });
  it('거래 탭: 픽 카드에서 고른 쪽으로 방향 단추가 맞춰진다. 한 번 쓰고 잊는다', () => {
    show(grown());
    const dirs = () => $$('.lt-directions button').map((b) => b.getAttribute('aria-pressed'));
    expect(dirs()).toEqual(['true', 'false']);
    act(() => pickSide(-1));
    expect(dirs()).toEqual(['false', 'true']);
    expect(useInbox.getState().side).toBeNull();
    tap($$('.lt-directions button')[0]);
    expect(dirs()).toEqual(['true', 'false']);
  });
  it('거래 탭: 약속 중에 100배 눈금을 누르면 확인서가 아니라 약속을 말한다', () => {
    const g = grown();
    g.run.levCapOverride = { cap: 50, settlesLeft: 3 };
    show(g);
    expect($('.pt-ruler [data-lev="100"]')!.className).toContain('locked');
    expect($('.pt-ruler [data-lev="50"]')!.className).not.toContain('locked');
    tap($('.pt-ruler [data-lev="100"]'));
    expect($('.lt-consent')).toBeNull();
    expect($('.lt-feedback')!.textContent).toBe('오소리와 약속했다. 정산 3번은 50배까지만.');
    expect(useUI.getState().trade.lev).toBe(10);
  });
  it('거래 탭: 약속 중에는 약속보다 높은 배율로 든 판에 뒤집기 단추가 없다(닫히기만 하고 반대쪽은 못 여니까)', () => {
    const g = grown();
    g.run.skill = { ...(g.run.skill ?? {}), A3b: 1 };
    kitOn(g); // 뒤집기는 완납 선물(U-90)
    expect(open(g, { lev: 100 }).ok).toBe(true);
    show(g);
    expect($('[data-flip]')).toBeTruthy();
    g.run.levCapOverride = { cap: 50, settlesLeft: 3 };
    poke(g);
    expect($('[data-flip]')).toBeNull();
    expect(game().run.positions.FLY).toBeTruthy();
  });
  it('거래 탭: 번개 해피아워 동안 수수료 칸에 돈이 적히지 않는다', () => {
    const g = grown();
    show(g);
    const fee = () => $('.lt-fee')?.textContent ?? '';
    expect(fee()).toContain('수수료');
    expect(fee()).not.toContain('무료');
    expect(offerDeal(g, 'happy_hour')).toBe(true);
    A(g, { type: 'deal', id: 'happy_hour', accept: true });
    poke(g);
    expect(fee()).toBe('수수료 무료');
  });
});
