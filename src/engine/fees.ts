// 거래소 수수료, 무료 거래, 배율 상한, 고비 보상.
// 시세·청산 공식은 건드리지 않는다. 바꾸는 것은 비용(수수료)과 고비 보상뿐.
// lite.ts 를 가져오면 돌고 도는 import 가 된다(lite.ts → actions.ts → futures.ts → fees.ts): json 을 직접 읽는다.
import liteJson from '../../data/lite.json';
import { balance } from './data';
import { traitFeeBase, traitFx } from './liteTraits';
import { happyHourLeft } from './dealFx';
import { feeRateLevels, popRateAt, popRateCap } from './skilltree';
import type { GameState, RunState } from './types';

// ── FRX 숲거래소 오픈 기념(U-40 → 2026-12-08 첫 10거래 무료) ─────────────
// 새로 문을 연 거래소라 생마다 처음 freeTrades 번의 거래(새로 연 판)는 수수료를 받지 않는다. 그 판은 나올 때도 무료다(Position.feeFree, 수수료율 0 이 판에 적힌다).
// 무료로 연 판의 추가 진입은 무료고 수를 줄이지 않는다(쪼개 넣기의 둘째, 셋째 몫도 한 주문이다). 그 판을 반 익절한 뒤의 추가 진입만 수수료를 낸다(futures.ts addToPosition):
// 넣었다 뺐다를 되풀이해 판 하나로 끝없이 무료 거래를 하는 길을 막는다.
// 다 쓰면 기본 수수료율이 afterFeeRate 가 되고, 등급과 나무의 할인은 거기서부터 붙는다.
// 시세·청산 공식은 그대로다(수수료만 다르다).
interface OpeningEvent { freeTrades: number; afterFeeRate: number }
export const openingEvent = (): OpeningEvent | null => (balance.trading as { openingEvent?: OpeningEvent }).openingEvent ?? null;
/** 이번 생에 쓴 무료 거래 수(새로 연 판. 길잡이 판과 추가 진입은 세지 않는다). 이 셈이 없던 옛 저장은 끝난 거래 수로 어림한다 */
export function freeTradesUsed(run: RunState): number {
  const used = run.stats.freeTradesUsed as number | undefined;
  if (used !== undefined) return used;
  return Math.min(openingEvent()?.freeTrades ?? 0, run.futures.closedTrades);
}
/** 남은 무료 거래 수(이벤트가 없으면 0). 지금 열 판이 무료인가 = 이 값이 0 보다 크다 */
export function feeEventLeft(run: RunState): number {
  const ev = openingEvent();
  return ev ? Math.max(0, ev.freeTrades - freeTradesUsed(run)) : 0;
}
/** 새 판을 열었다(길잡이 판이 아닐 때 부른다): 무료 거래가 남았으면 하나를 쓴다. 다 쓴 뒤로는 세지 않는다(쓴 수는 freeTrades 에서 멈춘다) */
export function spendFreeTrade(run: RunState): void {
  if (feeEventLeft(run) > 0) run.stats.freeTradesUsed = freeTradesUsed(run) + 1;
}
/** 수수료를 내는 판의 기본 수수료율(무료 거래와 상관없다): 이벤트가 있으면 afterFeeRate, 없으면 trading.feeRate. 등급 할인이 붙는다 */
export function paidBaseFeeRate(run: RunState): number {
  if (happyHourLeft(run) > 0) return 0; // 번개 해피아워(돌발 딜, dealFx.ts): 그동안 여는 판은 거래소 수수료가 없다
  const ev = openingEvent();
  return tierFee(ev ? ev.afterFeeRate : (balance.trading.feeRate as number), run.feeTier ?? 0);
}
/** 나무의 할인을 곱하기 전의 기본 수수료율(지금 새로 여는 판의 것): 무료 거래가 남았으면 0, 다 썼으면 afterFeeRate, 이벤트가 없는 판은 trading.feeRate. */
export function baseFeeRate(run: RunState): number {
  return openingEvent() && feeEventLeft(run) > 0 ? 0 : paidBaseFeeRate(run);
}
/** FRX 회원 등급의 수수료 할인(U-56 ③, 사용자 결정): 새싹 위로 한 등급마다 0.001%p, 절반까지(0.01% → 0.005%) */
export const TIER_FEE_STEP = 0.00001;
export function tierFee(base: number, tier: number): number {
  if (base <= 0) return base;
  return Math.max(base / 2, base - Math.max(0, Math.floor(tier)) * TIER_FEE_STEP);
}

// ── 수수료율 ────────────────────────────────────────────────────────────
export interface FeeCtx { /** 가진 돈을 전부 건다 */ allIn?: boolean; /** 반대 단추로 뒤집어 들어간다 */ flip?: boolean; /** 종목(이번 생의 사정 가운데 종목을 보는 카드가 읽는다, liteTraits.ts) */ market?: string }
/** 거래 수수료율 = 기본 × (1 − A1) × (1 − A4) × 꼬리들 + C2 보험료. 0 이 되지 않는다.
 *  꼬리(U-39 ⑨): R = 10배 이하 · B4 = 전부 걸기 · A3b = 뒤집어 들어감 · C3b = 하루 한도를 걸어 둔 동안. (U-47: B1 · B3a 는 수수료를 건드리지 않는다 — 한 번 버티기 · 고배율 축하금) */
export function feeRateRun(run: RunState, lev: number, ctx: FeeCtx = {}): number {
  // 이번 생의 사정(liteTraits.ts)이 거래소 수수료율을 0 으로 만들거나 곱한다. 나무의 할인과 비상금 주머니의 보험료는 그 뒤에 붙는다
  return feeRateLevels(run.skill ?? {}, traitFeeBase(run, baseFeeRate(run), lev, ctx.market), lev, { ...ctx, dayLimit: run.dayLossLimit !== null && run.dayLossLimit !== undefined });
}
/** 무료 거래가 남아 있어도 수수료를 내야 하는 몫의 수수료율(반 익절한 판의 추가 진입, 무료 거래가 끝났다는 문자에 적는 숫자). 무료 거래를 다 쓴 뒤의 feeRateRun 과 같다 */
export function paidFeeRateRun(run: RunState, lev: number, ctx: FeeCtx = {}): number {
  return feeRateLevels(run.skill ?? {}, traitFeeBase(run, paidBaseFeeRate(run), lev, ctx.market), lev, { ...ctx, dayLimit: run.dayLossLimit !== null && run.dayLossLimit !== undefined });
}
export const feeRate = (g: GameState, lev: number, ctx: FeeCtx = {}): number => feeRateRun(g.run, lev, ctx);
export const paidFeeRate = (g: GameState, lev: number, ctx: FeeCtx = {}): number => paidFeeRateRun(g.run, lev, ctx);

// ── 배율 상한 ───────────────────────────────────────────────────────────
export interface LevCapStep { cap: number; closedTrades?: number; waiver?: boolean }
/** 배율 단계(U-47): 처음부터 50배, 위험 고지 확인서에 발도장을 찍는 순간 200배. 거래 수로 여는 단계는 없다. */
export function effectiveLevCapsRun(run: RunState): LevCapStep[] {
  void run;
  return balance.progression.futures.levCaps as LevCapStep[];
}
export const effectiveLevCaps = (g: GameState): LevCapStep[] => effectiveLevCapsRun(g.run);

// ── 고비 보상 ───────────────────────────────────────────────────────────
/** 이번 생의 사정(외길 인생)이 몫을 더한다: 나무에 고비 보상이 없는 생도 그 몫은 받는다. 나무의 상한은 넘지 않는다(전광판 검증 ranking/src/verify.ts popRateMax) */
export const popBonusRate = (run: RunState): number => Math.min(popRateCap(), popRateAt(run.skill?.R ?? 0) + (traitFx(run).popPlus ?? 0));
export const popBonusAt = (): number[] => liteJson.popAt;
/** 이 판이 고비 하나를 넘을 때 받는 보상(도토리). 없으면 0 */
export const popBonusAmt = (run: RunState, margin0: number): number => Math.floor(margin0 * popBonusRate(run) + 1e-9);
