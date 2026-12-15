// 2막(U-89, 사용자 2026-12-14): 가문이 처음 빚을 다 갚은 뒤로 계속. 판정은 가문의 도감 하나(완납 영수증 LX01)로만 한다.
// 낮은 자리의 모듈(loans.ts, liteFruit.ts)이 부르므로 엔진 모듈은 타입만 가져온다(돌고 도는 import 를 막는다).
import type { GameState } from './types';

/** 완납 영수증: 가문에서 처음 빚을 다 갚은 날 도감에 적힌다 */
export const CLEAR_ID = 'LX01';

/** 가문이 2막에 있는가: 완납 영수증이 도감에 있다 */
export function inAct2(g: Pick<GameState, 'family'>): boolean {
  return !!g.family.liteBook?.[CLEAR_ID];
}
