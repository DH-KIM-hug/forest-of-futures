// 2막(U-89): 2막에서 시작한 생만 기록에 act2 를 단다. 생 중간에 갚은 생은 달지 않는다(서버가 시작 값을 잰다).
import { beforeEach, describe, expect, it } from 'vitest';
import { lifeDetail } from '../../src/ui/proto/rankingCore';
import { __rankState, __resetRankingForTest, observe } from '../../src/ui/proto/ranking';
import { checkLifeAgainstCandles, checkLifeShape } from '../../ranking/src/verify';
import { inAct2 } from '../../src/engine/act2';
import { clone } from '../../src/engine/game';
import { createLiteGame, liteAfterLoan, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { A, tickN } from '../engine/helpers';
import type { NetInfo } from '../../src/store/gameStore';
import type { GameState } from '../../src/engine/types';

const T0 = 1_760_000_000_000;
const live: NetInfo = { source: 'hl', conn: 'open', market: 'open', stale: false, everConnected: true, away: null };
const prices = { DTC: 100, BTH: 100, SMS: 100, MDT: 100, JQQ: 100 };

function payOff(g: GameState) {
  g.run.cash = g.run.debts.shark1.principal;
  expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
}
function nextLife(g: GameState) {
  tickN(g, 1);
  declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
  A(g, { type: 'estateNext' });
  A(g, { type: 'inherit', branch: 'renounce' });
  A(g, { type: 'nextGeneration' });
  liteStartRun(g.run);
  liteNewLife(g);
}
/** 마지막으로 보낸 재산 판 기록 */
function lastLifeRecord() {
  const items = __rankState().queue.items.filter((x) => x.board === 'networth');
  return items[items.length - 1].detail as any;
}

describe('랭킹 기록의 act2', () => {
  beforeEach(() => { __resetRankingForTest(async () => ({ status: 200, body: { ok: true, rank: 1 } })); });

  it('lifeDetail 은 act2 가 참일 때만 키를 단다', () => {
    expect(lifeDetail(1, 1, 1, [], true, true).act2).toBe(true);
    expect(lifeDetail(1, 1, 1, [], true).act2).toBeUndefined();
    expect('act2' in lifeDetail(1, 1, 1, [], true, false)).toBe(false);
  });

  it('생 중간에 갚은 생', () => {
    const g0 = createLiteGame({ seed: 7, prices });
    liteAfterLoan(g0);
    observe(g0, clone(g0), live, T0); // 생을 지켜보기 시작한다(빚 40만으로 시작)
    const g1 = clone(g0);
    payOff(g1); // 생 중간에 다 갚았다
    expect(inAct2(g1)).toBe(true); // 가문은 2막이지만 이 생은 1막에서 시작했다
    g1.run.cash += 500_000;
    g1.run.settleNo += 1;
    observe(g0, g1, live, T0 + 1000);
    const g2 = clone(g1);
    g2.run.over = true;
    observe(g1, g2, live, T0 + 2000);
    expect(lastLifeRecord().act2).toBeUndefined();
    expect(__rankState().life!.act2).toBeFalsy();
  });

  it('2막에서 시작한 생은 act2 가 참이고 서버 모양 검사를 통과한다', () => {
    const g0 = createLiteGame({ seed: 7, prices });
    payOff(g0);
    nextLife(g0);
    expect(g0.run.act2).toBe(true);
    observe(g0, clone(g0), live, T0);
    const g1 = clone(g0);
    g1.run.cash += 50_000;
    g1.run.settleNo += 1;
    observe(g0, g1, live, T0 + 1000);
    const g2 = clone(g1);
    g2.run.over = true;
    observe(g1, g2, live, T0 + 2000);
    const d = lastLifeRecord();
    expect(d.act2).toBe(true);
    expect(d.lifeNo).toBeGreaterThanOrEqual(2);
    expect(checkLifeShape(d, 100_000, T0 + 10_000)).toBeNull();
  });

  it('환생 단추의 두 번 갱신(엔진의 맨 판, 그 위에 덮은 판)을 지나도 2막에서 시작한 생은 act2 로 올라간다', () => {
    const g = createLiteGame({ seed: 7, prices });
    payOff(g);
    tickN(g, 1);
    observe(g, clone(g), live, T0);
    declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
    A(g, { type: 'estateNext' });
    A(g, { type: 'inherit', branch: 'renounce' });
    const ended = clone(g);
    expect(ended.run.over).toBeTruthy();
    // Ending.tsx 의 단추: act(nextGeneration) 이 엔진의 맨 판을 먼저 내고
    A(g, { type: 'nextGeneration' });
    const bare = clone(g);
    expect(bare.run.lite).toBeFalsy();
    observe(ended, bare, live, T0 + 1000);
    // rebirthOverride 가 같은 세대 번호로 진짜 새 생을 덮는다
    liteStartRun(g.run);
    liteNewLife(g);
    const reborn = clone(g);
    expect(reborn.run.act2).toBe(true);
    observe(bare, reborn, live, T0 + 2000);
    const settled = clone(reborn);
    settled.run.settleNo += 1;
    observe(reborn, settled, live, T0 + 3000);
    const settled2 = clone(settled);
    settled2.run.over = true;
    observe(settled, settled2, live, T0 + 4000);
    expect(__rankState().life!.act2).toBe(true);
    const d = lastLifeRecord();
    expect(d.act2).toBe(true);
    expect(d.settles).toBe(1);
    expect(checkLifeAgainstCandles(d, 100_000, () => [])).toBeNull();
  });
});
