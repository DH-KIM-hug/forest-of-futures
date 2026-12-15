// 차트 창(완납 선물), 갚기 칸, 빚의 유혹 장면의 받은 돈(까마귀 선이자 20%, U-71).
// 옛 나무의 A3a 긴 창과 C4 장부 정리는 환생 나무와 함께 걷어냈다(U-90).
import { describe, expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { act } from '../../src/engine/actions';
import { lenderById } from '../../src/engine/data';
import { CLEAR_ID } from '../../src/engine/act2';
import { lenderLimit } from '../../src/engine/selectors';
import { useGame } from '../../src/store/gameStore';
import { chartWins } from '../../src/ui/vm/trade';
import { payAllLabel, payAt } from '../../src/ui/proto/loanActs';
import { temptOnBorrow } from '../../src/ui/proto/lite/liteBeats';
import { useLite } from '../../src/ui/proto/lite/liteStore';

const fresh = () => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };

describe('차트 창', () => {
  it('완납 선물이 없으면 늘 2분, 있으면 2분 ⇄ 30초', () => {
    expect(chartWins(fresh())).toEqual([120]);
    const g = fresh();
    g.family.liteBook![CLEAR_ID] = { count: 1, firstAt: g.family.generation };
    expect(chartWins(g)).toEqual([120, 30]);
  });
});

describe('갚기 칸', () => {
  it('갚은 한 줄에는 갚은 돈과 남은 빚만 적힌다', () => {
    const g = fresh(); // 장부 40만
    for (let i = 0; i < 10; i++) expect(act(g, { type: 'stamp', lender: 'shark1', mult: 1 }).ok).toBe(true);
    g.run.cash = 10000;
    useGame.getState().setGame(g);
    let msg = '';
    payAt('shark1', 1, (m) => { msg = m; });
    expect(msg).toBe('오소리 사무소에 10,000 갚았다. 남은 빚 290,000');
  });
  it('다 갚는 데 드는 돈은 원금 그대로다', () => {
    const g = fresh();
    g.run.debts.shark1 = { principal: 10000, inherited: 10000, overdue: 0, rateCap: 0.008 };
    g.run.cash = 10000;
    expect(payAllLabel(g, 'shark1')).toBe('전부 갚기');
    g.run.cash = 9999;
    expect(payAllLabel(g, 'shark1')).toBe('있는 만큼 갚기');
  });
});

describe('빚의 유혹 장면: 받은 돈은 엔진의 선이자를 뗀 돈', () => {
  it('까마귀는 선이자 20%(U-71)', () => {
    const g = fresh();
    g.run.shark2Open = true;
    const unit = Math.min(lenderById.shark2.borrowUnit!, Math.max(0, lenderLimit(g, 'shark2') - g.run.debts.shark2.principal));
    expect(unit).toBeGreaterThan(0);
    useLite.setState({ seq: null, queue: [] });
    temptOnBorrow(g, 'shark2', 0);
    const st = useLite.getState();
    const seq = st.seq ?? st.queue[st.queue.length - 1];
    expect(JSON.stringify(seq)).toContain(`받은 돈 ${Math.floor(unit * 0.8).toLocaleString('ko-KR')}`);
  });
});
