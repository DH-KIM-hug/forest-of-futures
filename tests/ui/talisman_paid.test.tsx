// @vitest-environment happy-dom
// 닫힌 판의 결과 카드에 부적이 그 판에 준 돈 한 줄(U-89). 줄은 이름들 +합계, 준 게 없으면 줄 자체가 없다.
import { act, createRef } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiteGame } from '../../src/engine/lite';
import { talismanId } from '../../src/engine/talisman';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { closedMath, startWatch } from '../../src/ui/proto/watch';
import { liqPrice, processPrice } from '../../src/engine/futures';
import { clone } from '../../src/engine/game';
import { ProtoTrade } from '../../src/ui/proto/Trade';
import { LitePosition } from '../../src/ui/proto/lite/LitePosition';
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

const card = (o: Partial<Parameters<typeof LitePosition>[0]>) => act(() => root.render(
  <LitePosition amount={4200} roe={42} label="포지션 청산 완료" leverage={null} result="close" filledAt={null} settlementShort={false}
    danger={0} liquidation="1,234" direction={1} executionKey="close-5" panelRef={createRef<HTMLDivElement>()} {...o} />));

it('딴 판의 결과 카드에 부적이 준 돈 한 줄', () => {
  const g = createLiteGame();
  openFutures(g);
  g.run.cash = 1_000_000;
  g.family.talisman.lv[talismanId('wealth', 'silver')] = 300;
  const p = g.run.prices.FLY;
  expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
  tickN(g, 1, { FLY: p * 1.05 });
  useGame.getState().setGame(g);
  startWatch();
  useUI.getState().setTrade({ market: 'FLY', lev: 10, sl: null, tp: null, slK: null, tpK: null });
  act(() => { root.render(<ProtoTrade />); });
  expect($('[data-talisman-paid]')).toBeNull();
  const c0 = useGame.getState().g.run.cash;
  act(() => { expect(useGame.getState().act({ type: 'close', market: 'FLY' }).ok).toBe(true); });
  const after = useGame.getState().g;
  const f = after.run.recentFinishes!.FLY;
  const extra = after.run.cash - c0 - f.back;
  expect(extra).toBeGreaterThan(0);
  const line = $('[data-talisman-paid]')!;
  expect(line).toBeTruthy();
  expect(line.textContent).toBe(`재물부 +${extra.toLocaleString('en-US')}`);
  expect(line.getAttribute('data-talisman-paid')).toBe(String(extra));
});

it('둘 이상이 줬으면 이름을 쉼표로 잇고 합계 하나', () => {
  card({ talisman: { life: 100, wealth: 120, ward: 0, comeback: 20 } });
  const line = host.querySelector('[data-talisman-paid]')!;
  expect(line.textContent).toBe('재물부, 명줄부, 기사회생부 +240');
  expect(line.getAttribute('data-talisman-paid')).toBe('240');
  card({ talisman: { ward: 1500 } });
  expect(host.querySelector('[data-talisman-paid]')!.textContent).toBe('액막이부 +1,500');
});

it('준 돈이 없으면 줄이 없고, 기사회생 줄과 함께 나온다', () => {
  card({});
  expect(host.querySelector('[data-talisman-paid]')).toBeNull();
  card({ talisman: {} });
  expect(host.querySelector('[data-talisman-paid]')).toBeNull();
  card({ talisman: { wealth: 0, ward: 0 } });
  expect(host.querySelector('[data-talisman-paid]')).toBeNull();
  card({ savePct: 0.04, talisman: { wealth: 50 } });
  expect(host.querySelector('.lt-save-line')?.textContent).toBe('청산가 0.04% 앞 생환');
  expect(host.querySelector('[data-talisman-paid]')?.textContent).toBe('재물부 +50');
  expect(host.querySelector('.lt-roe')?.textContent).toBe('+42.0%');
});

/** 청산된 판의 결과 카드: 큰 숫자, 수익률, 부적 줄, 그리고 closedMath 의 pnl */
function liqCard(wardLv: number) {
  const g = createLiteGame();
  openFutures(g);
  g.run.cash = 1_000_000;
  if (wardLv) g.family.talisman.lv[talismanId('ward', 'silver')] = wardLv;
  expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
  useGame.getState().setGame(g);
  startWatch();
  useUI.getState().setTrade({ market: 'FLY', lev: 10, sl: null, tp: null, slK: null, tpK: null });
  act(() => { root.render(<ProtoTrade />); });
  const p = useGame.getState().g.run.positions.FLY;
  const hit = clone(useGame.getState().g);
  processPrice(hit, 'FLY', liqPrice(hit.run.positions.FLY) * 0.999);
  expect(hit.run.positions.FLY).toBeUndefined();
  act(() => { useGame.getState().setGame(hit); });
  return {
    p, pnl: closedMath(hit.run, p).pnl,
    amount: $('.lt-amount strong')!.textContent, roe: $('.lt-roe')!.textContent, line: $('[data-talisman-paid]'),
  };
}

it('청산된 판: 액막이부가 돌려준 돈은 큰 숫자에서 빼고 부적 줄에만 적는다', () => {
  const c = liqCard(300);
  const lost = c.p.margin0 + c.p.feesPaid;
  const ward = Number(c.line!.getAttribute('data-talisman-paid'));
  expect(ward).toBeGreaterThan(0);
  expect(c.line!.textContent).toBe(`액막이부 +${ward.toLocaleString('en-US')}`);
  expect(c.amount).toBe(`−${Math.round(lost).toLocaleString('en-US')} 도토리`);
  expect(-lost + ward).toBe(c.pnl);
  expect(c.roe).toBe(`−${((lost / c.p.margin0) * 100).toFixed(1)}%`);
});

it('청산된 판: 액막이부가 없으면 예전 그대로', () => {
  const c = liqCard(0);
  expect(c.line).toBeNull();
  expect(c.amount).toBe(`−${Math.round(-c.pnl).toLocaleString('en-US')} 도토리`);
  expect(c.pnl).toBe(-(c.p.margin0 + c.p.feesPaid));
});
