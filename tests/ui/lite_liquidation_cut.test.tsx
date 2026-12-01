// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { liqPrice, processPrice } from '../../src/engine/futures';
import { useGame } from '../../src/store/gameStore';
import { useUI } from '../../src/ui/uiStore';
import { fx } from '../../src/ui/proto/fx';
import { setGuideOff } from '../../src/ui/proto/guide';
import { ProtoTrade } from '../../src/ui/proto/Trade';
import { startWatch } from '../../src/ui/proto/watch';
import { useProto } from '../../src/ui/proto/protoStore';
import { LiteCuts } from '../../src/ui/proto/lite/LiteCuts';
import { MangaCut } from '../../src/ui/proto/lite/MangaCut';
import { A, bare, clone, openFutures } from '../engine/helpers';

let root: Root;
const cut = (kind: string) => document.querySelector(`[data-cut="${kind}"]`);

beforeEach(() => {
  vi.useFakeTimers();
  setGuideOff(true);
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it.each([0, 1900])('C2 발동 %i ms 뒤에 강제 청산되면 결과와 C3가 동시에 뜬다', elapsed => {
  const g = bare();
  openFutures(g);
  expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 5, margin: 10000, sl: null, tp: null }).ok).toBe(true);
  const liq = liqPrice(g.run.positions.FLY);
  g.run.prices.FLY = liq * 1.001;
  useGame.getState().setGame(g);
  useProto.getState().patch({ tutorial: 'done', tab: 'phone', scenes: [], loanTaken: true });
  useUI.getState().setTrade({ market: 'FLY' });
  startWatch();
  act(() => root.render(<><MangaCut trading /><LiteCuts /><ProtoTrade /></>));
  expect(cut('near')).toBeTruthy();
  act(() => vi.advanceTimersByTime(elapsed));
  expect(!!cut('near')).toBe(elapsed === 0);

  const closed = clone(g);
  processPrice(closed, 'FLY', liq * 0.999);
  act(() => useGame.getState().setGame(closed));
  const result = document.querySelector('.lt-position.res[aria-label="강제 청산"]');
  expect(result).toBeTruthy();
  expect(cut('liq')?.querySelector('.mc-liqstamp')?.textContent)
    .toContain(result!.querySelector('strong')!.textContent!.split(' ')[0]);
  expect(cut('near')).toBeNull();
  act(() => vi.advanceTimersByTime(2200));
  expect(cut('liq')).toBeNull();
  expect(result!.isConnected).toBe(true);
});

it.each([
  { kind: 'lev', waitForC2: false },
  { kind: 'lev100', waitForC2: false },
  { kind: 'lev', waitForC2: true },
])('$kind 뒤 C3는 앞선 타이머에 가리지 않는다 (C2 전환 대기: $waitForC2)', ({ kind, waitForC2 }) => {
  const g = bare();
  openFutures(g);
  useGame.getState().setGame(g);
  useProto.getState().patch({ tab: 'phone', nearLiq: false, scenes: [] });
  if (kind === 'lev') localStorage.setItem('fc.lite.lev100', '1');
  else localStorage.removeItem('fc.lite.lev100');
  startWatch();
  act(() => root.render(<><MangaCut trading /><LiteCuts /></>));
  const held = clone(g);
  expect(A(held, { type: 'open', market: 'FLY', dir: 1, lev: 100, margin: 10000, sl: null, tp: null }).ok).toBe(true);
  act(() => useGame.getState().setGame(held));
  act(() => vi.advanceTimersByTime(100));
  expect(cut(kind)).toBeTruthy();

  if (waitForC2) {
    const near = clone(held);
    near.run.prices.FLY = liqPrice(near.run.positions.FLY) * 1.001;
    act(() => useGame.getState().setGame(near));
    act(() => cut(kind)!.querySelector('button')!.click());
    expect(cut('near')).toBeNull(); // 다음 컷까지 120 ms
  }
  const closed = clone(held);
  processPrice(closed, 'FLY', liqPrice(closed.run.positions.FLY) * 0.999);
  act(() => useGame.getState().setGame(closed));
  expect(cut(kind)).toBeNull();
  expect(cut('liq')).toBeTruthy();
  act(() => vi.advanceTimersByTime(2150));
  expect(cut('liq')).toBeTruthy();
});

it('임박 게이트가 켜져도 체결별로 한 번씩 뜨고 움직임 줄이기에서는 번쩍이지 않는다', () => {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  act(() => root.render(<MangaCut trading />));
  useProto.getState().patch({ nearLiq: true });
  const first = { kind: 'liq', market: '도토코인', fillId: '1/2/DTC', lost: 1200 } as const;
  act(() => {
    fx.emit(first);
    fx.emit(first);
    fx.emit({ ...first, market: '밤더리움', fillId: '1/2/BTH', lost: 2500 });
  });
  expect(cut('liq')?.textContent).toContain('−1,200');
  expect(cut('liq')?.querySelector('.mc-red')).toBeNull();
  act(() => vi.advanceTimersByTime(2200));
  expect(cut('liq')?.textContent).toContain('−2,500');
  act(() => vi.advanceTimersByTime(2200));
  expect(cut('liq')).toBeNull();
});
