// 2막(U-89): 2막에서 시작한 생만 기록에 act2 를 단다. 생 중간에 갚은 생은 달지 않는다(서버가 시작 값을 잰다).
import { beforeEach, describe, expect, it } from 'vitest';
import { lifeDetail } from '../../src/ui/proto/rankingCore';
import { __rankState, __resetRankingForTest, observe } from '../../src/ui/proto/ranking';
import { checkLifeShape } from '../../ranking/src/verify';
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
});
