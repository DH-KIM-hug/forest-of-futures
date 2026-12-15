// 돈줄 대출과 갚기 도장(GDD_v2 3.5). 라이트의 돈줄은 금리가 하나다(U-65): 같은 돈줄에서 다시 빌려도 금리가 같다.
import { inAct2 } from './act2';
import { balance, lenderById, lendersMeta } from './data';
import { ceilS, floorS } from './rng';
import { lenderLimit, sharkDebt, totalDebt, interestDue, upfrontBase } from './selectors';
import { addToSet, bump } from './stats';
import { isNight, logEvent, notify } from './util';
import { clearCostFor, writeOffFor, writeOffRate } from './skilltree';
import type { DebtId, GameState, LenderId, Res } from './types';

export const refuse = (code: string, msg: string): Res => ({ ok: false, code, msg });

/** 반짝 전당포(엔진 자리 shark2)가 열려 있는가: 연체, 총부채 50만. 소개(liteRefer.ts)로도 열린다. 2막이면 조건 없이 열린다(U-89) */
export function refreshShark2Open(g: GameState): void {
  if (inAct2(g)) { g.run.shark2Open = true; return; }
  const run = g.run;
  if (run.shark2Open) return;
  const c = lendersMeta.shark2Open;
  const anyOd = Object.values(run.debts).some((d) => d.overdue >= 1);
  if ((c.anyOverdue && anyOd) || totalDebt(run) >= c.totalDebtAtLeast) run.shark2Open = true;
}

export function closedNow(g: GameState, id: DebtId): boolean {
  return id === 'bank' && isNight(g.run);
}

function closedRes(g: GameState, id: DebtId): Res {
  logEvent(g.run, 'closed:bank', `${lenderById[id].name}: 영업시간이 끝났다`);
  return refuse('closed', lenderById.bank.lines.closed);
}

export function borrow(g: GameState, id: LenderId): Res {
  const run = g.run;
  const l = lenderById[id];
  if (run.over) return { ok: false };
  if (id === 'shark2' && !run.shark2Open) return refuse('locked', '아직 갈 일이 없는 골목입니다.');
  if (closedNow(g, id)) return closedRes(g, id);
  // 한 번에 빌리는 단위보다 남은 한도가 적으면 남은 만큼만 빌린다(DECISIONS_LOG U-20). 남은 한도가 0 이면 거절.
  const room = Math.max(0, lenderLimit(g, id) - run.debts[id].principal);
  const unit = room > 0 ? Math.min(l.borrowUnit!, room) : l.borrowUnit!;
  // 조합은 집 담보로만 빌려준다. 집이 없다
  if (id === 'bank') {
    logEvent(run, 'refused:bank', `${l.name}: 담보가 확인되지 않음`);
    return refuse('collateral', l.lines.refuseCollateral);
  }
  if (run.debts[id].principal + unit > lenderLimit(g, id)) {
    logEvent(run, `refused:${id}`, `${l.name}: 한도 초과`);
    return refuse('limit', l.lines.refuseLimit ?? l.lines.refuseCollateral);
  }
  const upfront = upfrontBase(g, id);
  const received = floorS(unit * (1 - upfront));
  run.cash += received;
  run.debts[id].principal += unit;
  // 갚은 원금은 "갚고 다시 빌린 만큼"을 뺀 순 갚음이다(회차 15: 빌리기 · 전부 갚기를 되풀이해 금박 도장과 황금 도토코인을 찍어 냈다)
  const rk = `repaid.${id}`;
  if (((run.stats[rk] as number | undefined) ?? 0) > 0) run.stats[rk] = Math.max(0, (run.stats[rk] as number) - unit);
  if (id === 'shark1' || id === 'shark2') bump(run, 'sharkBorrowed', unit);
  if (id === 'shark2') bump(run, 'borrow.shark2', 1);
  else bump(run, `borrow.${id}`, 1);
  run.recentBorrows = run.recentBorrows.filter((b) => run.tick - b.tick <= balance.trading.fundedByWindowSec * 2);
  run.recentBorrows.push({ src: id, tick: run.tick, counted: false });
  logEvent(run, `borrow:${id}`, `${l.name}에서 빌림`, received);
  refreshShark2Open(g);
  return { ok: true, amount: received };
}

/** 빌리고 60초 안에 선물에 들어가면 포지션에 붙는 꼬리표(M2 가 읽는다). */
export function fundedByAt(g: GameState, tick = g.run.tick): string | null {
  const w = balance.trading.fundedByWindowSec;
  for (let i = g.run.recentBorrows.length - 1; i >= 0; i--) {
    const b = g.run.recentBorrows[i];
    if (tick - b.tick <= w) return b.src;
  }
  return null;
}

/** 60초 안에 빌린 곳이 있고 다른 곳에 도장을 찍으면 돌려막기. */
export function noteRepay(g: GameState, targetId: string): void {
  const run = g.run;
  const b = run.recentBorrows.find((x) => !x.counted && x.src !== targetId && run.tick - x.tick <= balance.trading.fundedByWindowSec);
  if (!b) return;
  b.counted = true;
  bump(run, 'refi', 1);
  if (b.src === 'shark2' && targetId === 'shark1') bump(run, 'refi.shark2_to_shark1', 1);
}

/** 갚는 크기: 도장 단위의 몇 배(1 이상의 정수) 또는 전부. 시제품의 「정산 빼고 갚기」(U-42)가 단위의 n 배를 넘긴다 */
export type Mult = number | 'all';
export function stampAmount(cash: number, principal: number, unit: number, mult: Mult): number {
  if (principal <= 0) return 0;
  if (mult === 'all') return Math.min(cash, principal);
  if (cash < Math.min(unit, principal)) return 0;
  if (!(mult >= 1)) return 0;
  return Math.min(unit * Math.floor(mult), principal, cash);
}

export function stamp(g: GameState, id: DebtId, mult: Mult = 1): Res {
  const run = g.run;
  const l = lenderById[id];
  if (run.over) return { ok: false };
  if (closedNow(g, id)) return closedRes(g, id);
  const d = run.debts[id];
  if (d.principal <= 0) return refuse('none', '빚 없음');
  // C4 장부 정리: 코인 빚 줄을 갚은 몫에 오소리가 더 지워 준다. 다 갚게 되는 도장은 지워 줄 몫만큼 덜 낸다(전부 갚기로 내도 손해가 없다)
  const r = writeOffRate(run);
  const amt = stampAmount(run.cash, clearCostFor(d.principal, d.inherited, r), l.stampUnit, mult);
  if (amt <= 0) return refuse('cash', '현금 부족');
  const off = writeOffFor(d.principal, d.inherited, amt, r);
  run.cash -= amt;
  d.principal -= amt + off;
  // 지워 준 몫(off)은 갚은 돈이 아니다: 아래 두 합에 넣지 않는다
  bump(run, `repaid.${id}`, amt); // 이번 생에 갚은 원금(장부의 금박 도장 · 환생 때 황금 도토코인의 기준). 다시 빌리면 그만큼 준다(U-56)
  bump(run, `repaidGross.${id}`, amt); // 다시 빌려도 줄지 않는 갚은 합(liteFruit.ts 가 「갚은 적이 있다」를 볼 때 쓴다)
  // 갚은 돈은 새로 빌린 몫부터 줄인다: 처음 코인 빚(고정금리 몫)은 원금이 그보다 작아질 때 함께 준다
  if (d.inherited > 0) d.inherited = Math.min(d.inherited, d.principal);
  bump(run, 'stamps', Math.max(1, ceilS(amt / l.stampUnit)));
  if (id === 'shark2') bump(run, 'stamps.shark2', 1);
  run.stats.lastStampAmount = amt;
  noteRepay(g, id);
  logEvent(run, `stamp:${id}`, `${l.name}에 도장`, amt);
  if (off > 0) {
    bump(run, 'writeOff', off);
    logEvent(run, `writeOff:${id}`, `${l.name} 장부에서 더 지움`, off);
  }
  const cleared = d.principal === 0;
  if (cleared) notify(run, `${l.name} 완납`, 'info');
  return off > 0 ? { ok: true, paid: amt, cleared, writeOff: off } : { ok: true, paid: amt, cleared };
}

/** 이 돈줄을 다 갚는 데 드는 현금(C4 장부 정리가 지워 줄 몫을 뺀 값). 갚기 칸이 읽는다 */
export const clearCost = (g: GameState, id: DebtId): number => clearCostFor(g.run.debts[id].principal, g.run.debts[id].inherited, writeOffRate(g.run));


export { addToSet, interestDue, sharkDebt };
