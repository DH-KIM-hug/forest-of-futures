// 두꺼비 점집 부적(U-89, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 4.2~4.4절).
// 18장(효과 여섯 × 등급 셋). 레벨은 가문(family.talisman)에 남아 파산과 환생을 넘는다. 뽑기는 2막에서만, 효과는 레벨이 있으면 어느 생에서나 든다(3.5절).
// 원칙: 시세와 청산 공식은 건드리지 않는다. 현금, 공짜 증거금, 이자, 배당만 조금 움직인다. 한 효과의 세 장을 합쳐도 5%를 넘지 않는다.
// 뽑기의 난수는 가문의 것(family.talisman.rng)이다. 거래 난수(run.rng)는 건드리지 않는다.
// selectors.ts, stocks.ts, futures.ts 가 읽으므로 엔진 모듈은 act2.ts 와 rng.ts 만 가져온다(돌고 도는 import 를 막는다).
import talismanJson from '../../data/talisman_lite.json';
import { inAct2 } from './act2';
import { nextRandom } from './rng';
import type { GameState, Res, TalismanDraw, TalismanFx, TalismanState, TalismanTier } from './types';

interface TierDef { id: TalismanTier; cap: number; w: number }
interface TalismanMeta { decay: number; fee: { base: number; step: number }; pity: number; tiers: TierDef[]; effects: { id: TalismanFx; name: string }[] }
const M = talismanJson as unknown as TalismanMeta;
const tierById = Object.fromEntries(M.tiers.map((t) => [t.id, t])) as Record<TalismanTier, TierDef>;
const refuse = (code: string, msg: string): Res => ({ ok: false, code, msg });

export const talismanId = (fx: TalismanFx, tier: TalismanTier): string => `${fx}.${tier}`;
/** 18장의 id. 효과 차례 안에서 등급 차례 */
export function talismanIds(): string[] {
  return M.effects.flatMap((e) => M.tiers.map((t) => talismanId(e.id, t.id)));
}
/** 한 장의 효과 = 등급 상한 × (1 − decay^레벨). 상한에 다가갈 뿐 닿지 않는다 */
export function tierFx(tier: TalismanTier, lv: number): number {
  return lv > 0 ? tierById[tier].cap * (1 - Math.pow(M.decay, lv)) : 0;
}
const levelOf = (g: Pick<GameState, 'family'>, id: string): number => g.family.talisman?.lv?.[id] ?? 0;
/** 그 효과의 세 장을 합친 효과 */
export function talismanFx(g: Pick<GameState, 'family'>, fx: TalismanFx): number {
  let v = 0;
  for (const t of M.tiers) v += tierFx(t.id, levelOf(g, talismanId(fx, t.id)));
  return v;
}
/** 다음 복채 = base + step × 낸 수. 큰 부적과 공짜 뽑기는 세지 않는다 */
export function talismanFee(g: Pick<GameState, 'family'>): number {
  return M.fee.base + M.fee.step * (g.family.talisman?.draws ?? 0);
}

/** 한 장을 뽑는다. paid = 복채를 낸다, big = 큰 부적 표 한 장(늘 보라), free = 공짜 뽑기 한 번. ok 면 res.talisman */
export function drawTalisman(g: GameState, kind: 'paid' | 'big' | 'free'): Res {
  const run = g.run;
  if (!inAct2(g)) return refuse('locked', '빚을 다 갚은 날 문을 엽니다.');
  if (run.over) return refuse('over', '오늘은 문을 닫았네.');
  const t: TalismanState = g.family.talisman;
  const fee = talismanFee(g);
  if (kind === 'paid' && run.cash < fee) return refuse('cash', '복채가 모자라네.');
  if ((kind === 'big' && t.tokens < 1) || (kind === 'free' && t.free < 1)) return refuse('none', '남은 것이 없네.');
  // 처음 뽑는 가문은 이 생의 씨앗에서 난수를 심는다(그 뒤로는 가문의 것이 이어진다)
  if (t.rng === 0) t.rng = (run.seed * 2654435761) | 0 || 1;
  let tier: TalismanTier = 'purple';
  if (kind !== 'big') {
    const r = nextRandom(t) * 100;
    let acc = 0;
    tier = M.tiers[M.tiers.length - 1].id;
    for (const d of M.tiers) {
      acc += d.w;
      if (r < acc) { tier = d.id; break; }
    }
  }
  const fx = M.effects[Math.floor(nextRandom(t) * M.effects.length)].id;
  let bigEarned = false;
  if (kind === 'paid') {
    run.cash -= fee;
    t.draws += 1;
    t.pity += 1;
    if (t.pity >= M.pity) {
      t.pity -= M.pity;
      t.tokens += 1;
      bigEarned = true;
    }
  } else if (kind === 'big') t.tokens -= 1;
  else t.free -= 1;
  const id = talismanId(fx, tier);
  const fxBefore = talismanFx(g, fx);
  const lvBefore = levelOf(g, id);
  t.lv[id] = lvBefore + 1;
  const talisman: TalismanDraw = { id, fx, tier, kind, lvBefore, lvAfter: lvBefore + 1, fxBefore, fxAfter: talismanFx(g, fx), paid: kind === 'paid' ? fee : 0, bigEarned };
  return { ok: true, talisman };
}

// ── 여섯 자리의 돈(붙는 곳: futures.ts, selectors.ts, stocks.ts, settlement.ts) ─────────────
const part = (x: number, fx: number): number => Math.floor(x * fx + 1e-9);
/** 재물부: 따고 닫은 판의 손익에 얹는 돈 */
export const wealthBonus = (g: GameState, pnl: number): number => (pnl > 0 ? part(pnl, talismanFx(g, 'wealth')) : 0);
/** 기사회생부: 기사회생 판의 손익에 얹는 돈 */
export const comebackBonus = (g: GameState, pnl: number): number => (pnl > 0 ? part(pnl, talismanFx(g, 'comeback')) : 0);
/** 액막이부: 강제 청산 때 돌아오는 돈. margin0 에는 물타기로 넣은 돈이 이미 들어 있다 */
export const wardRefund = (g: GameState, margin0: number): number => part(margin0, talismanFx(g, 'ward'));
/** 명줄부: 판이 처음 청산가에 닿을 때 얹는 공짜 증거금 */
export const lifelineAmt = (g: GameState, margin0: number): number => part(margin0, talismanFx(g, 'life'));
/** 이자막이부: 이자에 곱하는 값 */
export const interestMul = (g: GameState): number => 1 - talismanFx(g, 'interest');
/** 곳간부: 배당에 더 얹는 돈(수수료 환급에는 붙지 않는다) */
export const barnExtra = (g: GameState, dividends: number): number => part(dividends, talismanFx(g, 'barn'));
