// 라이트의 생: 선물과 빚만 있다. 돈은 빌리기와 거래로만 들어온다. 숫자는 data/lite.json(공용 balance.json 은 그대로).
// 압류할 것이 없다. 걸어 둔 증거금은 압류되지 않는다(U-56). 그래서 연체가 한도에 닿으면 그날로 파산이다(settlement.ts).
import liteJson from '../../data/lite.json';
import { act } from './actions';
import { createGame, type NewGameOpts } from './game';
import { balance } from './data';
import { settleSec } from './pace';
import { netWorth } from './selectors';
import { inAct2 } from './act2';
import { applyLitePerks } from './liteFruit';
import { offerLiteTraits } from './liteTraits';
import type { GameState, RunState } from './types';

export interface LiteData {
  start: { cash: number; debts: Record<string, number>; rateCap: Record<string, number> };
  /** 돈줄마다 금리 하나(U-65) */
  rates?: Record<string, number>;
  livingPerSettle: number;
  firstVisitSec: number;
  rebirthLoans: number;
  /** 2막의 새 생이 손에 들고 시작하는 돈(U-89) */
  act2Cash: number;
}
export const LITE = liteJson as unknown as LiteData;

/** 새 run 을 라이트의 시작으로 바꾼다: 손에 0, 코인 빚 30만(오소리 사무소, 정산마다 1%) */
export function liteStartRun(run: RunState): void {
  run.lite = true;
  run.cash = LITE.start.cash;
  for (const id of Object.keys(run.debts) as (keyof RunState['debts'])[]) {
    const p = LITE.start.debts[id] ?? 0;
    const cap = LITE.start.rateCap[id];
    run.debts[id] = { principal: p, inherited: cap != null && p > 0 ? p : 0, overdue: 0, ...(cap != null && p > 0 ? { rateCap: cap } : {}) };
  }
  run.peakNetWorth = netWorth(run);
}

/** 라이트의 새 게임. 첫 추심원은 firstVisitSec 뒤에 온다 */
export function createLiteGame(opts: NewGameOpts = {}): GameState {
  const g = createGame(opts);
  liteStartRun(g.run);
  g.run.settleIn = Math.min(settleSec(g.run), LITE.firstVisitSec);
  return g;
}

/** 라이트의 다음 생: 첫 대출을 받은 자리(빚 40만, 손에 10만, 폰의 FRX 앱이 열림). 엔진 행동 그대로 밟는다 */
export function liteAfterLoan(g: GameState): void {
  const run = g.run;
  const must = (r: { ok: boolean; msg?: string }, what: string) => { if (!r.ok) throw new Error(`liteAfterLoan: ${what}: ${r.msg ?? ''}`); };
  for (let i = 0; i < LITE.rebirthLoans; i++) must(act(g, { type: 'borrow', lender: 'shark1' }), '대출');
  if (!run.futures.open) must(act(g, { type: 'openAccount' }), 'FRX 계좌');
  applyLitePerks(g); // 도감 덤(U-62): 5개 = 손에 +1만, 10개 = 코인 빚 이자 −10%
  offerLiteTraits(g); // 이번 생의 사정(재미 확장 2번): 둘째 생부터 카드 세 장을 내민다. 고르는 것은 화면이 pickTrait 로
  run.settleIn = settleSec(run);
}

/** 2막의 다음 생(U-89): 빚 없이 손에 10만(도감 5개 덤이면 +1만), FRX 앱이 열린 채. 첫 대출 자리를 거치지 않는다. liteStartRun 뒤에 부른다 */
export function liteStartAct2(g: GameState): void {
  const run = g.run;
  for (const id of Object.keys(run.debts) as (keyof RunState['debts'])[]) run.debts[id] = { principal: 0, inherited: 0, overdue: 0 };
  run.cash = LITE.act2Cash;
  // FRX 앱이 열린 채: 엔진 행동 openAccount 는 오소리에게 빌린 적이 있어야 열리므로(progression.ts) 같은 값을 바로 넣는다
  if (!run.futures.open) { run.futures.open = true; run.futures.levCap = balance.progression.futures.levCaps[0].cap as number; }
  applyLitePerks(g);
  offerLiteTraits(g);
  run.settleIn = settleSec(run);
  run.shark2Open = true; // 2막의 생에는 까마귀가 조건 없이 열려 있다
  run.act2 = true;
  run.peakNetWorth = netWorth(run);
}

/** 다음 생을 여는 자리: 가문이 2막이면 빚 없는 생, 아니면 첫 대출을 받은 자리 */
export function liteNewLife(g: GameState): void {
  if (inAct2(g)) liteStartAct2(g);
  else liteAfterLoan(g);
}
