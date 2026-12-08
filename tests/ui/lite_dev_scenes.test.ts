// 장면 건너뛰기(&pdev=lite_*)가 말한 자리까지 실제로 간다.
// 소개 사다리(U-65)가 생긴 뒤로는 오소리 이자를 한 번 못 내도 캐피탈이 대신 내 줘서, 파산 장면들이 엔딩에 닿지 않았다.
// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { stepMut } from '../../src/engine/game';
import { liteScene } from '../../src/ui/proto/lite/liteDev';
import { liteDevPick } from '../../src/engine/liteEndings';
import { useProto } from '../../src/ui/proto/protoStore';
import type { GameState } from '../../src/engine/types';

const fresh = (): GameState => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };
const tick = (g: GameState, n = 1): void => {
  for (let i = 0; i < n; i++) stepMut(g, { type: 'tick', tick: { n: g.run.tick + 1, st: 'open', p: Object.fromEntries(Object.entries(g.run.prices).map(([k, v]) => [k, [v, 1, 0.5] as [number, number, number]])) } });
};

beforeEach(() => { liteDevPick.id = null; useProto.getState().resetLife(1); useProto.getState().patch({ seen: {}, firstTry: 3 }); window.history.replaceState(null, '', '/'); });

describe('장면 건너뛰기: 파산 장면은 엔딩에 닿는다', () => {
  it('lite_end 는 파산한 판을 돌려준다(엔딩 카드가 뜬다)', () => {
    const g = liteScene('lite_end', fresh());
    expect(g.run.over).toBe(true);
    expect(g.run.bankruptcy).toBeTruthy();
    expect(g.pendingEnding?.id).toMatch(/^LE\d\d$/);
  });
  it('lite_end&pend=LE04 는 고른 엔딩으로 파산한다', () => {
    window.history.replaceState(null, '', '/?pend=LE04');
    const g = liteScene('lite_end', fresh());
    expect(g.run.over).toBe(true);
    expect(g.pendingEnding?.id).toBe('LE04');
    expect(liteDevPick.id).toBeNull(); // 한 번 쓰면 비운다
  });
  it('lite_book 은 도감 14개를 채운 채 파산한다', () => {
    const g = liteScene('lite_book', fresh());
    expect(g.run.over).toBe(true);
    expect(Object.keys(g.family.liteBook ?? {}).length).toBeGreaterThanOrEqual(14);
  });
  it('lite_rebirth 는 파산을 지나 환생 화면의 나무까지 간다(열매 4)', () => {
    const g = liteScene('lite_rebirth', fresh());
    expect(g.run.over).toBe(true);
    expect(g.estate?.step).toBe('tree');
    expect(g.family.fruit).toBe(4);
  });
  it('lite_broke 는 정산 종이 치면 파산한다(3초 뒤)', () => {
    const g = liteScene('lite_broke', fresh());
    expect(g.run.over).toBe(false);
    expect(g.run.positions.FLY).toBeTruthy();
    tick(g, 4);
    expect(g.run.over).toBe(true);
  });
});
