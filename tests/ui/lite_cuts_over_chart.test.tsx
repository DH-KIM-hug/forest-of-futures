// @vitest-environment happy-dom
// 체결 뒤에 뜨는 만화 컷은 거래 화면에서도 차트 위에 크게 뜬다(사용자 2026-11-30 「가운데 전면 차트 가려서 나와도 되지 않을까」,
// 2026-12-08 「체결하고 난 컷신은 다 차트 위에서도 보여줘도 된다」): 배율 컷(lev, lev100), 강제 청산(liq), 첫 승리와 신기록(first),
// 대박(win), 연승(streak), 읽었다(read). 판을 든 채 뜨는 컷(near, pray)과 정산 컷(knock), 또 빌리는 컷(sign)은 머리 아래 띠 그대로다.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { LiteCuts } from '../../src/ui/proto/lite/LiteCuts';
import { MangaCut } from '../../src/ui/proto/lite/MangaCut';
import { overChart } from '../../src/ui/proto/lite/cutPlace';
import { A, bare, clone, openFutures } from '../engine/helpers';
import type { GameState } from '../../src/engine/types';

let root: Root;
const cut = (kind: string) => document.querySelector(`[data-cut="${kind}"]`);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  localStorage.setItem('fc.lite.lev100', '1');
  root = createRoot(document.body.appendChild(document.createElement('div')));
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** 판 하나를 열고 값이 up 만큼 오른 자리에서 닫는다(화면이 보는 순서 그대로 두 번 넘긴다) */
function winOnce(g0: GameState, market = 'DTC', up = 1.01): GameState {
  const held = clone(g0);
  expect(A(held, { type: 'open', market, dir: 1, lev: 10, margin: 10_000, sl: null, tp: null }).ok).toBe(true);
  act(() => useGame.getState().setGame(held));
  const done = clone(held);
  done.run.prices[market] = held.run.positions[market].entry * up;
  expect(A(done, { type: 'close', market }).ok).toBe(true);
  act(() => useGame.getState().setGame(done));
  act(() => vi.advanceTimersByTime(120));
  return done;
}
function tradeTab(seen: Record<string, boolean> = {}): GameState {
  const g = bare();
  openFutures(g);
  g.run.cash = 500_000;
  act(() => useGame.getState().setGame(g));
  useProto.getState().patch({ tab: 'phone', nearLiq: false, scenes: [], seen });
  return g;
}

describe('어느 컷이 차트 위에 뜨나', () => {
  it('체결 뒤의 컷은 차트 위, 판을 든 채 뜨는 컷과 정산, 또 빌리는 컷은 띠', () => {
    for (const k of ['lev', 'lev100', 'liq', 'first', 'win', 'streak', 'read']) expect(overChart(k), k).toBe(true);
    for (const k of ['near', 'pray', 'knock', 'sign']) expect(overChart(k), k).toBe(false);
  });
  it('거래 화면의 CSS: 띠 규칙은 차트 위 컷을 빼고, 차트 위 컷은 화면을 덮는 가운데 자리에 놓인다', () => {
    const css = readFileSync('src/ui/proto/lite/lite.css', 'utf8');
    expect(css).toMatch(/\.pr\.lite\.tab-phone > \.manga-cut:not\(\.over\) \{/);
    expect(css).toMatch(/\.tab-phone > \.manga-cut\.over:not\(\.k-liq\)[^{]*\{\s*inset: 0;/);
    // 칸이 하나뿐인 격자: 글 줄 없이 그림만 있는 컷(첫 승리)도 칸 폭이 화면 폭이다(없으면 그림 폭이 0 으로 접힌다)
    const rule = css.slice(css.indexOf('.tab-phone > .manga-cut.over:not(.k-liq) {'));
    expect(rule.slice(0, rule.indexOf('}'))).toContain('grid-template-columns: minmax(0, 1fr);');
  });
});

/** 여러 CSS 파일에서 그 선택자 하나의 선언을 차례로 덮어 모은다(뒤 파일이 이긴다) */
function decls(files: string[], selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const file of files) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!m[1].split(',').map((s) => s.trim()).includes(selector)) continue;
      for (const d of m[2].split(';')) { const i = d.indexOf(':'); if (i > 0) out[d.slice(0, i).trim()] = d.slice(i + 1).trim(); }
    }
  }
  return out;
}
const pct = (v: string | undefined): number => (v && v.endsWith('%') ? parseFloat(v) : NaN);

describe('첫 승리 컷의 결과 상자(차트 위에서 늘 보이게 되면서 잘림을 고친다)', () => {
  const files = ['src/ui/proto/lite/lite.css', 'src/ui/proto/lite/mangaWin.css'];
  it('결과 상자와 「WIN!」 도장은 그림 칸 안에 들고, 잔액 상자와 겹치지 않는다', () => {
    const box = decls(files, '.manga-cut .mc-winbox');
    const em = decls(files, '.manga-cut .mc-winbox em');
    const bal = decls(files, '.manga-cut .mc-bal');
    // 폭에 안쪽 여백과 테두리까지 넣어야 칸 오른쪽 밖으로 밀려나지 않는다
    expect(box['box-sizing']).toBe('border-box');
    expect(bal['box-sizing']).toBe('border-box');
    expect(box.left).toBe('auto');
    expect(pct(box.right)).toBeGreaterThanOrEqual(0);
    const boxLeft = 100 - pct(box.right) - pct(box.width);
    expect(pct(bal.left) + pct(bal['max-width'])).toBeLessThanOrEqual(boxLeft);
    expect(pct(em.right)).toBeGreaterThanOrEqual(0);
    // 아래에 붙인다: 글줄이 늘어도 칸 아래로 넘치지 않고 위로 자란다
    expect(box.top).toBe('auto');
    expect(pct(box.bottom)).toBeGreaterThanOrEqual(0);
  });
  it('수익률 줄은 「→ +120%」 를 한 덩이로 접는다(화살표가 줄 끝에 홀로 남지 않게)', () => {
    tradeTab({});
    act(() => root.render(<MangaCut trading />));
    winOnce(useGame.getState().g);
    const to = cut('first')?.querySelector('.mc-winbox .wb-m .wb-to');
    expect(to?.textContent).toMatch(/^→ [+−]\d/);
    expect(decls(files, '.manga-cut .mc-winbox .wb-to')['white-space']).toBe('nowrap');
  });
  it('거래 화면 글줄에 결과 상자를 넣던 규칙은 없다(첫 승리 컷은 이제 그림 안에 넣는다)', () => {
    expect(readFileSync('src/ui/proto/lite/lite.css', 'utf8')).not.toContain('.mc-caption .mc-winbox');
  });
});

describe('거래 화면에서 체결 뒤의 컷', () => {
  it('세 판 내리 이기면 연승 컷이 거래 화면에서도 차트 위에 뜬다', () => {
    let g = tradeTab({ liteFirstWin: true });
    act(() => root.render(<LiteCuts />));
    for (let i = 0; i < 3; i++) g = winOnce(g);
    const c = cut('streak');
    expect(c).toBeTruthy();
    expect(c!.classList.contains('over')).toBe(true);
    expect(c!.textContent).toContain('3연승');
    // 누르면 닫힌다(차트 위 컷은 어디를 눌러도 닫힌다)
    act(() => (c!.querySelector('.mc-dismiss') as HTMLElement).click());
    expect(cut('streak')).toBeNull();
  });
  it('이번 생 처음 이긴 판의 컷은 차트 위에 크게, 결과 상자는 그림 안에', () => {
    tradeTab({});
    act(() => root.render(<MangaCut trading />));
    winOnce(useGame.getState().g);
    const c = cut('first');
    expect(c).toBeTruthy();
    expect(c!.classList.contains('over')).toBe(true);
    expect(c!.querySelector('.mc-panel [data-winbox]')).toBeTruthy();
    expect(c!.textContent).not.toContain('·');
  });
  it('청산 임박 게이트는 그대로: 다른 판이 청산 코앞이면 체결 뒤의 컷도 기다린다', () => {
    let g = tradeTab({ liteFirstWin: true });
    act(() => root.render(<LiteCuts />));
    useProto.getState().patch({ nearLiq: true });
    for (let i = 0; i < 3; i++) g = winOnce(g);
    expect(cut('streak')).toBeNull();
  });
});
