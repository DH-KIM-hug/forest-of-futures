// 파산 -> 엔딩 확정. 엔딩 40개(engine/liteEndings.ts) 가운데 하나를 골라 도감(family.liteBook)에 적는다.
import { netWorth } from './selectors';
import { chooseLiteEnding, LITE_ENDING_TOTAL } from './liteEndings';
import { liteSeenCount, recordLiteReward } from './liteFruit';
import type { GameState, PendingEnding } from './types';

export function finalizeEnding(g: GameState, ctx: { cause: string }): PendingEnding {
  const run = g.run;
  const f = g.family;
  const { ending, tags } = chooseLiteEnding(g);
  const { isNew, reward } = recordLiteReward(g, ending.id); // 도감에 적고, 처음이면 열매와 공짜 가지와 도감 보상(U-62)
  const nw = Math.max(run.peakNetWorth, netWorth(run));
  const pending: PendingEnding = {
    id: ending.id, cause: ctx.cause, isNew, nth: f.liteBook![ending.id].count, title: ending.title,
    collected: liteSeenCount(f.liteBook), peakNetWorth: nw,
    lite: { lines: ending.lines, total: LITE_ENDING_TOTAL, tags, death: !!ending.death, reward },
  };
  g.pendingEnding = pending;
  return pending;
}
