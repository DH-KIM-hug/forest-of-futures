// 이자막이부(두꺼비 점집 부적)가 있으면 화면이 약속하는 이자 숫자도 엔진처럼 줄어든다:
// 오소리 장부의 줄 이자와 「N 갚으면 이자 −X」(ledger.ts), 처음 빌릴 때 만화의 「정산마다 이자 N」(liteBeats.ts).
import { afterEach, describe, expect, it } from 'vitest';
import { createLiteGame, liteStartAct2 } from '../../src/engine/lite';
import { clone } from '../../src/engine/game';
import { interestDue } from '../../src/engine/selectors';
import { interestMul, talismanId } from '../../src/engine/talisman';
import { comma } from '../../src/engine/util';
import { useGame } from '../../src/store/gameStore';
import { interestCut, ledgerRows } from '../../src/ui/proto/ledger';
import { temptOnBorrow } from '../../src/ui/proto/lite/liteBeats';
import { useLite } from '../../src/ui/proto/lite/liteStore';
import { borrowExtra } from '../../src/ui/proto/loanActs';
import { A } from '../engine/helpers';
import type { GameState } from '../../src/engine/types';

/** 보라 이자막이부를 끝까지 올린 가문(이자 × 0.975 쯤) */
const withCharm = (g: GameState): GameState => { g.family.talisman.lv[talismanId('interest', 'purple')] = 300; return g; };

afterEach(() => { useLite.setState({ seq: null, queue: [], speedBefore: null }); });

describe('이자막이부와 오소리 장부', () => {
  /** 처음 빌린 20만과 코인 빚 30만이 있는 판 */
  const borrowed = () => {
    const g = withCharm(createLiteGame());
    A(g, { type: 'borrow', lender: 'shark1' });
    A(g, { type: 'borrow', lender: 'shark1' });
    g.run.cash = 600_000;
    return g;
  };

  it('줄의 이자를 더하면 엔진의 이자다', () => {
    const g = borrowed();
    expect(interestMul(g)).toBeLessThan(1);
    expect(ledgerRows(g).reduce((a, r) => a + r.interest, 0)).toBe(interestDue(g, 'shark1'));
  });

  it('「10만 갚으면 이자 −X」의 X 는 갚은 뒤 실제로 준 이자다', () => {
    const g = borrowed();
    const cut = interestCut(g, 100_000);
    const after = clone(g);
    for (let i = 0; i < 10; i++) expect(A(after, { type: 'stamp', lender: 'shark1', mult: 1 }).ok).toBe(true);
    expect(cut).toBe(interestDue(g, 'shark1') - interestDue(after, 'shark1'));
  });
});

describe('이자막이부와 처음 빌릴 때 만화', () => {
  it('만화가 말하는 정산마다 이자는 대출 칸의 「더 빌리면 이자」와 같다', () => {
    const before = withCharm(createLiteGame({ seed: 7 }));
    before.family.liteBook = { ...before.family.liteBook, LX01: { count: 1, firstAt: 1 } };
    liteStartAct2(before);
    useGame.getState().setGame(before);
    const more = borrowExtra(before, 'shark1')!;
    expect(more.extra).toBeGreaterThan(0);
    const after = clone(before);
    expect(A(after, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    temptOnBorrow(before, 'shark1', after.run.cash - before.run.cash);
    const seq = useLite.getState().seq!;
    expect(seq.id).toBe('tempt_shark1');
    const texts = JSON.stringify(seq.panels);
    expect(texts).toContain(`정산마다 이자 ${comma(more.extra)}`);
  });
});
