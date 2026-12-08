// 돌발 딜(재미 확장 6번, engine/inbox.ts)이 살림에 남긴 것을 읽는 자리. 셈만 한다(아무것도 바꾸지 않는다).
// selectors.ts(이자, 한도), skilltree.ts(수수료), futures.ts(배율 상한)가 여기서 읽는다. 다른 엔진 파일을 끌어오지 않는 잎이다.
// 어느 값도 시세와 청산 공식에는 닿지 않는다.
import type { DebtId, LenderId, RunState } from './types';

/** 번개 해피아워가 남은 초(없으면 0): 이 동안 여는 판은 거래소 수수료가 없다 */
export const happyHourLeft = (run: RunState): number => Math.max(0, (run.feeFreeUntilTick ?? 0) - run.tick);

/** 약속(얌전히 살기)으로 묶인 배율 상한. 묶이지 않았으면 null */
export function dealLevCap(run: RunState): number | null {
  const o = run.levCapOverride;
  return o && o.settlesLeft > 0 ? o.cap : null;
}

/** 딜이 그 돈줄의 이번 정산 이자에 곱하는 값(없으면 1). 면제는 0, 절반은 0.5, 벌은 1.5, 2 */
export function dealRateMul(run: RunState, id: DebtId): number {
  let m = 1;
  for (const e of run.inbox?.rates ?? []) if (e.left > 0 && (e.lender === 'all' || e.lender === id)) m *= e.mul;
  return m;
}

/** 그 돈줄에 영영 반납한 한도(목돈 정리) */
export const dealLimitCut = (run: RunState, id: LenderId): number => run.lenderLimitCut?.[id] ?? 0;
