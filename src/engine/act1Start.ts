import { act } from './actions';
import { settleSec } from './pace';
import type { GameState } from './types';

/** 튜토리얼이 끝난 살림으로 맞춘다. 새 생의 run(빚 30만, 현금 0)에 부른다 */
export function applyPostTutorial(g: GameState): void {
  const run = g.run;
  // 1막에는 대물림 · 채권처와의 사이(원한 · 연)가 없다: 지난 생의 파산 갈래가 오소리의 한도 · 금리를 바꾸지 않게 비운다(첫 생과 같은 숫자)
  g.family.lenderRelations = {};
  const must = (r: { ok: boolean; msg?: string }, what: string) => { if (!r.ok) throw new Error(`applyPostTutorial: ${what} — ${r.msg ?? ''}`); };
  must(act(g, { type: 'borrow', lender: 'shark1' }), '첫 대출');
  if (!run.futures.open) must(act(g, { type: 'openAccount', sponsor: true }), '중고폰');
  run.cash = 0; // 첫 주문(체험용 시세)에 가진 것 전부를 걸고 잃었다
  must(act(g, { type: 'borrow', lender: 'shark1' }), '두 번째 대출');
  run.settleIn = settleSec(run);
}
