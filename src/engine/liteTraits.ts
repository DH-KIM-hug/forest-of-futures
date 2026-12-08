// 재미 확장 2번(2026-12-08): 환생 때 고르는 「이번 생의 사정」 카드(라이트 전용).
// 둘째 생부터 새 생이 열릴 때 카드 세 장(무작위 개성 카드 둘 + 평범한 다로미)을 내밀고, 하나를 고르면 그 생 내내 간다.
// 카드는 수수료, 생활비, 빌릴 수 있는 돈, 쓸 수 있는 단추만 바꾼다. 시세와 청산 공식은 건드리지 않고, 고른다고 재산이 늘지도 않는다.
// 숫자와 글은 data/traits_lite.json. 효과를 읽는 곳: skilltree.ts(수수료, 고비 보상), selectors.ts(생활비, 한도, 금리), futures.ts(배율, 종목, 예약, 반 익절, 물타기, 환급).
// 이 파일은 다른 엔진 파일을 부르지 않는다(어디서든 불러도 돌려 부르기가 생기지 않게).
import traitsJson from '../../data/traits_lite.json';
import { balance } from './data';
import { nextRandom } from './rng';
import type { DebtId, GameState, LenderId, Res, RunState } from './types';

export interface LiteTraitEffect {
  /** 이 배율 아래로는 새 판을 못 연다 */
  levMin?: number;
  /** 이 배율 이상은 거래소 수수료율 0 */
  feeFreeLevMin?: number;
  /** 거래소 수수료율에 곱한다 */
  feeMul?: number;
  /** 익절, 손절을 걸 수 없다 */
  noStops?: boolean;
  /** 연 지 이 초 안에 닫으면(강제 청산 제외) 수수료를 돌려받는다 */
  refundWithinSec?: number;
  /** 한 판을 이 초 넘게 들면 그 정산의 생활비에 livingMulOnHold 를 곱한다 */
  holdOverSec?: number;
  livingMulOnHold?: number;
  /** 정산 생활비에 곱한다 */
  livingMul?: number;
  /** 돈줄의 한도에서 뺀다 */
  limitCut?: Partial<Record<LenderId, number>>;
  /** 이 종목에만 새 판을 연다 */
  onlyMarket?: string;
  /** 이 종목은 거래소 수수료율 0 */
  feeFreeMarket?: string;
  /** 고비 보상의 몫에 더한다(나무의 상한은 넘지 않는다) */
  popPlus?: number;
  /** 고르는 순간 손의 돈에 더한다 */
  startCash?: number;
  /** 고르는 순간 빚에 더한다 */
  startDebt?: Partial<Record<DebtId, number>>;
  /** 돈줄의 금리에 곱한다 */
  rateMul?: Partial<Record<DebtId, number>>;
  /** 들고 있는 동안 위험이 이 값을 넘겼던 판은 나올 때 수수료 0 */
  exitFreeDanger?: number;
  /** 반 익절을 못 쓴다 */
  noHalf?: boolean;
  /** 물타기를 못 쓴다 */
  noWater?: boolean;
  /** 이 돈줄에는 더 못 빌린다(한도 = 지금 빚) */
  noBorrow?: LenderId[];
  /** 3단계의 리딩방이 읽는다 */
  leadroom?: { firstVipFree?: boolean; joinFeeMul?: number; dmMul?: number; successFee?: number };
}
export type TraitLock = 'lev' | 'stops' | 'market' | 'half' | 'water';
export interface LiteTraitDef {
  id: string; name: string; perk: string; flaw: string;
  /** 잠긴 단추를 눌렀을 때의 한 줄 */
  lock?: Partial<Record<TraitLock, string>>;
  /** 이 기능이 있어야 카드가 나온다 */
  needs?: string;
  effect: LiteTraitEffect;
}
const DATA = traitsJson as unknown as { offer: { random: number; plain: string }; traits: LiteTraitDef[] };
export const LITE_TRAITS: LiteTraitDef[] = DATA.traits;
export const liteTraitById: Record<string, LiteTraitDef> = Object.fromEntries(LITE_TRAITS.map((t) => [t.id, t]));
/** 늘 세 번째 자리에 놓이는 카드: 아무것도 바꾸지 않는다 */
export const PLAIN_TRAIT: string = DATA.offer.plain;
/** 카드가 기대는 기능이 게임에 들어와 있는가(needs). 리딩방은 3단계에서 켠다 */
export const TRAIT_FEATURES: Record<string, boolean> = { leadroom: true };

const NONE: LiteTraitEffect = {};
/** 이번 생의 카드(라이트 생에서 고른 것). 없거나, 라이트가 아니거나, 없어진 카드면 null */
export const traitOf = (run: RunState): LiteTraitDef | null => (run.lite && run.traitId ? liteTraitById[run.traitId] ?? null : null);
/** 이번 생의 카드가 바꾸는 것(없으면 빈 것) */
export const traitFx = (run: RunState): LiteTraitEffect => traitOf(run)?.effect ?? NONE;
/** 카드를 받아 놓고 아직 고르지 않았다 */
export const traitPending = (run: RunState): boolean => !!run.lite && !run.over && run.traitId === undefined && !!run.traitOffer?.length;
/** 잠긴 단추의 한 줄 */
export const traitLockText = (run: RunState, what: TraitLock): string => traitOf(run)?.lock?.[what] ?? '이번 생에는 쓸 수 없어요.';
const no = (code: string, msg: string): Res => ({ ok: false, code, msg });
/** 카드가 막은 행동의 거절 */
export const traitRefuse = (run: RunState, what: TraitLock): Res => no('trait', traitLockText(run, what));

/** 새 판을 열 수 없는 배율인가 */
export const traitLevLocked = (run: RunState, lev: number): boolean => { const m = traitFx(run).levMin; return m !== undefined && lev < m; };
/** 새 판을 열 수 없는 종목인가 */
export const traitMarketLocked = (run: RunState, market: string): boolean => { const m = traitFx(run).onlyMarket; return m !== undefined && market !== m; };
/** 거래소 수수료율(나무의 할인과 보험료를 붙이기 전): 카드가 0 으로 만들거나 곱한다 */
export function traitFeeBase(run: RunState, base: number, lev: number, market?: string): number {
  const fx = traitFx(run);
  if (fx.feeFreeLevMin !== undefined && lev >= fx.feeFreeLevMin) return 0;
  // 종목을 모르고 묻는 셈(나무 화면 등): 그 종목밖에 못 여는 생이면 어느 판이든 그 종목이다
  if (fx.feeFreeMarket !== undefined && (market === fx.feeFreeMarket || (market === undefined && fx.onlyMarket === fx.feeFreeMarket))) return 0;
  return base * (fx.feeMul ?? 1);
}
/** 이번 생에는 어느 판이든 거래소 수수료가 없는가(고장 난 폰, 외길 인생): 무료 거래가 끝났다는 문자를 보낼 일이 없다 */
export function traitAllFree(run: RunState): boolean {
  const fx = traitFx(run);
  return (fx.feeFreeMarket !== undefined && fx.onlyMarket === fx.feeFreeMarket) || (fx.feeFreeLevMin !== undefined && fx.levMin !== undefined && fx.levMin >= fx.feeFreeLevMin);
}
/** 돈줄의 금리에 곱하는 값 */
export const traitRateMul = (run: RunState, id: DebtId): number => traitFx(run).rateMul?.[id] ?? 1;
/** 정산 생활비에 곱하는 값(카드의 몫 × 오래 든 판의 몫) */
export const traitLivingMul = (run: RunState): number => (traitFx(run).livingMul ?? 1) * (run.lite ? run.livingMulNext ?? 1 : 1);
/** 지금 닫으면 수수료를 돌려받는 판인가(단타 중독: 연 지 몇 초 안) */
export function scalpWindow(run: RunState, p: { openTick: number; tut?: boolean }): boolean {
  const sec = traitFx(run).refundWithinSec;
  return sec !== undefined && !p.tut && run.tick - p.openTick <= sec;
}
/** 야수의 심장: 들고 있는 동안 위험을 넘겼던 판인가(한 번 넘기면 크기를 바꾸기 전까지 그대로다) */
export function beastExit(run: RunState, p: { maxDanger?: number }): boolean {
  const d = traitFx(run).exitFreeDanger;
  return d !== undefined && (p.maxDanger ?? 0) >= d;
}
/** 나올 때 수수료가 없는 판인가: 야수의 심장(위험을 넘겼던 판), 단타 중독(아직 환급 시간 안) */
export const traitExitFree = (run: RunState, p: { openTick: number; maxDanger?: number; tut?: boolean }): boolean => beastExit(run, p) || scalpWindow(run, p);

/** 이번 생에 내밀 세 장: 무작위 개성 카드 둘(서로 다르게) + 평범한 다로미. 같은 판에서는 늘 같다(게임의 난수는 건드리지 않는다) */
export function drawTraitOffer(g: GameState): string[] {
  const pool = LITE_TRAITS.filter((t) => t.id !== PLAIN_TRAIT && (!t.needs || TRAIT_FEATURES[t.needs])).map((t) => t.id);
  const h = { rng: ((g.run.seed ^ Math.imul(g.family.generation, 0x9e3779b1)) >>> 0) || 1 };
  nextRandom(h);
  const out: string[] = [];
  for (let i = 0; i < DATA.offer.random && pool.length; i++) out.push(pool.splice(Math.floor(nextRandom(h) * pool.length), 1)[0]);
  return [...out, PLAIN_TRAIT];
}
/** 새 생이 열릴 때(lite.ts liteAfterLoan): 둘째 생부터 카드 세 장을 내민다. 첫 생에는 없다 */
export function offerLiteTraits(g: GameState): void {
  const run = g.run;
  if (!run.lite || run.traitId !== undefined || g.family.generation <= balance.start.generation) return;
  run.traitOffer = drawTraitOffer(g);
}
/** 내민 카드 가운데 하나를 고른다(생에 한 번). 오소리 특판은 이때 손의 돈과 빚이 같이 는다 */
export function pickLiteTrait(g: GameState, id: string): Res {
  const run = g.run;
  if (run.over) return { ok: false };
  if (!run.lite) return no('lite', '고를 카드가 없습니다.');
  if (run.traitId !== undefined) return no('picked', '이번 생의 카드는 이미 골랐습니다.');
  const def = liteTraitById[id];
  if (!def || !run.traitOffer?.includes(id)) return no('offer', '받지 않은 카드입니다.');
  run.traitId = id;
  delete run.traitOffer;
  const fx = def.effect;
  if (fx.startCash) run.cash += fx.startCash;
  for (const [k, v] of Object.entries(fx.startDebt ?? {})) run.debts[k as DebtId].principal += v ?? 0;
  // 금리가 달라지는 돈줄: 물려받은 몫의 금리 상한(라이트의 코인 빚)도 같이 움직인다
  for (const [k, m] of Object.entries(fx.rateMul ?? {})) { const d = run.debts[k as DebtId]; if (d.rateCap != null && m != null) d.rateCap *= m; }
  return { ok: true };
}
