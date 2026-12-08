// 게임 안 사건(GDD_v2 3.12). 시세를 움직이는 사건은 없다.
import { eventDefs, eventsMeta, eventById, type EventDef } from './data';
import { nextRandom } from './rng';
import { netWorth, totalDebt } from './selectors';
import { feeEventLeft } from './skilltree';
import { notify } from './util';
import type { GameState, RunState } from './types';

export const isRateHike = (event: EventDef | undefined): boolean =>
  event?.effect.type === 'rateMultiplier' && event.effect.value > 1;

/** 예고 뒤 완납하면 다시 빌리더라도 지난 인상은 시작되지 않는다. */
export function discardPaidOffHikes(run: RunState): void {
  if (run.pendingEvents.length && totalDebt(run) === 0) {
    run.pendingEvents = run.pendingEvents.filter(p => !isRateHike(eventById[p.id]));
  }
}

/** 정산 9단계의 앞부분: 남은 회차 -1, 예고된 사건 시작. */
export function decayEffects(g: GameState): void {
  const run = g.run;
  for (const e of run.effects) e.remaining -= 1;
  run.effects = run.effects.filter((e) => e.remaining > 0);
  discardPaidOffHikes(run);
  for (const p of run.pendingEvents) p.startsIn -= 1;
  const due = run.pendingEvents.filter((p) => p.startsIn <= 0);
  run.pendingEvents = run.pendingEvents.filter((p) => p.startsIn > 0);
  for (const p of due) startEffect(g, p.id);
  const cur = run.effects[run.effects.length - 1];
  run.stats.event = cur ? cur.id : null;
}

function startEffect(g: GameState, id: string): void {
  const def = eventById[id];
  const eff = def.effect;
  if (eff.type === 'cash') return;
  g.run.effects.push({ id, type: eff.type, multiplier: eff.value, remaining: (g.run.lite ? eff.liteSettlements : undefined) ?? eff.settlements });
  g.run.stats.event = id;
}

/** 생의 첫 몇 번 정산은 사건을 굴리지 않는다. 라이트는 따로 짧다(liteQuietSettlements, 없으면 본편 값) */
export function quietSettlements(run: RunState): number {
  const m = eventsMeta as unknown as { quietSettlements?: number; liteQuietSettlements?: number };
  return (run.lite ? m.liteQuietSettlements : undefined) ?? m.quietSettlements ?? 0;
}

/** 새 사건 추첨. 35% 로 하나. */
export function rollEvent(g: GameState): void {
  const run = g.run;
  // 세대의 첫 몇 번 정산은 조용하다(첫 이자·첫 대출의 숫자가 지원금·금리 인상에 흔들리지 않게)
  if (run.settleNo < quietSettlements(run)) return;
  if (nextRandom(run) >= eventsMeta.rollProbPerSettlement) return;
  const pool = eventDefs.filter((e) => {
    if (isRateHike(e) && totalDebt(run) === 0) return false;
    if (e.oncePerRun && run.subsidyUsed) return false;
    if (e.cond && e.cond.stat === 'netWorth' && !(netWorth(run) < e.cond.value)) return false;
    // 라이트에는 집과 물려받은 돈이 없다(집 시세, 지원금은 뽑지 않는다). 라이트 전용 사건은 라이트에서만
    if (run.lite && e.notInLite) return false;
    if (!run.lite && e.liteOnly) return false;
    // 같은 종류가 진행 중이거나 예고 중이면 겹치지 않는다
    if (run.effects.some((x) => x.id === e.id) || run.pendingEvents.some((x) => x.id === e.id)) return false;
    // 쉬는 기간(U-41): 금리 인상은 지난번에 뽑힌 뒤 cooldownSettlements 번의 정산이 지나기 전에는 다시 뽑히지 않는다
    const cd = (e as { cooldownSettlements?: number }).cooldownSettlements ?? 0;
    const lastAt = run.stats[`eventAt.${e.id}`] as number | undefined;
    if (cd > 0 && lastAt !== undefined && run.settleNo - lastAt < cd) return false;
    // 오픈 기념 무료 거래가 남아 있는 동안에는 금리 인상이 오지 않는다(U-42: 걸어 둔 「이자 한 번」이 한 번에 멀어지지 않게). 2026-12-08: 정산 수가 아니라 남은 무료 거래 수로 본다(첫 10거래를 다 쓴 뒤의 정산부터 뽑힌다)
    if ((e as { notDuringFeeEvent?: boolean }).notDuringFeeEvent && feeEventLeft(run) > 0) return false;
    return true;
  });
  if (!pool.length) return;
  const total = pool.reduce((a, e) => a + e.weight, 0);
  let r = nextRandom(run) * total;
  let pick = pool[pool.length - 1];
  for (const e of pool) {
    r -= e.weight;
    if (r < 0) {
      pick = e;
      break;
    }
  }
  notify(run, run.lite && pick.liteText ? pick.liteText : pick.text, 'wire', `event:${pick.id}`);
  run.stats[`eventAt.${pick.id}`] = run.settleNo;
  if (pick.effect.type === 'cash') {
    run.cash += pick.effect.value;
    run.subsidyUsed = true;
    run.stats.subsidyTaken = true;
    return;
  }
  if (pick.announceBefore) run.pendingEvents.push({ id: pick.id, startsIn: pick.announceBefore });
  else startEffect(g, pick.id);
}
