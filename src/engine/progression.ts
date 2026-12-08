// 선물 계좌 개설과 고위험 확인서. 배율 상한은 futures.ts.
import { balance } from './data';
import { levCapNow } from './futures';
import { logEvent, notify } from './util';
import { refuse } from './loans';
import type { GameState, Res } from './types';

/** 선물 계좌 개설: 오소리 대부가 돈을 빌려주며 쥐여 준 중고폰으로 연다(U-29). 오소리 대부에 빚이 있어야 한다. 첫 대출을 받은 자리(lite.ts liteAfterLoan)가 연다 */
export function openAccount(g: GameState): Res {
  const run = g.run;
  const f = run.futures;
  if (f.open) return refuse('open', '이미 개설되었습니다.');
  if (run.debts.shark1.principal <= 0 || !((run.stats.sharkBorrowed ?? 0) > 0)) return refuse('sponsor', '오소리 대부에서 빌린 적이 없습니다.');
  f.open = true;
  f.levCap = balance.progression.futures.levCaps[0].cap as number;
  logEvent(run, 'open_account', '오소리 대부가 준 중고폰으로 선물 계좌 개설');
  notify(run, '축하드립니다, 고객님. 이제 내려도 벌 수 있습니다.', 'bubble', 'bubble:open_account');
  return { ok: true };
}

export function signWaiver(g: GameState): Res {
  const run = g.run;
  const f = run.futures;
  if (!f.open || f.waiver) return refuse('none', '받을 확인서가 없습니다.');
  f.waiver = true;
  logEvent(run, 'waiver', '고위험 거래 확인서에 도장');
  notify(run, '확인서가 접수되었습니다.', 'info', 'wire:waiver');
  return { ok: true };
}
export { levCapNow };
