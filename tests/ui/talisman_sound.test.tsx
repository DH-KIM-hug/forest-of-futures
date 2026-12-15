// @vitest-environment happy-dom
// 두꺼비 점집(U-89)의 소리 넷: 목록에 있고, 연출 단계마다 한 번씩, 건너뛰면 결과 소리만.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as audio from '../../src/ui/proto/audio';
import { createLiteGame, liteStartAct2 } from '../../src/engine/lite';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { setGuideOff } from '../../src/ui/proto/guide';
import { TalismanShop } from '../../src/ui/proto/lite/TalismanShop';

const IDS = ['talisman_shuffle', 'talisman_fly', 'talisman_flash', 'talisman_reveal'];
let host: HTMLDivElement;
let root: Root;
const $ = (sel: string) => document.body.querySelector<HTMLElement>(sel);
const click = (el: HTMLElement | null) => act(() => { el!.click(); });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
let spy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  spy = vi.spyOn(audio, 'play').mockImplementation(() => {});
  useProto.getState().resetLife(1);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
  setGuideOff(true);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  const g = createLiteGame({ seed: 7 });
  g.family.liteBook = { ...g.family.liteBook, LX01: { count: 1, firstAt: 1 } };
  liteStartAct2(g);
  g.run.cash = 100_000;
  useGame.getState().setGame(g);
  act(() => root.render(<TalismanShop onClose={() => {}} />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  spy.mockRestore();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
const ids = () => spy.mock.calls.map((c) => c[0]);

it('소리 넷이 목록에 있다', () => {
  for (const id of IDS) expect(audio.manifest[id], id).toBeTruthy();
});

it('뽑기 한 번에 소리가 섞기, 날아감, 번쩍, 결과 차례로 하나씩', () => {
  click($('[data-talisman-draw]'));
  expect(ids()).toEqual([]); // 어두워짐은 조용하다
  wait(300);
  expect(ids()).toEqual(['talisman_shuffle']);
  wait(1200);
  wait(800);
  wait(600);
  expect(ids()).toEqual(IDS);
  wait(400); // 결과 카드가 뜬 직후의 누름은 받지 않는다
  click($('[data-talisman-stage]')); // 닫기도 조용하다
  expect($('[data-talisman-stage]')).toBeNull();
  expect(ids()).toEqual(IDS);
});

it('건너뛰면 넘긴 단계는 조용하고 결과 소리가 한 번', () => {
  click($('[data-talisman-draw]'));
  wait(400);
  expect(ids()).toEqual(['talisman_shuffle']);
  click($('[data-talisman-stage]'));
  expect(ids()).toEqual(['talisman_shuffle', 'talisman_reveal']);
  wait(4000);
  expect(ids()).toEqual(['talisman_shuffle', 'talisman_reveal']);
});
