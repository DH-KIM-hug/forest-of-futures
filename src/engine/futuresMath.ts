import { trading as T } from '../../data/balance.json';
import { ceilS, floorS } from './rng';
import type { Position } from './types';

export const pnlOf = (p: Pick<Position, 'entry' | 'dir' | 'notional'>, price: number): number => (p.dir * (price - p.entry)) / p.entry * p.notional;
/** 수수료. rate 를 안 주면 기본 수수료율(스킬트리 없는 값). */
export const entryFee = (notional: number, rate: number = T.feeRate): number => ceilS(notional * rate) + 0; // + 0: 수수료율이 0 일 때 −0 이 나오지 않게
/** 청산가: 롱 진입가 × (1 − 증거금/N + 0.1%), 숏 진입가 × (1 + 증거금/N − 0.1%). 증거금은 펀딩비 차감 뒤 값. */
export function liqPrice(p: Pick<Position, 'entry' | 'dir' | 'margin' | 'notional'>): number {
  return p.dir === 1 ? p.entry * (1 - p.margin / p.notional + T.maintenanceRate) : p.entry * (1 + p.margin / p.notional - T.maintenanceRate);
}
/** 100% 선택 시 증거금 = floor(현금 / (1 + 배율 × 0.04%)). */
export function marginFromPct(cash: number, lev: number, pct: number, rate: number = T.feeRate): number {
  if (pct >= 100) return floorS(cash / (1 + lev * rate));
  return floorS((cash * pct) / 100);
}
/** 지금 값에 정리하면 돌려받는 돈. exitMul = 나올 때 수수료에 곱하는 값(스킬트리 A2, C1 의 꼬리, 기본 1).
 *  오소리가 대신 넣어 준 돈(옛 저장의 p.buf)은 정리할 때 먼저 돌려준다. 명줄부의 공짜 증거금(p.free)은 여기 넣지 않는다: 남은 몫은 freeBack 이 따로 셈한다 */
export const closeBack = (p: Pick<Position, 'entry' | 'dir' | 'margin' | 'notional' | 'buf' | 'free' | 'feeRate'>, price: number, exitMul = 1): number =>
  floorS(Math.max(0, p.margin + pnlOf(p, price) - exitFee(p, exitMul) - (p.buf ?? 0) - (p.free ?? 0)));
/** 닫을 때 명줄부 돈(p.free) 가운데 남아 돌아오는 몫(0 ~ p.free). 공짜 증거금까지 까먹은 판은 남은 만큼만 준다 */
export const freeBack = (p: Pick<Position, 'entry' | 'dir' | 'margin' | 'notional' | 'buf' | 'free' | 'feeRate'>, price: number, exitMul = 1): number =>
  floorS(Math.max(0, p.margin + pnlOf(p, price) - exitFee(p, exitMul) - (p.buf ?? 0))) - closeBack(p, price, exitMul);
/** 나올 때 수수료 */
export const exitFee = (p: Pick<Position, 'notional' | 'feeRate'>, exitMul = 1): number => entryFee(p.notional, (p.feeRate ?? T.feeRate) * exitMul);

/** 청산가까지 남은 거리(지금 값의 %). 청산가를 넘어갔으면 0 */
export const liqDistPct = (p: Pick<Position, 'entry' | 'dir' | 'margin' | 'notional'>, price: number): number =>
  (Math.max(0, p.dir * (price - liqPrice(p))) / price) * 100;
/** 들어갈 때의 청산 거리(배율로 셈한 %) 가운데 지금 얼마나 지나왔는가: 0 = 진입가, 1 = 청산가.
 *  화면의 붉은 가장자리, 청산 임박 게이트(ui tension.ts)와 기사회생 판정(futures.ts)이 같은 셈을 쓴다 */
export function dangerOf(distPct: number, lev: number, maintenanceRate: number = T.maintenanceRate): number {
  const init = (1 / Math.max(1, lev) - maintenanceRate) * 100;
  if (!(init > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - Math.max(0, distPct) / init));
}
