// 파산 확정과 원인 판정. 엔딩 고르기는 endings.ts.
import { balance } from './data';
import { lenderLimit, totalDebt } from './selectors';
import { logEvent, notify } from './util';
import { finalizeEnding } from './endings';
import { openEstate } from './generation';
import type { GameState, PayId } from './types';

export interface BankruptCtx {
  lastLender: PayId | null;
  shortfall: number;
  immediate?: boolean;
}

/** 원인: 청산 직후 즉시 파산이거나 이번·직전 정산의 거래 실현 손실 >= 마지막 미납액이면 청산, 생활비, 캐피탈·조합이면 제도권, 그 밖은 사채 */
export function determineCause(g: GameState, ctx: BankruptCtx): string {
  const st = g.run.stats;
  const liqLoss = (st.liqLossCur ?? 0) + (st.liqLossPrev ?? 0);
  if (ctx.immediate || (liqLoss > 0 && liqLoss >= ctx.shortfall)) return 'LIQ';
  if (ctx.lastLender === 'upkeep') return 'UPKEEP';
  return ctx.lastLender === 'bank' || ctx.lastLender === 'capital' ? 'BANK' : 'SHARK';
}

export function declareBankruptcy(g: GameState, ctx: BankruptCtx): void {
  const run = g.run;
  if (run.over) return;
  const cause = determineCause(g, ctx);
  run.over = true;
  run.bankruptcy = { cause, lastLender: ctx.lastLender, shortfall: ctx.shortfall, tick: run.tick, settleNo: run.settleNo, immediate: !!ctx.immediate, offline: false };
  run.bankruptcy.offline = run.report !== null;
  finalizeEnding(g, { cause });
  g.estate = openEstate();
  logEvent(run, 'bankrupt', `파산(${cause})`);
  notify(run, '파산', 'warn', 'bankrupt');
}

/** 청산 직후 즉시 파산: 현금 + 다른 포지션 증거금 < 1,000 이고 총부채 > 0. 오소리가 더 빌려줄 수 있으면 다음 대출로 이어진다. 파산이면 true. */
export function checkLiquidationWipeout(g: GameState): boolean {
  const run = g.run;
  if (run.over) return false;
  const eq = run.cash + Object.values(run.positions).reduce((a, p) => a + p.margin, 0);
  if (lenderLimit(g, 'shark1') - run.debts.shark1.principal > 0) return false;
  if (eq < balance.trading.wipeoutBelow && totalDebt(run) > 0) {
    declareBankruptcy(g, { lastLender: null, shortfall: 0, immediate: true });
    return true;
  }
  return false;
}
