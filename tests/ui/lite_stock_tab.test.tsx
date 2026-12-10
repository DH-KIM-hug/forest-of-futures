// @vitest-environment happy-dom
// 재미 확장 4단계의 화면 쪽(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 3번): 숲속 증권 탭.
// 맨 위 한 줄(주식, 배당, 생활비), 갈래 셋(배당주, 숲 기관, 작전주), 종목 카드와 단추 넷(1주, 10주, 현금 50%, 전량 매도).
// 규칙은 tests/engine/lite_stocks.test.ts.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { STOCK_EARN, stockEarnOn } from '../../src/engine/stockFx';
import { STOCKS, stockById, stockState, stocksDay, stocksRoll } from '../../src/engine/stocks';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { StockTab } from '../../src/ui/proto/StockTab';
import { A, settleOnce, tickN } from '../engine/helpers';

const DEFS0 = JSON.stringify(STOCKS);

/** 빚을 다 갚은 살림, 값이 안 움직이는 장 */
function rich(cash = 3_000_000): GameState {
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = cash;
  stockState(g);
  for (const d of STOCKS) { d.scale = 0; if (d.mood) d.mood.p = 0; if (d.lab) { d.lab.pass.p = 0; d.lab.dilute.p = 0; d.lab.delist.p = 0; } }
  return g;
}

let host: HTMLDivElement;
let root: Root;
const mount = (el: React.ReactElement) => act(() => { root.render(el); });
const tap = (el: Element | null | undefined) => { expect(el).toBeTruthy(); act(() => { (el as HTMLElement).click(); }); };
const $ = (sel: string) => host.querySelector(sel);
const $$ = (sel: string) => [...host.querySelectorAll(sel)];
const set = (g: GameState) => act(() => { useGame.getState().setGame(g); });
const poke = (g: GameState) => act(() => { useGame.getState().setGame({ ...g }); });
const game = () => useGame.getState().g;
const card = (id: string) => $(`[data-stock="${id}"]`);
const btn = (id: string, k: string) => card(id)?.querySelector(`[data-stock-btn="${k}"]`) as HTMLButtonElement | null;
const group = (id: string) => tap($(`[data-stock-group="${id}"]`));
const show = (g: GameState) => { set(g); mount(<StockTab />); };

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'stock' });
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
  (JSON.parse(DEFS0) as typeof STOCKS).forEach((d, i) => Object.assign(STOCKS[i], d));
});

describe('맨 위 한 줄과 갈래', () => {
  it('주식 평가액, 다음 정산의 배당, 생활비가 나란히 있다', () => {
    const g = rich();
    A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 40 });
    settleOnce(g);
    show(g);
    expect($('[data-stock-tab]')?.getAttribute('aria-label')).toBe('숲속 증권');
    expect($('[data-stock-value]')?.getAttribute('data-stock-value')).toBe('400000');
    expect($('[data-stock-value]')?.textContent).toContain('400,000');
    expect($('[data-stock-div]')?.textContent).toContain('+1,800');
    expect($('[data-stock-living]')?.textContent).toContain('−1,000');
  });

  it('갈래 셋: 처음은 배당주, 누르면 숲 기관과 작전주', () => {
    show(rich());
    expect($$('[data-stock-group]').map((b) => b.textContent)).toEqual(['배당주', '숲 기관', '작전주']);
    expect($$('[data-stock]').map((c) => c.getAttribute('data-stock'))).toEqual(['PWR', 'REIT', 'NUT']);
    group('inst');
    expect($$('[data-stock]').map((c) => c.getAttribute('data-stock'))).toEqual(['BDR', 'FRX', 'ACN']);
    expect($('[data-stock-group="inst"]')?.getAttribute('aria-selected')).toBe('true');
    group('meme');
    expect($$('[data-stock]').map((c) => c.getAttribute('data-stock'))).toEqual(['FLYB', 'CROW']);
  });

  it('카드에는 이름, 값, 등락, 지난 값 그림, 주당 배당금이 있다', () => {
    const g = rich();
    // 지난 정산 값 9,900 에서 이번 1분 동안 걸어 지금 10,200 이다(U-84): 값과 등락은 그 초의 값, 그림은 지난 정산 값들 + 지금 값
    g.run.stocks!.q.PWR = { px: 9_900, hist: [10_000, 9_900], w: Math.log(10_200 / 9_900) };
    show(g);
    const c = card('PWR')!;
    expect(c.querySelector('.sk-name')?.textContent).toBe('숲속 전력공사');
    expect(c.querySelector('[data-stock-px]')?.textContent).toBe('10,200');
    expect(c.querySelector('[data-stock-chg]')?.textContent).toBe('+3.0%');
    expect(c.querySelector('[data-stock-chg]')?.getAttribute('data-dir')).toBe('up');
    expect(c.querySelector('svg.sk-spark polyline')?.getAttribute('points')?.split(' ').length).toBe(3);
    expect(c.querySelector('[data-stock-rate]')?.textContent).toBe('주당 배당 45'); // 값이 움직여도 그대로다(U-86)
  });

  it('가진 종목에는 수익률이 붙는다(숲 기관 증서도). 안 가진 종목에는 없다', () => {
    const g = rich();
    A(g, { type: 'stock', op: 'buy', id: 'PWR', qty: 10 }); // 10,000 에 10주
    A(g, { type: 'stock', op: 'buy', id: 'BDR', qty: 5 }); // 20,000 에 5주
    g.run.stocks!.q.PWR.w = Math.log(1.05); // 10,500
    g.run.stocks!.q.BDR.w = Math.log(0.9); // 18,000
    show(g);
    expect(card('PWR')?.querySelector('[data-stock-own]')?.textContent).toBe('10주 105,000 수익률 +5.0%');
    expect(card('PWR')?.querySelector('[data-stock-ret]')?.getAttribute('data-dir')).toBe('up');
    expect(card('REIT')?.querySelector('[data-stock-ret]')).toBeNull();
    group('inst');
    expect(card('BDR')?.querySelector('[data-stock-own]')?.textContent).toBe('5주 90,000 수익률 −10.0%');
    expect(card('BDR')?.querySelector('[data-stock-ret]')?.getAttribute('data-dir')).toBe('down');
  });

  it('그날 아침 발표된 실적이 주당 배당 옆에 붙는다(숲 기관 증서도). 발표가 없는 날과 바이오에는 없다(U-87)', () => {
    const day = (k: number) => new Date(Date.parse(STOCK_EARN.epoch + 'T00:00:00Z') + k * 86_400_000).toISOString().slice(0, 10);
    const pct = (x: number) => { const r = Math.round(x * 1000) / 10 + 0; return (r < 0 ? '−' : '+') + Math.abs(r).toFixed(1) + '%'; };
    // 전력공사와 오소리 대부의 실적이 서로 다른 쪽으로 움직인 날
    let k = 1;
    while (Math.sign(Math.round(stockEarnOn('PWR', day(k)).chg * 1000)) * Math.sign(Math.round(stockEarnOn('BDR', day(k)).chg * 1000)) !== -1) k++;
    const g = rich();
    show(g);
    expect($$('[data-stock-earn]')).toHaveLength(0); // 기준일: 발표가 아직 없다
    g.run.stocks!.earnDay = day(k);
    poke(g);
    const pwr = stockEarnOn('PWR', day(k));
    expect(card('PWR')?.querySelector('[data-stock-earn]')?.textContent).toBe(`실적 ${pct(pwr.chg)}`);
    expect(card('PWR')?.querySelector('[data-stock-earn]')?.getAttribute('data-dir')).toBe(pwr.chg < 0 ? 'down' : 'up');
    expect(card('PWR')?.querySelector('[data-stock-rate]')?.textContent).toBe(`주당 배당 ${pwr.dps.toLocaleString('ko-KR')}`);
    group('inst');
    const bdr = stockEarnOn('BDR', day(k));
    expect(card('BDR')?.querySelector('.exp-cert-stake-head [data-stock-earn]')?.textContent).toBe(`실적 ${pct(bdr.chg)}`);
    expect(card('BDR')?.querySelector('[data-stock-earn]')?.getAttribute('data-dir')).toBe(bdr.chg < 0 ? 'down' : 'up');
    expect(card('BDR')?.querySelector('.exp-cert-stake-head [data-stock-rate]')?.textContent).toBe(`주당 배당 ${bdr.dps.toLocaleString('ko-KR')}`);
    group('meme');
    expect(card('FLYB')?.querySelector('[data-stock-earn]')).toBeNull();
    expect(card('CROW')?.querySelector('[data-stock-earn]')).not.toBeNull();
  });

  it('발표가 나면 소식 한 줄: 오늘 아침 실적 발표(U-87)', () => {
    const g = rich();
    stocksDay(g, STOCK_EARN.epoch);
    show(g);
    expect($('[data-stock-news]')).toBeNull();
    stocksDay(g, new Date(Date.parse(STOCK_EARN.epoch + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10));
    poke(g);
    expect($('[data-stock-news]')?.getAttribute('data-stock-news')).toBe('earn');
    expect($('[data-stock-news]')?.textContent).toBe('오늘 아침 실적 발표');
  });

  it('카드의 값과 등락은 정산 전에도 1초마다 바뀐다(U-84)', () => {
    const g = rich();
    stockById.PWR.scale = 1; // 이 시험만 전력공사의 값이 움직이는 장
    show(g);
    const seen = new Set<string>();
    for (let i = 0; i < 10; i++) {
      tickN(g, 1);
      poke(g);
      const c = card('PWR')!;
      seen.add(`${c.querySelector('[data-stock-px]')?.textContent} ${c.querySelector('[data-stock-chg]')?.textContent}`);
    }
    expect(g.run.settleNo).toBe(0);
    expect(seen.size).toBeGreaterThanOrEqual(5);
    // 움직이지 않는 장의 종목은 그대로다
    expect(card('NUT')!.querySelector('[data-stock-px]')?.textContent).toBe('50,000');
  });

  it('화면 글에 가운데점이 없다', () => {
    const g = rich();
    A(g, { type: 'stock', op: 'buy', id: 'BDR', qty: 51 });
    settleOnce(g);
    show(g);
    for (const k of ['div', 'inst', 'meme']) { group(k); expect(host.textContent).not.toContain('·'); }
  });
});

describe('단추 넷', () => {
  it('1주, 10주, 현금 50%, 전량 매도', () => {
    show(rich(1_000_000));
    tap(btn('PWR', 'buy1'));
    expect(game().run.stocks!.own.PWR.qty).toBe(1);
    expect(game().run.cash).toBe(990_000);
    expect($('[data-stock-msg]')?.textContent).toBe('숲속 전력공사 1주 샀다. 배당은 다음 정산부터.');
    tap(btn('PWR', 'buy10'));
    expect(game().run.stocks!.own.PWR.qty).toBe(11);
    tap(btn('PWR', 'buyHalf'));
    expect(game().run.stocks!.own.PWR.qty).toBe(11 + 44); // 손의 89만의 절반
    expect(card('PWR')?.querySelector('[data-stock-own]')?.textContent).toContain('55주');
    tap(btn('PWR', 'sellAll'));
    expect(game().run.stocks!.own.PWR).toBeUndefined();
    expect(game().run.cash).toBe(1_000_000);
    expect($('[data-stock-msg]')?.textContent).toBe('숲속 전력공사 55주 팔았다. +0');
  });

  it('살 돈이 없으면 사는 단추가, 가진 것이 없으면 파는 단추가 꺼져 있다', () => {
    show(rich(15_000));
    expect(btn('PWR', 'buy1')?.disabled).toBe(false);
    expect(btn('PWR', 'buy10')?.disabled).toBe(true);
    expect(btn('PWR', 'buyHalf')?.disabled).toBe(true); // 7,500 으로는 한 주도 못 산다
    expect(btn('PWR', 'sellAll')?.disabled).toBe(true);
    expect(btn('NUT', 'buy1')?.disabled).toBe(true);
    tap(btn('PWR', 'buy1'));
    expect(btn('PWR', 'sellAll')?.disabled).toBe(false);
    expect(btn('PWR', 'buy1')?.disabled).toBe(true);
  });

  it('배당이 없는 종목을 사면 배당 이야기를 하지 않는다', () => {
    show(rich());
    group('meme');
    tap(btn('FLYB', 'buy10'));
    expect($('[data-stock-msg]')?.textContent).toBe('날다람쥐 바이오 10주 샀다.');
    expect(card('FLYB')?.querySelector('[data-stock-rate]')).toBeNull();
  });
});

describe('숲 기관의 주권', () => {
  it('지분 눈금이 차고, 정산을 넘기면 대주주 인장이 찍힌다', () => {
    const g = rich();
    show(g);
    group('inst');
    expect(card('BDR')?.classList.contains('exp-cert')).toBe(true);
    for (let i = 0; i < 5; i++) tap(btn('BDR', 'buy10'));
    tap(btn('BDR', 'buy1'));
    expect(card('BDR')?.querySelector('.exp-cert-stake-head')?.textContent).toContain('지분 51.0%');
    expect(card('BDR')?.querySelector('.exp-cert-seal')).toBeNull(); // 방금 산 주식으로는 아직
    const g2 = game();
    settleOnce(g2);
    poke(g2);
    expect(card('BDR')?.querySelector('.exp-cert-seal')?.textContent).toContain('대주주');
    expect(card('BDR')?.querySelector('.exp-cert-plaque')?.textContent).toBe('다로미 산하');
    expect($('[data-stock-news]')?.textContent).toBe('오소리 대부, 대주주 취임');
  });

  it('현금 50% 는 남은 주식까지만 산다', () => {
    show(rich(10_000_000));
    group('inst');
    tap(btn('ACN', 'buyHalf'));
    expect(game().run.stocks!.own.ACN.qty).toBe(100);
    expect(btn('ACN', 'buy1')?.disabled).toBe(true);
    expect(btn('ACN', 'buyHalf')?.disabled).toBe(true);
  });

  it('거래소의 대주주는 명패가 「다로미 거래소」다', () => {
    const g = rich(10_000_000);
    A(g, { type: 'stock', op: 'buy', id: 'FRX', qty: 51 });
    settleOnce(g);
    show(g);
    group('inst');
    expect(card('FRX')?.querySelector('.exp-cert-plaque')?.textContent).toBe('다로미 거래소');
  });

  it('신문의 대주주는 실을 한 줄을 적는다', () => {
    const g = rich();
    A(g, { type: 'stock', op: 'buy', id: 'ACN', qty: 51 });
    show(g);
    group('inst');
    expect($('[data-stock-ad]')).toBeNull();
    settleOnce(g);
    poke(g);
    const input = $('[data-stock-ad] input') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.maxLength).toBe(20);
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
      setter.call(input, '다로미는 팔지 않는다');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    tap($('[data-stock-ad] button'));
    expect(game().family.stockBadges?.paperAd).toBe('다로미는 팔지 않는다');
    expect($('[data-stock-msg]')?.textContent).toBe('다음 신문부터 실려요.');
  });
});

describe('작전주', () => {
  it('상장폐지된 종목은 거래 정지. 받은 휴지조각 증서가 남는다', () => {
    const g = rich();
    A(g, { type: 'stock', op: 'buy', id: 'FLYB', qty: 10 });
    stockById.FLYB.lab!.delist.p = 1;
    stocksRoll(g);
    stockById.FLYB.lab!.delist.p = 0;
    show(g);
    group('meme');
    expect(card('FLYB')?.getAttribute('data-out')).toBe('true');
    expect(card('FLYB')?.querySelector('[data-stock-out]')?.textContent).toBe('거래 정지');
    expect(btn('FLYB', 'buy1')?.disabled).toBe(true);
    expect(card('FLYB')?.querySelector('[data-stock-paper]')?.textContent).toBe('휴지조각 증서 1장');
    expect($('[data-stock-news]')?.textContent).toBe('날다람쥐 바이오, 상장폐지');
  });
});
