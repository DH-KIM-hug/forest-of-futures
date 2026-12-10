// @vitest-environment happy-dom
// 실적 발표의 화면 쪽(U-87): 엔진은 시계를 모르니, 화면이 그날의 전광판 날짜(한국 시각 아침 8시에 바뀐다)를 행동 stockDay 로 넣는다.
// 그날 처음 켜면(또는 켜 둔 채 아침 8시를 넘기면) 발표가 나고, 증권 탭이 열린 기기면 알림 한 줄이 뜬다. 규칙은 tests/engine/lite_stock_earn.test.ts.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { stockEarnLine, stockState } from '../../src/engine/stocks';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { stockDaySync } from '../../src/ui/proto/stockDay';
import { useStockUnlock } from '../../src/ui/proto/stockUnlock';

const at = (iso: string) => Date.parse(iso);
function rich(): GameState {
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  g.run.debts.shark1.principal = 0;
  g.run.cash = 3_000_000;
  stockState(g);
  return g;
}
const game = () => useGame.getState().g;

beforeEach(() => useStockUnlock.setState({ open: true }));
afterEach(() => useStockUnlock.setState({ open: false }));

describe('그날의 날짜를 엔진에 넣는다', () => {
  it('장이 아직 없으면 아무것도 보내지 않는다', () => {
    const g = createLiteGame({ seed: 3 });
    useGame.getState().setGame(g);
    expect(stockDaySync(at('2026-12-11T09:00:00+09:00'))).toBeNull();
    expect(game()).toBe(g);
  });

  it('처음은 날짜만 맞춘다(알림 없음). 같은 날에는 다시 보내지 않는다', () => {
    useGame.getState().setGame(rich());
    expect(stockDaySync(at('2026-12-11T07:59:59+09:00'))).toBeNull();
    expect(game().run.stocks!.earnDay).toBe('2026-12-10'); // 아침 8시 전은 어제의 전광판 날짜
    const same = game();
    expect(stockDaySync(at('2026-12-11T07:59:59+09:00'))).toBeNull();
    expect(game()).toBe(same);
  });

  it('아침 8시를 넘기면 발표: 증권 탭이 열린 기기면 알림 한 줄', () => {
    useGame.getState().setGame(rich());
    stockDaySync(at('2026-12-11T07:59:59+09:00'));
    const line = stockDaySync(at('2026-12-11T08:00:00+09:00'));
    expect(game().run.stocks!.earnDay).toBe('2026-12-11');
    expect(game().run.stocks!.news.at(-1)?.kind).toBe('earn');
    expect(line).toBe(stockEarnLine(game()));
    expect(line).toBe('[숲속 증권] 오늘 아침 실적 발표가 났어요.');
  });

  it('증권 탭이 잠긴 기기면 발표는 나도 알림은 없다', () => {
    useStockUnlock.setState({ open: false });
    useGame.getState().setGame(rich());
    stockDaySync(at('2026-12-11T07:59:59+09:00'));
    expect(stockDaySync(at('2026-12-12T10:00:00+09:00'))).toBeNull();
    expect(game().run.stocks!.earnDay).toBe('2026-12-12');
  });

  it('가려진 동안에는 보내지 않는다: 다시 보일 때 발표와 알림', () => {
    useGame.getState().setGame(rich());
    stockDaySync(at('2026-12-11T07:59:59+09:00'));
    expect(stockDaySync(at('2026-12-11T09:00:00+09:00'), false)).toBeNull();
    expect(game().run.stocks!.earnDay).toBe('2026-12-10');
    expect(stockDaySync(at('2026-12-11T09:30:00+09:00'))).toBe('[숲속 증권] 오늘 아침 실적 발표가 났어요.');
    expect(game().run.stocks!.earnDay).toBe('2026-12-11');
  });

  it('끝난 생에는 보내지 않는다', () => {
    const g = rich();
    g.run.over = true;
    useGame.getState().setGame(g);
    expect(stockDaySync(at('2026-12-12T10:00:00+09:00'))).toBeNull();
    expect(game().run.stocks!.earnDay).toBeUndefined();
  });
});
