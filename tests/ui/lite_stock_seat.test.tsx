// @vitest-environment happy-dom
// 재미 확장 4단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 3번): 숲 기관의 대주주가 되면 화면 세 곳이 달라진다.
// 오소리 대부 51%: 대출 탭의 오소리가 「회장님」이라 부르고 이자를 반만 받는다.
// FRX 숲거래소 51%: 거래소가 「다로미 거래소」가 되고 수익 인증서에 「대주주」 금박 도장이 찍힌다.
// 도토리일보 51%: 신문 맨 아래에 내가 적은 한 줄이 실린다.
// 그리고 내 주식의 소식은 있던 알림 줄에 한 줄로 온다(거래 탭에 새 칸을 두지 않는다).
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { interestDue } from '../../src/engine/selectors';
import { STOCKS, stockById, stockOnLiq, stockState, stocksRoll } from '../../src/engine/stocks';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { houseName, houseText } from '../../src/ui/proto/house';
import { LiteDayNote } from '../../src/ui/proto/lite/LiteDayNote';
import { LiteLoan } from '../../src/ui/proto/lite/LiteLoan';
import { useProto } from '../../src/ui/proto/protoStore';
import { cardHouse, cardTitle, ownerSeal, type CardData } from '../../src/ui/proto/shareCard';
import { StockWatch, stockAlerts } from '../../src/ui/proto/stockWatch';
import { movieTitle } from '../../src/ui/proto/tradeMovie';
import { noteClose, say } from '../../src/ui/proto/watch';
import { A, settleOnce } from '../engine/helpers';

// 신문을 펴면 파산 소식을 읽으러 간다: 시험에서는 운영 서버에 닿지 않게 막는다
vi.mock('../../src/net/rankingIo', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/net/rankingIo')>()),
  getRank: vi.fn(async () => ({ rows: [], clusters: [] })),
  getRecentNow: vi.fn(async () => ({ rows: [], clusters: [] })),
  postEvent: vi.fn(async () => ({ status: 200, body: { ok: true } })),
}));

const DEFS0 = JSON.stringify(STOCKS);

/** 값이 안 움직이는 장의 살림. debt = 오소리 빚 */
function rich(cash = 6_000_000, debt = 0): GameState {
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = debt;
  g.run.cash = cash;
  stockState(g);
  for (const d of STOCKS) { d.scale = 0; if (d.mood) d.mood.p = 0; if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; } }
  return g;
}
/** 그 기관의 대주주(51주를 사고 정산을 한 번 넘겼다) */
function seat(g: GameState, id: string): GameState {
  expect(A(g, { type: 'stock', op: 'buy', id, qty: 51 }).ok).toBe(true);
  settleOnce(g);
  return g;
}

let host: HTMLDivElement;
let root: Root;
const mount = (el: React.ReactElement) => act(() => { root.render(el); });
const $ = (sel: string) => host.querySelector(sel);
const set = (g: GameState) => act(() => { useGame.getState().setGame(g); });
const poke = (g: GameState) => act(() => { useGame.getState().setGame({ ...g }); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map', toast: null, profit: null, profitQueue: [] });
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
  (JSON.parse(DEFS0) as typeof STOCKS).forEach((d, i) => Object.assign(STOCKS[i], d));
});

describe('오소리 대부의 대주주: 회장님', () => {
  it('대출 탭의 오소리 줄에 「회장님」 한 줄이 붙고, 이자가 반으로 적힌다', () => {
    const g = rich(6_000_000, 400_000);
    set(g);
    mount(<LiteLoan />);
    expect($('[data-loan-chair]')).toBeNull();
    expect($('[data-loan-row="shark1"] [data-loan-int]')?.getAttribute('data-loan-int')).toBe('3200');
    seat(g, 'BDR');
    poke(g);
    expect(interestDue(g, 'shark1')).toBe(1_600);
    expect($('[data-loan-row="shark1"] [data-loan-chair]')?.textContent).toBe('회장님, 이자는 반만 받겠습니다.');
    expect($('[data-loan-row="shark1"] [data-loan-int]')?.getAttribute('data-loan-int')).toBe('1600');
  });

  it('지분을 팔아 51% 아래로 내려가면 그 줄은 사라진다', () => {
    const g = seat(rich(6_000_000, 400_000), 'BDR');
    set(g);
    mount(<LiteLoan />);
    expect($('[data-loan-chair]')).toBeTruthy();
    expect(A(g, { type: 'stock', op: 'sell', id: 'BDR', qty: 1 }).ok).toBe(true);
    poke(g);
    expect($('[data-loan-chair]')).toBeNull();
  });

  it('빚이 없으면 다시 빌리라고 꼬신다: 주식은 빚을 다 갚아야 열리니 「이자 반」은 다시 빌릴 때의 얘기다(U-83)', () => {
    const g = seat(rich(6_000_000, 0), 'BDR');
    set(g);
    mount(<LiteLoan />);
    expect($('[data-loan-row="shark1"] [data-loan-chair]')?.textContent).toBe('회장님, 또 쓰실 일 있으면 이자는 반만 받겠습니다.');
    expect(stockById.BDR.line).toBe('51% 면 다시 빌릴 때 이자가 반이다.');
  });
});

describe('거래소의 대주주: 다로미 거래소', () => {
  const card: CardData = { kind: 'tp', coin: '날다람쥐코인', dir: 1, lev: 100, entry: 100, exit: 101, roe: 100, margin: 10_000, pnl: 10_000, heldSec: 30, wins: 1, closes: 1, gen: 1, date: new Date(0) };

  it('거래소의 이름', () => {
    const g = rich();
    expect(houseName(g.run)).toBe('FRX 숲거래소');
    expect(houseText('[FRX 숲거래소] 확인서 받았어요.', g.run)).toBe('[FRX 숲거래소] 확인서 받았어요.');
    seat(g, 'FRX');
    expect(houseName(g.run)).toBe('다로미 거래소');
    expect(houseText('[FRX 숲거래소] 확인서 받았어요.', g.run)).toBe('[다로미 거래소] 확인서 받았어요.');
  });

  it('바뀌는 것은 거래소가 보낸 머리말과 보낸 이 이름뿐이다. 같은 이름의 주식은 그대로다(주식 탭의 이름과 어긋나지 않게)', () => {
    const g = seat(rich(), 'FRX');
    expect(houseText('FRX 숲거래소', g.run)).toBe('다로미 거래소');
    expect(houseText('정산에 모자라 FRX 숲거래소 급매', g.run)).toBe('정산에 모자라 FRX 숲거래소 급매');
    expect(houseText('[숲속 증권] FRX 숲거래소 급등', g.run)).toBe('[숲속 증권] FRX 숲거래소 급등');
    set(g);
    say('정산에 모자라 FRX 숲거래소 급매');
    expect(useProto.getState().toast).toBe('정산에 모자라 FRX 숲거래소 급매');
    act(() => { vi.advanceTimersByTime(12_000); });
    expect(useProto.getState().toast).toBeNull();
  });

  it('거래소가 보내는 알림의 머리말이 바뀐다', () => {
    const g = seat(rich(), 'FRX');
    set(g);
    say('[FRX 숲거래소] 확인서 받았어요.');
    expect(useProto.getState().toast).toBe('[다로미 거래소] 확인서 받았어요.');
    act(() => { vi.advanceTimersByTime(12_000); }); // 알림 줄을 비워 둔다(다음 시험이 같은 줄을 쓴다)
    expect(useProto.getState().toast).toBeNull();
  });

  it('수익 인증서: 머리띠의 거래소 이름이 바뀌고 「대주주」 금박 도장이 찍힌다. 청산 확인서에는 도장이 없다', () => {
    expect(cardHouse(card)).toBe('FRX 숲거래소 선물');
    expect(ownerSeal(card)).toBeNull();
    const mine = { ...card, house: '다로미 거래소' };
    expect(cardHouse(mine)).toBe('다로미 거래소 선물');
    expect(ownerSeal(mine)).toBe('대주주');
    expect(cardTitle(mine)).toBe('수익 인증서');
    const lost = { ...mine, kind: 'liq' as const, pnl: -10_000 };
    expect(ownerSeal(lost)).toBeNull();
    expect(cardTitle(lost)).toBe('다로미 거래소 청산 확인서');
    expect(cardTitle({ ...lost, house: undefined })).toBe('숲거래소 청산 확인서');
  });

  it('거래 영상의 머리띠에도 거래소 이름이 적힌다', () => {
    expect(movieTitle(card)).toBe('숲거래소 거래 일지');
    expect(movieTitle({ ...card, house: '다로미 거래소' })).toBe('다로미 거래소 거래 일지');
  });

  it('판이 끝날 때 만든 인증서에 그때의 거래소 이름이 적힌다', () => {
    const close = { market: 'FLY', dir: 1 as const, lev: 100, roe: 100, pnl: 10_000, margin: 10_000, entry: 5, exit: 5.1, heldSec: 20, gen: 1, kind: 'tp' as const };
    set(rich());
    noteClose(close);
    expect(useProto.getState().profit?.house).toBeUndefined();
    set(seat(rich(), 'FRX'));
    noteClose(close);
    expect(useProto.getState().profit?.house).toBe('다로미 거래소');
  });
});

describe('도토리일보의 사주: 광고 한 줄', () => {
  it('대주주가 적은 한 줄이 신문 맨 아래에 실린다. 적지 않았으면 없다', () => {
    const g = seat(rich(), 'ACN');
    set(g);
    mount(<LiteDayNote />);
    expect($('[data-daynote-ad]')).toBeNull();
    expect($('[data-daynote-owner]')?.textContent).toBe('사주 다로미');
    expect(A(g, { type: 'stockAd', text: '다로미는 팔지 않는다' }).ok).toBe(true);
    poke(g);
    expect($('[data-daynote-ad]')?.textContent).toBe('[광고] 다로미는 팔지 않는다');
  });

  it('광고에 적은 글자는 그대로 실린다(달러 기호가 틀의 자리 표시로 읽히지 않는다)', () => {
    const g = seat(rich(), 'ACN');
    expect(A(g, { type: 'stockAd', text: "수익 $& 보장 $' $1" }).ok).toBe(true);
    set(g);
    mount(<LiteDayNote />);
    expect($('[data-daynote-ad]')?.textContent).toBe("[광고] 수익 $& 보장 $' $1");
  });

  it('지분을 잃으면 적어 둔 한 줄도 사주 이름도 실리지 않는다', () => {
    const g = seat(rich(), 'ACN');
    A(g, { type: 'stockAd', text: '다로미는 팔지 않는다' });
    A(g, { type: 'stock', op: 'sell', id: 'ACN', qty: 10 });
    set(g);
    mount(<LiteDayNote />);
    expect($('[data-daynote-ad]')).toBeNull();
    expect($('[data-daynote-owner]')).toBeNull();
  });
});

describe('내 주식의 소식 (stockWatch.ts)', () => {
  it('대주주 취임은 그 기관의 인사 한 줄로 온다', () => {
    const g = rich();
    expect(stockAlerts(g, 0)).toEqual([]);
    seat(g, 'BDR');
    expect(stockAlerts(g, 0).map((a) => a.text)).toEqual(['오소리 대부: 회장님 오셨습니까!']);
    expect(stockAlerts(g, g.run.stocks!.newsSeq)).toEqual([]);
  });

  it('가진 종목의 소식만 온다: 상장폐지, 급매, 급등', () => {
    const g = rich();
    stockById.FLYB.lab!.delist.p = 1;
    stocksRoll(g);
    expect(stockAlerts(g, 0)).toEqual([]); // 안 가진 종목의 상장폐지
    const h = rich();
    A(h, { type: 'stock', op: 'buy', id: 'FLYB', qty: 10 });
    A(h, { type: 'stock', op: 'buy', id: 'CROW', qty: 10 });
    stockById.FLYB.lab!.delist.p = 1;
    stocksRoll(h);
    stockById.FLYB.lab!.delist.p = 0;
    expect(stockAlerts(h, 0).map((a) => a.text)).toEqual(['날다람쥐 바이오, 상장폐지. 휴지조각 증서 한 장.']);
    const seq = h.run.stocks!.newsSeq;
    stockOnLiq(h, 50_000);
    expect(stockAlerts(h, seq).map((a) => a.text)).toEqual(['까마귀 물류, 드럼통 물량 폭증!']);
  });

  it('지킴이가 판을 지켜보다가 새 소식을 알림 줄에 낸다. 불러온 판의 옛 소식은 다시 말하지 않는다', () => {
    const shown: string[] = [];
    const stop = useProto.subscribe((s) => { if (s.toast && shown.at(-1) !== s.toast) shown.push(s.toast); });
    const wait = () => act(() => { vi.advanceTimersByTime(12_000); });
    const g = rich();
    set(g);
    mount(<StockWatch />);
    wait();
    shown.length = 0;
    seat(g, 'BDR');
    poke(g);
    wait();
    expect(shown).toEqual(['오소리 대부: 회장님 오셨습니까!']);
    // 다른 판을 불러온다: 그 판에 남아 있던 취임 소식은 조용하다
    const h = seat(rich(), 'ACN');
    h.run.seed = 99;
    set(h);
    wait();
    expect(shown).toEqual(['오소리 대부: 회장님 오셨습니까!']);
    // 그 판에서 새로 생긴 소식은 온다
    A(h, { type: 'stock', op: 'buy', id: 'CROW', qty: 10 });
    stockOnLiq(h, 50_000);
    poke(h);
    wait();
    expect(shown.at(-1)).toBe('까마귀 물류, 드럼통 물량 폭증!');
    stop();
  });

  it('소식의 차례 번호를 돌려준다(본 데까지를 적어 두려고)', () => {
    const g = seat(rich(), 'ACN');
    const [a] = stockAlerts(g, 0);
    expect(a.n).toBe(g.run.stocks!.newsSeq);
    expect(a.text).toContain('도토리일보');
  });
});
