// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLiteGame } from '../../src/engine/lite';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { startWatch } from '../../src/ui/proto/watch';
import { LiteHud } from '../../src/ui/proto/lite/LiteHud';
import { CutIn } from '../../src/ui/proto/CutIn';
import { payAt } from '../../src/ui/proto/loanActs';
import { restoreProto } from '../../src/ui/proto/protoPersist';
import { pack } from '../../src/ui/proto/protoSave';
import { CROW_WELCOME } from '../../src/ui/proto/text';

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function startWith(change: number) {
  const g = createLiteGame();
  g.run.cash = g.run.debts.shark1.principal + change;
  useGame.getState().setGame(g);
  startWatch();
  payAt('shark1', 'all', () => {});
}

it('첫 완납 대사에만 영수증과 남은 돈이 붙는다', () => {
  startWith(25_000);
  const clear = () => useProto.getState().scenes.find(sc => sc.id === 'clear')!;
  expect(clear().lines.slice(-4).map(l => l.text)).toEqual([
    '완납 영수증을 받았다.', '완납 손님 전용 단추요. 이제 선수시네.', CROW_WELCOME, '다음 도장까지 75,000 도토리.',
  ]);
  expect(clear().choices?.map(c => c.label)).toEqual(['계속하기']);
  clear().choices![0].run();

  const next = createLiteGame();
  next.family = { ...useGame.getState().g.family, generation: next.family.generation + 1 };
  next.run.cash = next.run.debts.shark1.principal;
  useGame.getState().setGame(next);
  payAt('shark1', 'all', () => {});
  expect(clear().lines.map(l => l.text)).toContain('완납입니다.');
  expect(clear().lines.some(l => /영수증|다음 도장/.test(l.text))).toBe(false);
});

it('두 문턱을 넘으면 한 컷에 두 도장이 찍히고 첫 생의 도감에도 남는다', () => {
  startWith(350_000);
  const scenes = useProto.getState().scenes;
  expect(scenes.find(sc => sc.id === 'clear')?.lines.some(l => l.text.includes('다음 도장'))).toBe(false);
  const savings = scenes.filter(sc => sc.id.startsWith('savings'));
  expect(savings).toHaveLength(1);
  expect(savings[0].lines.map(l => l.text)).toEqual(['영수증에 도장. 든든한 살림.']);
  useProto.getState().patch({ scenes: savings });
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const stamps = (scope: string) => [...host.querySelectorAll(scope + ' .le-seals strong')].map(el => el.textContent);
  try {
    act(() => root.render(<><CutIn /><LiteHud /></>));
    expect(stamps('[data-scene="savings1"]')).toEqual(['여윳돈', '살림', '']);
    act(() => host.querySelector<HTMLButtonElement>('[data-hud-book]')!.click());
    expect(stamps('[data-tile="LX01"]')).toEqual(['여윳돈', '살림', '']);
    expect(host.querySelector('[data-tile="LX01"]')?.textContent).toContain(`${useGame.getState().g.family.generation}대째에 다 갚음`);
    expect(host.querySelector('[data-lite-book]')?.getAttribute('data-lite-book')).toBe('0');
  } finally {
    act(() => root.unmount());
    host.remove();
  }
});

it('저장 봉투에서 지난 저축 대사를 복원하고 다른 가문의 전광판 해제는 무시한다', () => {
  const g = createLiteGame();
  const save = () => localStorage.setItem('old', pack({
    g, p: { seen: { savings2: true } }, trade: null, feed: { kind: 'sim', n: 0, mids: {} }, now: Date.now(),
  }));
  localStorage.setItem('fof.rank.unlock', JSON.stringify({ at: 1, cheered: true, why: 'clear' }));
  save();
  expect(restoreProto('old').restored).toBe(true);
  expect(useGame.getState().g.family.liteBook).toEqual({});
  expect(useGame.getState().g.family.liteSavings).toBeUndefined();
  g.family.stats = { retires: 1 }; // 옛 저장에만 있는 칸(U-75 앞의 판이 적은 은퇴 수)
  save();
  for (let i = 0; i < 2; i++) {
    expect(restoreProto('old').restored).toBe(true);
    expect(useGame.getState().g.family).toMatchObject({ liteSavings: 3, liteBook: { LX01: { count: 1 } } });
    expect(useGame.getState().g.family).not.toHaveProperty('fruit'); // 저장 봉투의 옛 빌드용 열매 0 은 읽을 때 지운다
    expect(useGame.getState().g.run.lastLiteGift).toBeUndefined();
  }
});
