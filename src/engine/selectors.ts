// 파생값(저장하지 않고 계산). GDD_v2 5.3
import { DEBT_IDS, lenderById } from './data';
import { floorS, ceilS } from './rng';
import { traitFx, traitLivingMul, traitRateMul } from './liteTraits';
import { dealLimitCut, dealRateMul } from './dealFx';
import { stockRateMul, stockValue } from './stockFx';
import { interestMul } from './talisman';
import type { DebtId, GameState, LenderId, RunState } from './types';
import liteJson from '../../data/lite.json';
/** 생활비(data/lite.json, 정산당 한 값) */
const LITE_LIVING: number = (liteJson as { livingPerSettle: number }).livingPerSettle;
/** 돈줄마다 금리 하나(U-65, data/lite.json rates). 없으면 lenders.json */
const LITE_RATES: Record<string, number> = (liteJson as { rates?: Record<string, number> }).rates ?? {};
/** 선이자 비율(까마귀 20%, data/lite.json upfront). 없으면 lenders.json */
const LITE_UPFRONT: Record<string, number> = (liteJson as { upfront?: Record<string, number> }).upfront ?? {};
/** 그 돈줄의 보통 선이자 비율(빌릴 때 먼저 떼는 몫) */
export function upfrontBase(_g: GameState, id: LenderId): number {
  return LITE_UPFRONT[id] ?? lenderById[id].upfront ?? 0;
}
/** 그 돈줄의 보통 금리(정산당) */
export function lenderRate(g: GameState, id: DebtId): number {
  return (LITE_RATES[id] ?? lenderById[id].rate) * traitRateMul(g.run, id); // 이번 생의 사정(liteTraits.ts): 오소리 특판 1.25배, 신용불량 각오 0.75배
}

export const price = (run: RunState, coin: string): number => run.prices[coin] ?? run.refPrice[coin];
export const refPrice = (run: RunState, coin: string): number => run.refPrice[coin];

export const lenderDebtTotal = (run: RunState): number => DEBT_IDS.reduce((a, id) => a + run.debts[id].principal, 0);
export const totalDebt = (run: RunState): number => lenderDebtTotal(run);
export const sharkDebt = (run: RunState): number => run.debts.shark1.principal + run.debts.shark2.principal;

/** 순자산 = 현금 + 포지션 + 주식 평가액(숲속 증권, stockFx.ts) − 총부채 */
export function netWorth(run: RunState): number {
  const positions = Object.values(run.positions).reduce((a, p) => a + p.margin, 0);
  return run.cash + positions + stockValue(run) - totalDebt(run);
}

export function lenderLimit(g: GameState, id: LenderId): number {
  const run = g.run;
  // 집도 담보도 없다: 조합(집 담보)은 0, 나머지는 집 없는 자리의 한도
  const lim = id === 'bank' ? 0 : lenderById[id].limitByHouse![0];
  // 이번 생의 사정(liteTraits.ts): 한도를 깎는 카드(라면 끊기), 더 못 빌리는 카드(신용불량 각오: 한도 = 지금 빚)
  const fx = traitFx(run);
  // 돌발 딜 「목돈 정리」로 영영 반납한 한도(dealFx.ts)
  let out = floorS(lim) - (fx.limitCut?.[id] ?? 0) - dealLimitCut(run, id);
  if (fx.noBorrow?.includes(id)) out = Math.min(out, run.debts[id].principal);
  return Math.max(0, out);
}

/** 마을 사건(금리 인상)이 이자에 곱하는 배수. 고정금리 몫(금리 상한이 붙은 물려받은 빚)에는 붙지 않는다. */
export function eventRateMult(g: GameState): number {
  let m = 1;
  for (const e of g.run.effects) {
    if (e.type !== 'rateMultiplier') continue;
    m *= e.multiplier;
  }
  return m;
}
export const rateMult = eventRateMult;

/** 이번 정산 이자(올림) */
export function interestDue(g: GameState, id: DebtId): number {
  const run = g.run;
  const d = run.debts[id];
  if (d.principal <= 0) return 0;
  const rate = lenderRate(g, id);
  const base = d.principal;
  // 금리 상한이 붙은 몫(처음 코인 빚)
  const capRate = d.rateCap != null && d.inherited > 0 ? Math.min(rate, d.rateCap) : rate;
  const inh = capRate < rate ? Math.min(d.inherited, base) : 0;
  const inhSave = inh * (rate - capRate);
  // 금리 상한이 붙은 몫은 고정금리다: 금리 인상 사건의 배수를 받지 않는다(U-39 ⑥)
  const fixed = inh * capRate;
  const due = ceilS((base * rate - inhSave - fixed) * eventRateMult(g) + fixed);
  // 돌발 딜이 건 배수(dealFx.ts): 면제 0, 절반 0.5, 벌 1.5, 2. + 0: 0 일 때 −0 이 나오지 않게
  // 대주주가 된 돈줄(숲속 증권, stockFx.ts): 오소리 대부 51% 면 오소리 이자 절반
  // 이자막이부(두꺼비 점집 부적): 1 − 효과. 배수가 모두 1 이면 지금 값 그대로다(올림을 한 번 더 하지 않는다)
  const dm = dealRateMul(run, id) * stockRateMul(run, id) * interestMul(g);
  return dm === 1 ? due : ceilS(due * dm) + 0;
}
/** 그 채권처 빚 가운데 고정금리(금리 상한이 붙은 처음 코인 빚)의 이자. 금리 인상에도 그대로다. 이자막이부는 여기에도 곱한다(정산의 이자와 맞게) */
export function fixedInterest(g: GameState, id: DebtId): number {
  const d = g.run.debts[id];
  if (d.principal <= 0 || d.rateCap == null || !(d.inherited > 0)) return 0;
  if (!(d.rateCap < lenderRate(g, id))) return 0;
  return Math.min(d.inherited, Math.max(0, d.principal)) * d.rateCap * interestMul(g);
}


/** 이번 정산의 생활비. 오소리 대부가 라면값을 낸 정산(run.livingWaiveNext, 연속 청산 세 번째)은 0 */
export function livingDue(g: GameState): number {
  if (g.run.livingWaiveNext) return 0;
  return ceilS(LITE_LIVING * traitLivingMul(g.run)) + 0; // 이번 생의 사정: 라면 끊기 0, 단타 중독의 오래 든 판 2배. + 0: 0 일 때 −0 이 나오지 않게
}

export const isShark2Open = (run: RunState): boolean => run.shark2Open;

