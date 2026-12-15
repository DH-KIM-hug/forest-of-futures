// 완납 선물(U-90, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 4.8): 나무를 걷어낸 자리.
// 숫자가 아닌 단추와 습관(반 익절, 뒤집기, 물타기, 쪼개 넣기, 하루 한도, 차트 창, 마진콜 전화, 기본 손절과 따라오는 손절, 금테)은
// 가문이 처음 빚을 다 갚는 날(완납 영수증 LX01) 한꺼번에 열리고, 그 뒤로 계속 남는다. 문은 모두 inAct2.
// 숫자는 data/lite.json "kit". lite.ts 를 가져오면 돌고 도는 import 가 된다(lite.ts → actions.ts → futures.ts → kit.ts): json 을 직접 읽는다.
import liteJson from '../../data/lite.json';
import { inAct2 } from './act2';
import { refuse } from './loans';
import type { GameState, Res, RunState } from './types';

export const KIT: { defaultSlRoe: number; trail: { start: number; gap: number; floor: number }; goldLev: number } = liteJson.kit;

/** 새 포지션의 기본 손절(ROE %). 완납 전이면 null */
export const defaultSl = (g: GameState): number | null => (inAct2(g) ? KIT.defaultSlRoe : null);

/** 따라오는 손절: 지금 손절(ROE %), 가장 높았던 ROE, 지금 ROE → 새 손절. 완납 전이거나, 손절이 없거나(끈 판), 올릴 것이 없으면 null */
export function trailStop(g: GameState, sl: number | null, peak: number, roe: number): number | null {
  if (!inAct2(g) || sl === null) return null;
  const t = KIT.trail;
  if (peak < t.start) return null;
  const want = Math.min(Math.max(t.floor, Math.floor(peak - t.gap + 1e-6)), Math.floor(roe + 1e-6) - 1);
  return want > sl ? want : null;
}

/** 하루 손실 한도에 닿았는가(한도를 걸 수 있는지는 setDayLimit 이 본다) */
export const dayLimitHit = (run: RunState): boolean =>
  run.dayLossLimit !== null && run.dayLossLimit !== undefined && (run.stats.dayLoss ?? 0) >= run.dayLossLimit;

/** 하루 손실 한도를 정한다. null = 끔 */
export function setDayLimit(g: GameState, value: number | null): Res {
  if (!inAct2(g)) return refuse('locked', '아직 없는 단추입니다.');
  if (value !== null && !(value > 0)) return refuse('value', '한도는 0보다 커야 합니다.');
  g.run.dayLossLimit = value === null ? null : Math.floor(value);
  return { ok: true };
}
