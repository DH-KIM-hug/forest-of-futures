// 2막(U-89)의 화면: 환생 화면의 한 줄, 아침 만화, 마을 탭의 아는 돈줄, 첫 완납 영수증의 까마귀 문자.
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { liteScene } from '../../src/ui/proto/lite/liteDev';
import { liteDevPick } from '../../src/engine/liteEndings';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { EndingFlow } from '../../src/ui/proto/Ending';
import { rebirthPanels } from '../../src/ui/proto/lite/manga';
import { knownLenders } from '../../src/ui/proto/loanActs';
import { CROW_WELCOME, receiptLines } from '../../src/ui/proto/text';
import type { GameState } from '../../src/engine/types';

const fresh = (): GameState => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };
const withClear = (g: GameState): GameState => { g.family.liteBook = { ...g.family.liteBook, LX01: { count: 1, firstAt: 1 } }; return g; };

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  liteDevPick.id = null;
  useProto.getState().resetLife(1);
  useProto.getState().patch({ seen: {}, firstTry: 3 });
  window.history.replaceState(null, '', '/');
});
afterEach(() => { vi.unstubAllGlobals(); });

function rebirthText(g: GameState): string {
  useGame.getState().setGame(g);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  try {
    act(() => root.render(<EndingFlow />));
    return host.querySelector('.re-top')?.textContent ?? '';
  } finally {
    act(() => root.unmount());
    host.remove();
  }
}

describe('2막의 화면', () => {
  it('2막 생의 환생 화면 글', () => {
    const now = liteScene('lite_rebirth', fresh());
    expect(now.estate?.step).toBe('tree');
    const plain = rebirthText(now);
    expect(plain).toContain('폰 화면이 꺼졌다가 켜진다. 손에 오소리의 봉투, 장부에 40만. 또 그 아침이다.');
    expect(plain).not.toContain('까마귀');
    const act2 = rebirthText(withClear(liteScene('lite_rebirth', fresh())));
    expect(act2).toContain('장부가 비어 있다. 까마귀 문자가 먼저 와 있다.');
    expect(act2).not.toContain('장부에 40만');
  });

  it('2막 생의 아침 만화에는 추심원의 이자 말이 없다', () => {
    const texts = rebirthPanels(0, true).flatMap((p) => p.balloons.map((b) => b.text));
    expect(texts.some((t) => t.includes('이자 날'))).toBe(false);
    expect(JSON.stringify(rebirthPanels(0, true))).not.toContain('이자 날');
    expect(rebirthPanels(0, true).map((p) => p.card)).toEqual(['다시, 어느 날']);
    expect(JSON.stringify(rebirthPanels(3200))).toContain('이자 날');
  });

  it('2막이면 마을 탭에 캐피탈과 까마귀가 아는 돈줄이다', () => {
    const g = fresh();
    expect(knownLenders(g, { capitalKnown: false, viperKnown: false })).toEqual(['shark1']);
    withClear(g);
    g.run.shark2Open = false;
    expect(knownLenders(g, { capitalKnown: false, viperKnown: false })).toEqual(['shark1', 'capital', 'shark2']);
  });

  it('첫 완납 영수증에 까마귀 문자가 붙는다', () => {
    const lines = receiptLines(0);
    const crow = lines.filter((l) => l.who === 'sms' && l.text === CROW_WELCOME);
    expect(crow).toHaveLength(1);
    expect(lines.indexOf(crow[0])).toBe(2); // 영수증, 오소리 대부의 완납 선물 한 줄(U-90) 다음
  });
});
