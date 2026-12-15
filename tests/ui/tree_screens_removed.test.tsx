// 나무와 열매를 걷어낸 엔딩 카드(U-90): 도감 보상의 이름과 글은 남고, 열매 수와 가지 글은 없다.
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { liteDevPick, LITE_ENDING_TOTAL } from '../../src/engine/liteEndings';
import { liteScene } from '../../src/ui/proto/lite/liteDev';
import { LiteEndingCard } from '../../src/ui/proto/lite/LiteEnding';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import type { GameState } from '../../src/engine/types';

const fresh = (): GameState => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  liteDevPick.id = null;
  useProto.getState().resetLife(1);
  useProto.getState().patch({ seen: {}, firstTry: 3 });
});
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState(null, '', '/'); });

function card<T>(search: string, read: (host: HTMLElement) => T): T {
  window.history.replaceState(null, '', '/' + search);
  useGame.getState().setGame(liteScene('lite_end', fresh()));
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    act(() => root.render(<LiteEndingCard onNext={() => {}} />));
    return read(host);
  } finally {
    act(() => root.unmount());
    host.remove();
  }
}

describe('엔딩 카드에 열매와 가지가 없다', () => {
  it('다섯 번째 새 엔딩: 도감 보상 이름과 글만 적힌다', () => {
    card('?pend=LE02&pseen=4', (host) => {
      const mile = host.querySelector('[data-milestone]');
      expect(mile?.getAttribute('data-milestone')).toBe('5');
      expect(mile?.textContent).toBe('도감 5개! 단골 용돈새 생마다 손에 +10,000');
      expect(host.querySelector('[data-fruit-gain]')).toBeNull();
      expect(host.querySelector('[data-gift]')).toBeNull();
      expect(host.querySelector('.fruit-ic')).toBeNull();
      expect(host.textContent).not.toMatch(/열매|나무에|열림/);
    });
  });
  it('보상이 없는 새 엔딩은 보상 칸이 없다', () => {
    card('?pend=LE02', (host) => {
      expect(host.querySelector('.le-reward')).toBeNull();
      expect(host.textContent).not.toMatch(/열매/);
    });
  });
  it('다시 본 엔딩: 몇 번째인지만 적고 열매 말은 없다', () => {
    card('?pend=LE04&prepeat=1', (host) => {
      expect(host.querySelector('.le-nth')?.textContent).toBe('2번째로 본 엔딩.');
    });
  });
  it('도감 머리에 열매 수가 없다', () => {
    card('?pend=LE04', (host) => {
      act(() => host.querySelector<HTMLButtonElement>('[data-book]')!.click());
      expect(host.querySelector('[data-lite-book]')).toBeTruthy();
      expect(host.querySelector('[data-book-fruit]')).toBeNull();
      expect(host.querySelector('.le-bh')?.textContent).toMatch(new RegExp(`^엔딩 도감\\d+ / ${LITE_ENDING_TOTAL}닫기$`));
    });
  });
});
