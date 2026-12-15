// 오소리 사무소의 장부(U-38): 빚을 몫(금리)별 줄로 읽고, 갚을 때 줄어드는 이자와 금박 도장을 만든다.
// 순수 읽기 모델이다. 규칙은 엔진의 것만 쓴다(금리 = selectors.ts lenderRate, 갚는 순서 = loans.ts stamp: 빌린 돈 → 코인 빚).
import { balance, lenderById } from '../../engine/data';
import { lenderRate, rateMult } from '../../engine/selectors';
import { interestMul } from '../../engine/talisman';
import type { GameState } from '../../engine/types';

/** 장부 한 줄. first = 빌린 돈(오소리 금리), mom = 코인 빚(처음 30만, 금리 상한 rateCap) */
export interface LedgerRow { key: 'first' | 'mom'; label: string; ratePct: number; left: number; start: number; interest: number; /** 고정금리(금리 인상 사건에도 그대로) */ fixed: boolean }

/** 금박 도장 하나에 필요한 상환액. 환생 때 받는 황금 실물 도토코인과 같은 기준이다(SKILLTREE_TRADE.md: 갚은 원금 5만당 1개). */
export const STAMP_STEP = 50_000;
const ceil = (x: number) => Math.ceil(x - 1e-9);

/** 이번 생에 오소리 대부에게 갚은 원금 */
export const repaidOffice = (g: GameState): number => (g.run.stats['repaid.shark1'] as number | undefined) ?? 0;

export function ledgerRows(g: GameState): LedgerRow[] {
  const d = g.run.debts.shark1;
  // 금리는 엔진이 매기는 값이다(라이트 금리 사다리 U-65, 이번 생의 사정). 옛 장부는 lenders.json 의 금리(1.3%)를 읽어 갚을 때 줄어드는 이자를 부풀렸다(U-75 고침 F3)
  const rate = lenderRate(g, 'shark1');
  const m = rateMult(g);
  const unit = lenderById.shark1.borrowUnit ?? 100_000;
  const borrows = (g.run.stats['borrow.shark1'] as number | undefined) ?? 0;
  const momLeft = Math.min(d.inherited ?? 0, d.principal);
  const firstLeft = Math.max(0, d.principal - momLeft);
  const momRate = d.rateCap != null ? Math.min(rate, d.rateCap) : rate;
  const momStart = (balance.start.debts as Record<string, number>).shark1 ?? 0;
  const rows: LedgerRow[] = [];
  // 코인 빚의 금리 상한이 오소리 금리보다 낮으면 그 몫은 고정금리다: 금리 인상 사건의 배수를 받지 않는다(U-39 ⑥, 엔진 interestDue 와 같은 셈)
  const momFixed = d.rateCap != null && d.rateCap < rate;
  // 이자막이부(두꺼비 점집 부적): 엔진처럼 금리로 센 이자에 마지막으로 곱한다(selectors.ts interestDue). 금리 숫자(ratePct)는 대부의 금리 그대로
  const im = interestMul(g);
  const row = (key: LedgerRow['key'], label: string, r: number, left: number, start: number, fixed = false) => {
    if (start <= 0 && left <= 0) return;
    const due = ceil(left * r * (fixed ? 1 : m));
    rows.push({ key, label, ratePct: +(r * 100).toFixed(1), left, start: Math.max(start, left), interest: im === 1 ? due : ceil(due * im), fixed });
  };
  // 빌린 적이 없는데 이 줄에 돈이 있으면 못 낸 이자·생활비가 얹힌 것이다
  row('first', borrows >= 1 ? '처음 빌린 돈' : '밀려서 얹힌 돈', rate, firstLeft, borrows >= 1 ? unit : 0);
  row('mom', '코인 빚', momRate, momLeft, momStart, momFixed); // 날다람쥐코인을 사려고 빌린 30만
  return rows;
}

/** amount 를 갚으면 정산마다 이자가 얼마나 주는가(빌린 돈 줄부터 지운다) */
export function interestCut(g: GameState, amount: number): number {
  const m = rateMult(g);
  let left = amount, cut = 0;
  for (const r of ledgerRows(g)) {
    const a = Math.min(r.left, left);
    left -= a;
    cut += a * (r.ratePct / 100) * (r.fixed ? 1 : m);
  }
  // 이자막이부가 깎은 뒤의 이자가 준다(줄의 이자와 같은 자리에서 곱한다)
  return Math.floor(cut * interestMul(g) + 1e-9);
}


/** 장부에서 일어난 일(이야기 장면의 열쇠). 갚기 전·후의 장부를 견준다. 한 번에 여러 줄을 넘으면 가장 뒤의 것 하나만. */
export type LedgerBeat = 'firstCleared' | 'mom20' | 'mom10' | 'momCleared';
export function ledgerBeat(before: GameState, after: GameState): LedgerBeat | null {
  const at = (g: GameState, k: LedgerRow['key']) => ledgerRows(g).find((r) => r.key === k)?.left ?? 0;
  const was = (k: LedgerRow['key']) => at(before, k), now = (k: LedgerRow['key']) => at(after, k);
  if (after.run.debts.shark1.principal >= before.run.debts.shark1.principal) return null;
  if (was('mom') > 0 && now('mom') <= 0 && after.run.debts.shark1.principal <= 0) return 'momCleared';
  if (was('mom') > 100_000 && now('mom') <= 100_000) return 'mom10';
  if (was('mom') > 200_000 && now('mom') <= 200_000) return 'mom20';
  if (was('first') > 0 && now('first') <= 0) return 'firstCleared';
  return null;
}

/** 지금 갚으면 무엇을 사는가(U-42 ⑤: 이긴 장면의 [갚으러 간다] 단추에 적는다). keep = 손에 남길 돈(다음 정산에 낼 돈).
 *  amount = 갚을 수 있는 돈(손에 든 돈 − keep, 남은 빚까지), cut = 정산마다 줄어드는 이자, stamps = 새로 찍히는 금박 도장, from → to = 다음 도장까지의 막대(%) */
export interface RepayBuys { amount: number; /** 도장 단위의 몇 배(엔진 stamp 의 mult) */ mult: number; cut: number; stamps: number; from: number; to: number; text: string }
export function repayBuys(g: GameState, keep: number): RepayBuys | null {
  const left = g.run.debts.shark1.principal;
  const unit = (lenderById.shark1 as { stampUnit: number }).stampUnit;
  const free = Math.floor(g.run.cash - Math.max(0, keep));
  // 갚는 돈은 도장 단위(1만)로 끊는다. 남은 빚이 그보다 적으면 남은 빚 전부
  const mult = Math.floor(Math.min(free, left) / unit);
  const amount = mult >= 1 ? mult * unit : left <= free && left > 0 ? left : 0;
  if (!(amount > 0)) return null;
  const cur = repaidOffice(g) % STAMP_STEP;
  const stamps = Math.floor((cur + amount) / STAMP_STEP);
  const from = Math.round((cur / STAMP_STEP) * 100), to = Math.round((((cur + amount) % STAMP_STEP) / STAMP_STEP) * 100);
  const cut = interestCut(g, amount);
  const nn = (x: number) => Math.round(x).toLocaleString('ko-KR');
  // 황금이 없다(U-62): 갚으면 이자만 준다
  return { amount, mult: Math.max(1, mult), cut, stamps, from, to, text: `${nn(amount)} 갚으면 이자 −${nn(cut)}` };
}
