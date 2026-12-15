// 2막(U-89)의 환생 단추를 진짜로 누른다: 단추는 엔진의 맨 판을 먼저 내고 그 위에 새 생을 덮는다(Ending.tsx, dev.ts rebirthOverride).
// 장면을 거는 쪽(watch.ts)과 전광판(ranking.ts)이 둘 다 그 두 번의 갱신을 듣는다. 맨 판은 산 적 없는 판이라 완납으로 치지 않는다.
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { liteScene } from '../../src/ui/proto/lite/liteDev';
import { liteDevPick } from '../../src/engine/liteEndings';
import { lenderDebtTotal } from '../../src/engine/selectors';
import { clone } from '../../src/engine/game';
import { useGame } from '../../src/store/gameStore';
import { useProto } from '../../src/ui/proto/protoStore';
import { EndingFlow } from '../../src/ui/proto/Ending';
import { startWatch } from '../../src/ui/proto/watch';
import { __rankState, __resetRankingForTest, startRanking } from '../../src/ui/proto/ranking';
import { __setUnlockForTest, useUnlock, type UnlockRec } from '../../src/ui/proto/rankUnlock';
import { endSeq, useLite } from '../../src/ui/proto/lite/liteStore';
import { useTraitDeck } from '../../src/ui/proto/lite/traitDeck';
import { borrowAt, payAt } from '../../src/ui/proto/loanActs';
import type { GameState } from '../../src/engine/types';

const fresh = (): GameState => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };
const withClear = (g: GameState): GameState => { g.family.liteBook = { ...g.family.liteBook, LX01: { count: 1, firstAt: 1 } }; return g; };
const sender = async () => ({ status: 200, body: { ok: true, rank: 1 } });

/** 눌린 뒤 장면 줄에 한 번이라도 올라온 장면 */
const queued: string[] = [];
let bootRec: UnlockRec | null = null;

beforeAll(() => {
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  window.history.replaceState(null, '', '/');
  window.localStorage.clear();
  // 이 기기에 풀림 기록이 없는 2막 가문(풀림 기록이 생기기 전에 다 갚은 옛 저장): 빚이 있고 은퇴도 갚은 기록도 없다
  __setUnlockForTest(null);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
  useGame.getState().setGame(withClear(fresh()));
  startRanking({ sender });
  bootRec = useUnlock.getState().rec;
  startWatch();
  useProto.subscribe((s) => { for (const sc of s.scenes) if (!queued.includes(sc.id)) queued.push(sc.id); });
});
afterAll(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('2막 가문의 전광판', () => {
  it('풀림 기록이 없어도 켜는 순간 축하 없이 풀려 있다', () => {
    expect(bootRec).toMatchObject({ why: 'past', cheered: true });
  });
});

describe('환생 단추(2막과 1막)', () => {
  beforeEach(() => {
    liteDevPick.id = null;
    __resetRankingForTest(sender, false); // 잠긴 기기: 단추가 완납으로 잘못 세면 축하가 걸린다
    useLite.setState({ seq: null, queue: [], speedBefore: null });
    useTraitDeck.setState({ hold: false });
  });

  /** 끝난 생의 환생 화면을 띄우고 단추를 누른다 */
  function pressNextLife(act2: boolean): GameState {
    const g = liteScene('lite_rebirth', fresh());
    if (act2) withClear(g);
    useProto.getState().resetLife(g.family.generation);
    useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'map' });
    useGame.getState().setGame(g);
    useGame.getState().setGame({ ...useGame.getState().g }); // 지켜보는 쪽이 이 판에 자리를 잡는다
    queued.length = 0;
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    try {
      act(() => root.render(<EndingFlow />));
      act(() => host.querySelector<HTMLButtonElement>('[data-next-life]')!.click());
    } finally {
      act(() => root.unmount());
      host.remove();
    }
    return useGame.getState().g;
  }

  it('2막: 완납 장면 없이 「다시, 어느 날」 뒤에 까마귀 문자, 문자를 닫으면 사정 카드. 전광판의 생은 act2', () => {
    const g = pressNextLife(true);
    expect(g.run.act2).toBe(true);
    expect(lenderDebtTotal(g.run)).toBe(0);
    expect(queued).not.toContain('clear');
    expect(useUnlock.getState().due).toBe(false);
    expect(__rankState().life).toMatchObject({ id: `${g.run.seed}:${g.family.generation}`, act2: true });
    expect(useTraitDeck.getState().hold).toBe(true);
    vi.advanceTimersByTime(400);
    expect(useLite.getState().seq?.label).toBe('다시, 어느 날');
    expect(queued).not.toContain('crowWelcome');
    endSeq();
    const crow = useProto.getState().scenes.find((s) => s.id === 'crowWelcome');
    expect(crow).toBeTruthy();
    expect(useTraitDeck.getState().hold).toBe(true);
    crow!.onEnd!();
    expect(useTraitDeck.getState().hold).toBe(false);
    expect(queued).not.toContain('clear');
  });

  it('1막: 완납 장면도 까마귀 문자도 없다. 전광판의 생은 act2 가 아니다', () => {
    const g = pressNextLife(false);
    expect(g.run.act2).toBeFalsy();
    expect(lenderDebtTotal(g.run)).toBeGreaterThan(0);
    vi.advanceTimersByTime(400);
    expect(useLite.getState().seq?.label).toBe('다시, 어느 날');
    endSeq();
    expect(queued).not.toContain('clear');
    expect(queued).not.toContain('crowWelcome');
    expect(__rankState().life).toMatchObject({ act2: false });
  });

  it('2막 생에서 까마귀에게 빌렸다가 다 갚으면 완납 장면은 그대로 뜬다', () => {
    pressNextLife(true);
    vi.advanceTimersByTime(400);
    endSeq();
    useProto.getState().patch({ scenes: [] });
    const rich = clone(useGame.getState().g);
    rich.run.cash = 1_000_000;
    useGame.getState().setGame(rich);
    borrowAt('shark2', () => {}, true);
    expect(lenderDebtTotal(useGame.getState().g.run)).toBeGreaterThan(0);
    queued.length = 0;
    payAt('shark2', 'all', () => {});
    expect(lenderDebtTotal(useGame.getState().g.run)).toBe(0);
    expect(queued).toContain('clear');
  });
});
