// 종목 쳇바퀴 + 공용 설비 사다리(GDD_v2 3.3·3.4).
import { balance, COINS, coinWheelDefs, tierById, tierDefs, wheelByCoin } from './data';
import { ceilS, floorS } from './rng';
import { treeLevel, traitMul } from './legacy';
import { ownedCoins, price, refPrice, stage } from './selectors';
import { resetTierIfEmpty, runLevel, tierLevel, wheelLevel } from './upgrades';
import { logEvent } from './util';
import type { CoinId, EquipmentUnit, GameState, Res, RunState } from './types';

const A = balance.assets;

export const unitsOfTier = (run: RunState, tier: string) => run.equipment.filter((u) => u.tier === tier).length;
export const nextTierCost = (run: RunState, tier: string): number => ceilS(tierById[tier].cost * Math.pow(A.costGrowth, unitsOfTier(run, tier)));
export const tierMaxUnits = (tier: string): number => tierById[tier]?.maxUnits ?? A.maxUnits;
export const needsStaff = (tier: string): boolean => tierById[tier]?.wage != null;
/** 도는 설비: 켜져 있고, 붙은 종목 쳇바퀴가 켜져 있고, 알바가 필요한 설비면 알바가 있어야 한다. */
export const isActive = (run: RunState, u: EquipmentUnit): boolean => u.on && !!run.coinWheels[u.coin]?.on && (!needsStaff(u.tier) || !!u.staffed);

/** 한 대의 정산당 캐는 값(세대 시작가 기준 도토리어치). */
export function equipGross(g: GameState, u: EquipmentUnit): number {
  const run = g.run;
  const t = tierById[u.tier];
  const w = wheelByCoin[u.coin];
  const oil = 1 + 0.02 * wheelLevel(run, u.coin, 'oil');
  const tierUp = 1 + 0.02 * tierLevel(run, u.tier);
  const craft = 1 + 0.05 * treeLevel(g.family, 'craft');
  return t.grossPerSettle * w.yieldMul * oil * tierUp * craft * traitMul(g, 'equipYieldMul');
}
/** 한 대의 정산당 전기세(도토리, 올림). */
export function equipPower(g: GameState, u: EquipmentUnit): number {
  const t = tierById[u.tier];
  const w = wheelByCoin[u.coin];
  if (t.wage != null) return 0; // 알바가 발로 돌린다: 전기세 대신 일당
  return ceilS(t.grossPerSettle * w.powerMul * (1 - 0.01 * wheelLevel(g.run, u.coin, 'power')));
}
/** 지금 시세로 본 순수입 = 캐는 값 × (지금 가격 ÷ 세대 시작가) − 전기세. 0 이하면 역마진. */
export function equipNetNow(g: GameState, u: EquipmentUnit): number {
  const run = g.run;
  return equipGross(g, u) * (price(run, u.coin) / refPrice(run, u.coin)) - equipPower(g, u);
}
export const isReverseMargin = (g: GameState, u: EquipmentUnit): boolean => equipNetNow(g, u) <= 1e-9;
/** 켜진 설비의 캐는 값 가운데 가장 큰 종목의 비중(%, 내림)과 그 종목. */
export function mineConcentration(g: GameState): { pct: number; coin: CoinId | null } {
  const per: Partial<Record<CoinId, number>> = {};
  let total = 0;
  for (const u of g.run.equipment) {
    if (!isActive(g.run, u)) continue;
    const v = equipGross(g, u);
    per[u.coin] = (per[u.coin] ?? 0) + v;
    total += v;
  }
  let top: CoinId | null = null;
  for (const c of COINS) if ((per[c] ?? 0) > (top ? per[top]! : 0)) top = c;
  return top ? { pct: floorS((per[top]! / total) * 100), coin: top } : { pct: 0, coin: null };
}

// ── 구매·붙이기·끄기·팔기 ───────────────────────────────────────────────
export function tierBlockReason(g: GameState, tier: string, coin: CoinId): string | null {
  const run = g.run;
  const t = tierById[tier];
  if (!t) return '없는 설비';
  if (ownedCoins(run).length === 0) return '종목 쳇바퀴가 필요합니다';
  if (run.house < t.needHouse) return '내 집이 필요합니다(통나무집 이상)';
  if (!run.coinWheels[coin]) return '그 종목 쳇바퀴가 없습니다';
  const buyable = (A as unknown as { buyable?: string[] }).buyable;
  if (buyable && !buyable.includes(tier)) return '집에 들일 수 없는 설비입니다';
  if (unitsOfTier(run, tier) >= tierMaxUnits(tier)) return '놓을 자리가 없습니다';
  if (run.cash < nextTierCost(run, tier)) return '현금 부족';
  return null;
}

/** 설비 한 대를 없앤다(압류·공매·판매 공통). 단계가 비면 그 단계 업그레이드도 사라진다. */
export function removeEquip(run: RunState, uid: string): EquipmentUnit | null {
  const i = run.equipment.findIndex((x) => x.uid === uid);
  if (i < 0) return null;
  const [u] = run.equipment.splice(i, 1);
  resetTierIfEmpty(run, u.tier);
  return u;
}
export function sellEquip(g: GameState, uid: string): Res {
  const run = g.run;
  const u = run.equipment.find((x) => x.uid === uid);
  if (!u) return { ok: false, code: 'none' };
  if (u.tagBy) {
    logEvent(run, 'sell_blocked', `${tierById[u.tier].name}: 딱지가 붙어 팔 수 없음`);
    return { ok: false, code: 'tagged', msg: '딱지가 붙어 있어 팔 수 없습니다.' };
  }
  const got = floorS(u.cost * A.sellRate);
  removeEquip(run, uid);
  run.cash += got;
  logEvent(run, 'sell', `${tierById[u.tier].name} 판매`, got);
  return { ok: true, amount: got };
}

export { tierDefs, coinWheelDefs, runLevel, stage };
