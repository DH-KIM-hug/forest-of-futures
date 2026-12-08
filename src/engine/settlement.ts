// 정산 한 번(GDD_v2 3.1의 순서). 파산하면 g.run.over 가 true.
import { balance, lenderById, tierById, tierDefs } from './data';
import { ceilS, floorS } from './rng';
import { declareBankruptcy, type BankruptCtx } from './bankruptcy';
import { decayEffects, rollEvent } from './events';
import { settleFriends, brokenCount } from './friends';
import { removeEquip } from './equipment';
import { forcedSell } from './mining';
import { rollOffer } from './offers';
import { applyFunding } from './futures';
import { closeBars } from './market';
import { runTips } from './tips';
import { ensureTag, removeTags, seizeFor } from './seizure';
import { interestDue, livingDue, netWorth } from './selectors';
import { bump } from './stats';
import { lendersMeta } from './data';
import { onTaxPaid } from './generation';
import { refreshShark2Open } from './loans';
import { liteRefer } from './liteRefer';
import { inboxSettle } from './inbox';
import { stockCushion } from './stockFx';
import { stockForcedSell, stocksPay, stocksRoll } from './stocks';
import { comma, logEvent, notify } from './util';
import type { DebtId, GameState, PayId, SettlementReport } from './types';

const PAY = balance.settlement.payOrder as PayId[];
const LENDERS = ['shark2', 'shark1', 'capital', 'bank'] as const;

/** 다음 정산 수지 예상(지금 시세 기준). 이자와 생활비. */
export function forecast(g: GameState) {
  let interest = 0;
  for (const id of LENDERS) interest += interestDue(g, id);
  const living = livingDue(g);
  return { mined: 0, power: 0, wages: 0, interest, living, net: -interest - living };
}

export function settlementShort(g: GameState, { interest, living } = forecast(g)): boolean {
  // 주식(숲속 증권)이 있으면 들어올 배당과 급매로 쥘 돈까지 친다
  return g.run.cash + stockCushion(g.run) < Math.round(interest + living);
}

export function settle(g: GameState, opts: { skipFunding?: boolean } = {}): void {
  const run = g.run;
  const st = run.stats;
  const rep: SettlementReport = { settleNo: run.settleNo + 1, mined: 0, power: 0, interest: 0, living: 0, tax: 0, paid: 0, unpaid: 0, forcedSold: 0, wages: 0, quit: 0 };
  const garnishedBefore = (st.garnishedMark as number | undefined) ?? 0;

  // 3. 펀딩비(열린 포지션마다 명목의 0.001%, 뺀 뒤 청산 검사). 오프라인에서는 봉 처리가 따로 붙인다.
  if (!opts.skipFunding) applyFunding(g);
  if (run.over) return;
  // 숲속 증권(stocks.ts): 배당과 수수료 환급이 먼저 손에 들어온다(배당으로 생활비를 낼 수 있다)
  stocksPay(g);

  // 4. 청구액
  const due: Record<string, number> = {};
  const rollIds: LenderId2[] = [];
  for (const id of LENDERS) {
    let i = interestDue(g, id);
    if (run.rolloverPending[id] && run.debts[id].principal > 0) {
      const raw = i;
      i = 0;
      const add = ceilS(raw * (1 + lendersMeta.rollover.addPct));
      run.debts[id].principal += add;
      bump(run, `capInt.${id}`, add);
      rollIds.push(id);
    }
    due[id] = i;
    rep.interest += i;
  }
  let taxDue = 0;
  if (run.taxDueIn !== null && run.debts.tax.principal > 0) {
    run.taxDueIn -= 1;
    if (run.taxDueIn <= 0) taxDue = run.debts.tax.principal;
  }
  due.tax = taxDue;
  rep.tax = taxDue;
  rep.living = livingDue(g);
  // 오소리 대부가 낸 라면값(연속 청산 세 번째, futures.ts)은 이번 한 번뿐이다
  if (run.livingWaiveNext) { delete run.livingWaiveNext; rep.livingWaived = true; }
  // 오래 든 판의 생활비 곱(단타 중독, liteTraits.ts)도 이번 한 번뿐이다. 판을 계속 들고 있으면 다음 틱에 다시 붙는다
  delete run.livingMulNext;
  due.upkeep = rep.living + run.upkeepArrears;
  const claim = Object.values(due).reduce((a, b) => a + b, 0);
  st.lastClaim = claim;

  // 5. 급매
  if (run.cash < claim) rep.forcedSold = forcedSell(g, claim - run.cash);
  // 그래도 모자라면 주식을 급매한다(작전주, 배당주, 숲 기관의 차례)
  if (run.cash < claim) rep.forcedSold += stockForcedSell(g, claim - run.cash);

  // 6. 납부: 독사 -> 오소리 -> 캐피탈 -> 조합 -> 세무서 -> 생활비·전기세
  const unpaid: Record<string, number> = {};
  for (const id of PAY) {
    const d = due[id] ?? 0;
    const pay = Math.min(d, run.cash);
    run.cash -= pay;
    unpaid[id] = d - pay;
    rep.paid += pay;
    if (id === 'tax' && pay > 0) {
      run.debts.tax.principal -= pay;
    }
  }
  rep.unpaid = Object.values(unpaid).reduce((a, b) => a + b, 0);
  // 6-0. 라이트의 소개(U-65): 못 낸 돈을 다음 돈줄이 대신 낸다(연체가 아니다). rep.unpaid 는 모자랐던 돈 그대로.
  // 소개로도 못 메우면(까마귀, 또는 다음 돈줄 한도가 모자람) 연체 없이 이 정산에 파산(아래 파산 검사)
  const referBust = liteRefer(g, unpaid, rep);

  // 세금: 기한이 지났는데 남았으면 비싼 설비부터 공매(구매가의 50%), 그래도 남으면 캐피탈 빚으로
  if (taxDue > 0 && unpaid.tax > 0) {
    let left = unpaid.tax;
    const order = [...run.equipment].sort((a, b) => tierRank(b.tier) - tierRank(a.tier) || b.cost - a.cost);
    for (const u of order) {
      if (left <= 0) break;
      const got = floorS(u.cost * balance.assets.auctionRate);
      removeEquip(run, u.uid);
      bump(run, 'soldForTax', 1);
      logEvent(run, 'sell', `${tierById[u.tier].name} 세금 공매`, got);
      if (got >= left) {
        run.cash += got - left;
        left = 0;
      } else left -= got;
    }
    if (left > 0) run.debts.capital.principal += left;
    run.debts.tax.principal = 0;
    run.taxDueIn = null;
  } else if (taxDue > 0) {
    run.debts.tax.principal = 0;
    run.taxDueIn = null;
    onTaxPaid(g);
  }

  // 7. 연체 처리
  const trig: BankruptCtx[] = [];
  const note = (c: BankruptCtx) => void (trig.length || trig.push(c));
  if (referBust) note(referBust);
  for (const id of LENDERS) {
    const d = run.debts[id];
    if (rollIds.includes(id as LenderId2)) {
      logEvent(run, 'rollover', `${lenderById[id].name}: 이자 미룸`);
    } else if (due[id] > 0 && unpaid[id] > 0) {
      d.principal += unpaid[id];
      bump(run, 'capitalizedInterest', unpaid[id]);
      bump(run, `capInt.${id}`, unpaid[id]);
      d.overdue += 1;
      bump(run, 'odTotal', 1);
      if (id === 'bank' || id === 'capital') bump(run, 'odInstitution', 1);
      if (id === 'shark2') bump(run, 'od.shark2', 1);
      logEvent(run, `overdue:${id}`, `${lenderById[id].name} 이자 연체 ${d.overdue}회`, unpaid[id]);
      if (id === 'bank' && st['visitsSinceOverdue.bank'] == null) st['visitsSinceOverdue.bank'] = 0;
    } else if (due[id] > 0 || d.principal <= 0) {
      d.overdue = 0;
    }
    if (d.graceLeft > 0) d.graceLeft -= 1;
    run.waivePending[id] = false;
    run.rolloverPending[id] = false;
    for (const p of run.promos[id] ?? []) p.n += 1;
  }
  for (const p of Object.values(run.promos)) void p;
  if (unpaid.upkeep > 0) {
    if (run.house === 0) {
      // 빈 오두막(0단계): 못 낸 생활비는 빚으로 넘어간다(한도와 무관).
      // 1막 시제품(balance.act1): 숲속 캐피탈과 거래한 적 없는 생이면 아는 곳은 오소리 사무소뿐이다 — 오소리 장부에 얹는다(만난 적 없는 캐피탈이 장부에 생기지 않게, U-39 ③).
      const act1 = !!(balance as { act1?: unknown }).act1;
      const knowsCapital = ((st['borrow.capital'] as number | undefined) ?? 0) > 0 || run.debts.capital.principal > 0;
      const to: 'shark1' | 'capital' = act1 && !knowsCapital ? 'shark1' : 'capital';
      run.debts[to].principal += unpaid.upkeep;
      run.upkeepArrears = 0;
      run.upkeepOverdue = 0;
      bump(run, `livingToDebt.${to}`, unpaid.upkeep);
      logEvent(run, 'overdue:upkeep', to === 'shark1' ? '생활비를 못 내 오소리 장부에 얹음' : `생활비를 못 내 ${lenderById.capital.name} 비상금 대출로 넘어감`, unpaid.upkeep);
    } else {
      run.upkeepArrears = unpaid.upkeep;
      run.upkeepOverdue += 1;
      logEvent(run, 'overdue:upkeep', `생활비·유지비 미납 ${run.upkeepOverdue}회`, unpaid.upkeep);
      if (run.upkeepOverdue >= balance.living.upkeepMaxOverdue) note({ lastLender: 'upkeep', shortfall: unpaid.upkeep });
    }
  } else {
    run.upkeepArrears = 0;
    run.upkeepOverdue = 0;
  }

  // 딱지와 압류
  for (const id of LENDERS) {
    const d = run.debts[id];
    const limit = lenderById[id].maxOverdue;
    if (d.overdue >= limit) {
      const r = seizeFor(g, id);
      if (r) {
        d.overdue = Math.max(0, limit - 1);
        ensureTag(g, id);
      } else note({ lastLender: id, shortfall: unpaid[id] || unpaid.upkeep });
    } else if (d.overdue >= 1) ensureTag(g, id);
    else removeTags(run, id);
  }
  if (run.debts.tax.principal <= 0) removeTags(run, 'tax');
  refreshShark2Open(g);

  // 8. 친구
  settleFriends(g);

  // 9. 게임 안 사건 · 채권처의 제안
  decayEffects(g);
  rollEvent(g);
  rollOffer(g);

  // 10. 파산 검사
  const sh = Math.max(unpaid.shark2, unpaid.shark1, unpaid.capital, unpaid.bank, unpaid.upkeep);
  if (!trig.length && brokenCount(run) >= balance.bankruptcy.friendsBrokenLimit) trig.push({ lastLender: null, shortfall: sh });
  const gAdd = ((st.garnished as number) ?? 0) - garnishedBefore;
  (st.garnishBySettle as number[]).push(gAdd);
  st.garnishedMark = (st.garnished as number) ?? 0;
  if ((st.garnishBySettle as number[]).length > 3) (st.garnishBySettle as number[]).shift();
  if (trig.length) declareBankruptcy(g, trig[0]);

  // 정산 봉을 닫고 정보 규칙을 돌린다
  if (!run.over) {
    closeBars(run);
    runTips(g);
  }
  st.liqLossPrev = st.liqLossCur ?? 0;
  st.liqLossCur = 0;
  st.liqTipPrev = st.liqTipCur ?? null;
  st.liqTipCur = null;
  st.liqLossTop = 0;
  st.liqsThisCycle = 0;

  // 11. 통계·최고 순자산·알림
  run.settleNo += 1;
  // 새 날 아침: 하루 손실 한도(C3b)의 셈을 비운다
  if (run.settleNo % balance.settlement.dayCycleSettlements === 0) st.dayLoss = 0;
  const nw = netWorth(run);
  if (nw > run.peakNetWorth) run.peakNetWorth = nw;
  if (run.peakNetWorth > g.family.peakNetWorth && nw >= run.peakNetWorth) st.familyRecordTick = run.tick;
  st.interestOnlyStreak = rep.interest > 0 && !st.stampedCycle ? (st.interestOnlyStreak ?? 0) + 1 : 0;
  st.stampedCycle = 0;
  run.lastSettlement = rep;
  if (!run.over)
    notify(run, `정산: 이자와 생활비 -${comma(rep.interest + rep.living)}`, 'settle');
  // 숲속 증권(stocks.ts): 방금 산 주식이 자리를 잡고 값이 한 번 바뀐다
  if (!run.over) stocksRoll(g);
  // 폰 문자함(inbox.ts): 딜이 건 이자 배수와 배율 약속의 남은 정산을 줄이고, 돌발 딜을 뽑는다
  if (!run.over) inboxSettle(g);
}

const tierRank = (tier: string): number => tierDefs.findIndex((x) => x.id === tier);
type LenderId2 = 'bank' | 'capital' | 'shark1' | 'shark2';
export type { DebtId };
