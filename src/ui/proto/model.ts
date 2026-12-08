// 시제품 화면의 읽기 모델(순수 함수). 엔진 값을 그대로 읽고 새 규칙은 만들지 않는다.
import { balance, lenderById } from '../../engine/data';
import { forecast } from '../../engine/settlement';
import { fixedInterest, interestDue, lenderLimit, totalDebt } from '../../engine/selectors';
import type { CoinId, GameState } from '../../engine/types';
import type { TipArgs } from './guide';

/** 몇 번째 생인가(1부터). 엔진의 세대 번호는 2에서 시작한다. */
export const lifeNo = (g: GameState): number => g.family.generation - balance.start.generation + 1;

/** 첫 생의 첫 추심원이 오기까지(초)의 상한(U-39 ⑤). U-47: 튜토리얼 동안 정산은 20초라 실제로는 20초다. */
export const FIRST_VISIT_SEC = 60;
export const firstVisitSec = (interval: number): number => Math.min(interval, FIRST_VISIT_SEC);

/** 다음 정산에 걷어 갈 돈: 이자 + 생활비 */
export function claim(g: GameState, f = forecast(g)): { interest: number; living: number; total: number } {
  return { interest: Math.round(f.interest), living: Math.round(f.living), total: Math.round(f.interest + f.living) };
}
/** 오소리 사무소에서 한 번 빌리면: 받는 돈, 빌린 뒤 빚과 이자(엔진 값) */
export function officeOffer(g: GameState): { lend: number; ratePct: number; room: number } {
  const l = lenderById.shark1;
  const room = Math.max(0, lenderLimit(g, 'shark1') - g.run.debts.shark1.principal);
  return { lend: Math.min(l.borrowUnit!, room), ratePct: ratePct(l.rate), room };
}
/** 정산당 금리 → 화면의 % 숫자(소수 둘째 자리까지, 끝의 0 은 뺀다): 0.013 → 1.3, 0.02 → 2, 0.0033 → 0.33 */
export const ratePct = (rate: number): number => Math.round(rate * 10000) / 100;

// ── 이번 생의 걸음(저장 칸 goalIdx) ─────────────────────────────────────────
/** 걸음이 오를 때마다 소리가 한 번 난다(watch.ts). 화면에 보이는 것은 없다.
 *  3 = 판이 깔렸다(새 생의 첫 틱), 4 = 첫 포지션을 열었다, 5 = 오소리 원금을 처음 갚았다. 지난 걸음으로 돌아가지 않는다.
 *  0~2 는 옛 저장과 새 생의 처음 값이다(판이 깔리는 순간 3 이 된다). everOpened = 이번 생에 포지션을 연 적이 있다 */
export function currentGoal(g: GameState, from: number, everOpened: boolean): number {
  let i = Math.max(from, 3);
  if (i === 3 && (everOpened || Object.keys(g.run.positions).length > 0)) i = 4;
  if (i === 4 && (g.run.stats.stamps ?? 0) > 0) i = 5;
  return i;
}

export const debtLine = (g: GameState): number => totalDebt(g.run);
export const interestNow = (g: GameState): number => (['bank', 'capital', 'shark1', 'shark2'] as const).reduce((a, id) => a + interestDue(g, id), 0);
/** 고정금리 몫(엄마 빚)의 이자: 금리 인상 사건에도 그대로다 */
export const fixedInterestNow = (g: GameState): number => Math.round((['bank', 'capital', 'shark1', 'shark2'] as const).reduce((a, id) => a + fixedInterest(g, id), 0));
/** 금리가 mult 배가 되면 이자가 얼마가 되는가(지금 사건이 없을 때의 셈): 고정금리 몫은 빼고 곱한다 */
export const interestAfterHike = (g: GameState, mult: number): number => { const fx = fixedInterestNow(g); return Math.round(fx + (interestNow(g) - fx) * mult); };

/** 청산 임박: 진입 때 청산까지 거리(약 100/배율 %)의 30% 아래로 줄었을 때. 최대 5%. 높은 배율에서 늘 울리지 않게. */
export function isNearLiq(p: { liqDistPct: number; lev: number }): boolean {
  return p.liqDistPct < Math.min(5, 30 / Math.max(1, p.lev));
}

// ── 튜토리얼 거래(U-31): 오소리 대부가 시키는 첫 거래. 실시간 시세가 아니라 짜 둔 길을 간다 ──────────
/** 거는 돈(증거금)과 배율. 첫 대출에서 이자를 떼고 남은 돈의 일부만 건다. */
export const TUT = { market: 'DTC' as CoinId, margin: 30000, lev: 10, stepMs: 260, stepPct: 0.75, maxSteps: 24 };
/** 짜 둔 시세의 k 번째 값: 고른 쪽의 반대로만 간다(롱이면 내리고 숏이면 오른다). 살짝 흔들리며 걸음마다 stepPct%. */
export function tutorialPrice(real: number, dir: 1 | -1, k: number): number {
  const wig = k % 3 === 2 ? -0.35 : 0; // 세 걸음에 한 번 살짝 되돌아갔다가 더 간다
  return real * (1 - dir * ((TUT.stepPct * k + wig) / 100));
}

/** 튜토리얼 대사(guide.ts)에 끼우는 숫자. 전부 엔진 값이다. */
export function tipArgs(g: GameState): TipArgs {
  const c = claim(g);
  return {
    claim: c.total, living: c.living,
    lend: officeOffer(g).lend || (lenderById.shark1.borrowUnit ?? 0), rate: officeOffer(g).ratePct, debt: totalDebt(g.run), lev: TUT.lev,
  };
}

// ── 정산 막대(U-47): 집 판의 한 줄 ─────────────────────────────────────────
export function settleBar(g: GameState) {
  const { interest, living } = claim(g);
  const due = interest + living;
  const cash = Math.max(0, g.run.cash);
  const left = cash - due;
  const scale = Math.max(1, due * 1.5);
  const ok = left >= 0;
  const text = ok ? `이대로면 ${Math.round(left).toLocaleString('ko-KR')} 남아요` : `이대로면 ${Math.round(-left).toLocaleString('ko-KR')} 모자라요`;
  return { cash, due, interest, living, left, ok, over: cash > scale + 0.5, text, pct: (x: number) => Math.max(0, Math.min(100, (x / scale) * 100)) };
}
