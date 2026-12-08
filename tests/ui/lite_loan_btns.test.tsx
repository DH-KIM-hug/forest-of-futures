// @vitest-environment happy-dom
// 대출 칸 단추의 숫자는 끊기지 않는다(2026-12-08 사용자 지시 「고쳐주세여」).
// 390폭에서 단추가 셋인 칸은 오른쪽 칸에 단추 셋이 끼어 「받는 돈 100, / 000」, 「전부 갚기 −1,050, / 000」처럼 숫자가 끊겼다.
// 고친 것: 단추 줄을 칸 너비 전체로 편다(370폭 아래에서 쓰던 배치를 모든 폭에), 단추의 숫자는 한 덩어리(.ll-n)로 줄을 바꾸지 않는다.
// 실제 폭은 진짜 브라우저(webkit) 사진으로 360, 390, 430폭에서 확인했다.
import { readFileSync } from 'node:fs';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { LiteLoan } from '../../src/ui/proto/lite/LiteLoan';
import { useProto } from '../../src/ui/proto/protoStore';

let host: HTMLDivElement;
let root: Root;
const mount = (el: React.ReactElement) => act(() => { root.render(el); });
const $ = (sel: string) => host.querySelector(sel);
const set = (g: GameState) => act(() => { useGame.getState().setGame(g); });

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
});

describe('대출 칸 단추의 숫자는 끊기지 않는다', () => {
  it('단추가 셋인 칸: 받는 돈의 숫자, 갚는 돈, 전부 갚는 돈은 한 덩어리(.ll-n)다', () => {
    const g = createLiteGame({ seed: 7 });
    liteAfterLoan(g);
    g.run.debts.shark1.principal = 200_000;
    g.run.debts.shark1.inherited = 0;
    g.run.cash = 3_000_000;
    set(g);
    mount(<LiteLoan />);
    const row = '[data-loan-row="shark1"]';
    expect(host.querySelectorAll(`${row} .ll-btns button`)).toHaveLength(3);
    expect($(`${row} [data-borrow] small`)?.textContent).toBe('받는 돈 100,000');
    expect($(`${row} [data-borrow] small .ll-n`)?.textContent).toBe('100,000');
    expect($(`${row} [data-pay] small.ll-n`)?.textContent).toBe('−10,000');
    expect($(`${row} [data-payall] small.ll-n`)?.textContent).toBe('−200,000');
  });

  it('CSS: 단추 줄은 칸 너비 전체이고 얼굴은 첫 줄에만 선다. 단추의 숫자는 줄을 바꾸지 않는다', () => {
    const css = readFileSync('src/ui/proto/lite/liteLoan.css', 'utf8');
    /** 그 선택자로 시작하는 첫 규칙의 선언 */
    const decl = (sel: string): string => {
      const i = css.indexOf(sel + ' {');
      expect(i, sel).toBeGreaterThanOrEqual(0);
      return css.slice(i, css.indexOf('}', i));
    };
    expect(decl('.lt-loan .ll-btns')).toContain('grid-column: 1 / -1;');
    expect(decl('.lt-loan .ll-face')).toContain('grid-row: 1;');
    expect(decl('.pr .lt-loan .ll-btns button b, .pr .lt-loan .ll-btns .ll-n')).toContain('white-space: nowrap;');
  });
});
