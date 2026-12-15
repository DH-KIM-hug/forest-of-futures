// @vitest-environment happy-dom
// 두꺼비 점집(U-89)의 화면: 마을 탭의 칸, 부적 18칸, 받기 연출. 뽑기 규칙은 tests/engine/talisman.test.ts.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan, liteStartAct2 } from '../../src/engine/lite';
import { talismanIds } from '../../src/engine/talisman';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { setGuideOff } from '../../src/ui/proto/guide';
import { LiteLoan } from '../../src/ui/proto/lite/LiteLoan';
import { TalismanShop } from '../../src/ui/proto/lite/TalismanShop';
import type { GameState } from '../../src/engine/types';

let host: HTMLDivElement;
let root: Root;
const $ = (sel: string) => document.body.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.body.querySelectorAll<HTMLElement>(sel)];
const click = (el: HTMLElement | null) => act(() => { el!.click(); });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().resetLife(1);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
  setGuideOff(true);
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

/** 1막: 첫 대출 뒤, 빚 40만 */
function act1(): GameState { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; }
/** 2막: 완납 영수증이 있는 가문의 빚 없는 생 */
function act2(cash = 100_000): GameState {
  const g = createLiteGame({ seed: 7 });
  g.family.liteBook = { ...g.family.liteBook, LX01: { count: 1, firstAt: 1 } };
  liteStartAct2(g);
  g.run.cash = cash;
  return g;
}
const mountVillage = (g: GameState) => { useGame.getState().setGame(g); act(() => root.render(<LiteLoan />)); };
const mountShop = (g: GameState) => { useGame.getState().setGame(g); act(() => root.render(<TalismanShop onClose={() => {}} />)); };
const T = () => useGame.getState().g.family.talisman;

it('1막 마을 탭: 점집은 닫힌 문과 한 줄', () => {
  mountVillage(act1());
  const card = $('[data-shop-card]')!;
  expect(card).toBeTruthy();
  expect(card.hasAttribute('data-shop-closed')).toBe(true);
  expect(card.textContent).toContain('빚을 다 갚은 날 문을 엽니다.');
  expect(card.querySelector('button')).toBeNull();
  expect($('[data-talisman-draw]')).toBeNull();
});

it('2막: 부적 18칸이 모두 ?, 복채 10,000', () => {
  mountVillage(act2());
  const card = $('[data-shop-card]')!;
  expect(card.hasAttribute('data-shop-closed')).toBe(false);
  expect(card.textContent).toContain('두꺼비 점집');
  click(card.querySelector('button'));
  const cells = $$('[data-talisman-cell]');
  expect(cells.map((c) => c.dataset.talismanCell).sort()).toEqual(talismanIds().sort());
  for (const c of cells) {
    expect(c.textContent).toBe('?');
    expect(c.dataset.talismanLv).toBe('0');
  }
  expect($('[data-talisman-shop]')!.textContent).toContain('복채 10,000');
  expect($('[data-talisman-draw]')).toBeTruthy();
  expect($('[data-talisman-free]')).toBeNull();
  // 부적이 하나도 없는 가문: 두꺼비 컷인이 한 번 뜬다
  const greet = useProto.getState().scenes.find((sc) => sc.id === 'toadGreet');
  expect(greet?.lines[0]).toMatchObject({ who: 'toad', text: '빚 없는 넋이 왔구나.' });
});

it('공짜 뽑기가 있으면 그 단추가 먼저', () => {
  const g = act2();
  g.family.talisman.free = 3;
  mountShop(g);
  expect($('[data-talisman-free]')!.textContent).toContain('공짜로 받기 (3)');
  expect($('[data-talisman-draw]')).toBeNull();
  click($('[data-talisman-free]'));
  expect(T().free).toBe(2);
  expect(useGame.getState().g.run.cash).toBe(100_000);
});

it('받기를 누르면 연출 뒤 결과 카드, 누르면 닫히고 칸이 Lv.1', () => {
  mountShop(act2());
  click($('[data-talisman-draw]'));
  const id = Object.keys(T().lv)[0];
  expect(T().lv[id]).toBe(1);
  // 연출 중에는 그 칸이 아직 ?로 남는다(뒤집히는 순간에 드러난다)
  expect($(`[data-talisman-cell="${id}"]`)!.dataset.talismanLv).toBe('0');
  expect($('[data-talisman-stage]')!.dataset.talismanStage).toBe('dim');
  wait(400);
  expect($('[data-talisman-stage]')!.dataset.talismanStage).toBe('shuffle');
  expect($('[data-talisman-reveal]')).toBeNull();
  wait(2600);
  expect($('[data-talisman-stage]')!.dataset.talismanStage).toBe('reveal');
  const reveal = $('[data-talisman-reveal]')!;
  expect(reveal.textContent).toContain('Lv.1');
  click($('[data-talisman-stage]'));
  expect($('[data-talisman-stage]')).toBeNull();
  wait(600);
  const cell = $(`[data-talisman-cell="${id}"]`)!;
  expect(cell.dataset.talismanLv).toBe('1');
  expect(cell.textContent).toContain('Lv.1');
});

it('연출 중 두 번 눌러도 한 번만 뽑힌다', () => {
  mountShop(act2());
  const btn = $('[data-talisman-draw]')!;
  act(() => { btn.click(); btn.click(); });
  expect(T().draws).toBe(1);
  expect(useGame.getState().g.run.cash).toBe(90_000);
  expect(btn.hasAttribute('disabled')).toBe(true);
  // 연출 중 누르면 결과 카드로 건너뛴다
  click($('[data-talisman-stage]'));
  expect($('[data-talisman-reveal]')).toBeTruthy();
  expect(T().draws).toBe(1);
});

it('돈이 모자라면 단추가 잠기고 두꺼비 한 줄', () => {
  mountShop(act2(5_000));
  const btn = $('[data-talisman-draw]')!;
  expect(btn.hasAttribute('disabled')).toBe(true);
  expect($('[data-talisman-shop]')!.textContent).toContain('복채가 모자라네.');
  expect($('[data-talisman-toad="sigh"]')).toBeTruthy();
  click(btn);
  expect(T().draws).toBe(0);
  expect(useGame.getState().g.run.cash).toBe(5_000);
});

it('화면에 확률과 메타 말이 없다', () => {
  const g = act2();
  g.family.talisman.lv = { 'wealth.silver': 3, 'ward.purple': 1 };
  g.family.talisman.tokens = 1;
  mountShop(g);
  const texts = [$('[data-talisman-shop]')!.textContent!];
  click($('[data-talisman-draw]'));
  wait(3000);
  texts.push($('[data-talisman-shop]')!.textContent!);
  for (const t of texts) for (const bad of ['확률', '2막', '·']) expect(t).not.toContain(bad);
  expect(texts[0]).toContain('Lv.3');
});

it('보라를 받으면 결과 카드의 두꺼비가 흐뭇한 얼굴과 한 줄', () => {
  const g = act2();
  g.family.talisman.tokens = 1;
  mountShop(g);
  click($('[data-talisman-big]'));
  expect(Object.keys(T().lv)[0]).toMatch(/\.purple$/);
  expect($('[data-talisman-toad="happy"]')).toBeNull(); // 연출 중에는 아직
  wait(3000);
  const reveal = $('[data-talisman-reveal]')!;
  expect(reveal.querySelector('[data-talisman-toad="happy"]')).toBeTruthy();
  expect(reveal.textContent).toContain('허허, 좋은 걸 받았네.');
  expect(reveal.textContent).toContain('Lv.1');
  expect($('[data-talisman-toad="sigh"]')).toBeNull();
  click($('[data-talisman-stage]'));
  expect($('[data-talisman-toad="happy"]')).toBeNull();
});

it('은이나 파랑이면 흐뭇한 얼굴이 없다', () => {
  mountShop(act2());
  click($('[data-talisman-draw]'));
  expect(Object.keys(T().lv)[0]).toMatch(/\.(silver|blue)$/);
  wait(3000);
  expect($('[data-talisman-reveal]')).toBeTruthy();
  expect($('[data-talisman-toad="happy"]')).toBeNull();
  expect($('[data-talisman-reveal]')!.textContent).not.toContain('허허');
});

it('돈이 충분하면 한숨 얼굴이 없다', () => {
  mountShop(act2());
  expect($('[data-talisman-toad="sigh"]')).toBeNull();
});

it('인사: 이미 부적이 있거나 이미 들었으면 두꺼비가 다시 인사하지 않는다', () => {
  const g = act2();
  g.family.talisman.lv = { 'wealth.silver': 1 };
  mountShop(g);
  expect(useProto.getState().scenes.find((sc) => sc.id === 'toadGreet')).toBeUndefined();
  act(() => root.unmount());
  root = createRoot(host);
  useProto.getState().patch({ scenes: [], seen: { toadGreet: true } });
  mountShop(act2());
  expect(useProto.getState().scenes.find((sc) => sc.id === 'toadGreet')).toBeUndefined();
});
