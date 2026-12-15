// @vitest-environment happy-dom
// 완납 선물(U-90)의 화면 쪽: 첫 완납에 거래 화면의 새 단추가 생기고 한 번 반짝인다. 오소리 대부의 한 줄, 손절 칸의 기본값 −50. 규칙은 tests/engine/payoff_kit.test.ts.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiteGame } from '../../src/engine/lite';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { startWatch } from '../../src/ui/proto/watch';
import { ProtoTrade } from '../../src/ui/proto/Trade';
import { payAt } from '../../src/ui/proto/loanActs';
import { setGuideOff } from '../../src/ui/proto/guide';
import { useLiteUnlock } from '../../src/ui/proto/lite/liteUnlock';
import { useUI } from '../../src/ui/uiStore';
import { A, openFutures, tickN } from '../engine/helpers';

let host: HTMLDivElement;
let root: Root;
const $ = (sel: string) => host.querySelector(sel);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'phone' });
  setGuideOff(true);
  useLiteUnlock.setState({ trades: 99, queue: [] });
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
});

/** 빚 30만이 남은 판: 갚을 돈은 손에 있고, 이익 중인 FLY 10배 판 하나를 들고 있다 */
function start(withPosition = true) {
  const g = createLiteGame();
  openFutures(g);
  g.run.cash = 1_000_000;
  if (withPosition) {
    const p = g.run.prices.FLY;
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
    tickN(g, 1, { FLY: p * 1.05 });
  }
  useGame.getState().setGame(g);
  startWatch();
  useUI.getState().setTrade({ market: 'FLY', lev: 10, sl: null, tp: null, slK: null, tpK: null });
}
const payOff = () => act(() => { payAt('shark1', 'all', () => {}); });
const mount = () => act(() => { root.render(<ProtoTrade />); });
const remount = () => {
  act(() => root.unmount());
  root = createRoot(host);
  mount();
};

it('완납 전 거래 화면에는 반 익절 단추가 없고, 완납 뒤에는 있다', () => {
  start();
  mount();
  expect($('[data-half]')).toBeNull();
  expect($('[data-zoom]')).toBeNull();
  payOff();
  expect($('[data-half]')).toBeTruthy();
  expect($('[data-zoom]')).toBeTruthy();
  // 완납 뒤 처음 그릴 때 새 단추가 한 번 반짝인다. 다시 그리면 반짝이지 않는다
  expect($('[data-half]')!.classList.contains('kit-new')).toBe(true);
  remount();
  expect($('[data-half]')).toBeTruthy();
  expect($('[data-half]')!.classList.contains('kit-new')).toBe(false);
});

it('새 단추의 반짝임은 2초 뒤에 끝나고, 그 뒤에 새로 나타난 단추는 반짝이지 않는다', () => {
  // 완납으로 전광판이 풀린 뒤 판을 닫으면 주간 순위 칩(WeekGapChip)이 서버에 묻는다: 시험은 바깥에 나가지 않는다
  vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
  start();
  mount();
  payOff();
  expect($('[data-half]')!.classList.contains('kit-new')).toBe(true);
  act(() => { vi.advanceTimersByTime(2000); });
  expect($('[data-half]')!.classList.contains('kit-new')).toBe(false);
  // 판을 닫으면 쪼개 넣기가, 새 판을 열면 반 익절이 나타난다: 같은 화면이 떠 있는 채로
  act(() => { expect(useGame.getState().act({ type: 'close', market: 'FLY' }).ok).toBe(true); });
  expect($('[data-split]')).toBeTruthy();
  expect($('[data-split]')!.classList.contains('kit-new')).toBe(false);
  act(() => { expect(useGame.getState().act({ type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true); });
  expect($('[data-half]')).toBeTruthy();
  expect($('[data-half]')!.classList.contains('kit-new')).toBe(false);
});

it('완납 장면에 오소리 대부의 한 줄', () => {
  start(false);
  payOff();
  const clear = useProto.getState().scenes.find((sc) => sc.id === 'clear')!;
  expect(clear.lines.some((l) => l.who === 'boss' && l.text === '완납 손님 전용 단추요. 이제 선수시네.')).toBe(true);
});

it('완납 직후 거래 화면의 손절 칸이 −50', () => {
  start(false);
  expect(useUI.getState().trade.sl).toBeNull();
  payOff();
  expect(useUI.getState().trade.sl).toBe(-50);
});
