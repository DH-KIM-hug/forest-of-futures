// 정산 한 번: 배당 -> 청구(이자, 생활비) -> 주식 급매 -> 납부 -> 소개(U-65) -> 연체 -> 사건 -> 파산 검사. 파산하면 g.run.over 가 true.
import { balance, lenderById } from './data';
import { declareBankruptcy, type BankruptCtx } from './bankruptcy';
import { decayEffects, rollEvent } from './events';
import { closeBars } from './market';
import { interestDue, livingDue, netWorth } from './selectors';
import { bump } from './stats';
import { refreshShark2Open } from './loans';
import { liteRefer } from './liteRefer';
import { inboxSettle } from './inbox';
import { stockCushion, stockDividends } from './stockFx';
import { stockForcedSell, stocksPay, stocksRoll } from './stocks';
import { barnExtra } from './talisman';
import { comma, logEvent, notify } from './util';
import type { GameState, PayId, SettlementReport } from './types';

const PAY = balance.settlement.payOrder as PayId[];
const LENDERS = ['shark2', 'shark1', 'capital', 'bank'] as const;

/** 다음 정산 수지 예상(지금 시세 기준). 이자와 생활비. */
export function forecast(g: GameState) {
  let interest = 0;
  for (const id of LENDERS) interest += interestDue(g, id);
  const living = livingDue(g);
  return { interest, living, net: -interest - living };
}

export function settlementShort(g: GameState, { interest, living } = forecast(g)): boolean {
  // 주식(숲속 증권)이 있으면 들어올 배당과 급매로 쥘 돈까지 친다. 곳간부가 배당에 얹는 몫도 정산 때 들어온다(stocks.ts stocksPay)
  return g.run.cash + stockCushion(g.run) + barnExtra(g, stockDividends(g.run)) < Math.round(interest + living);
}

export function settle(g: GameState): void {
  const run = g.run;
  const st = run.stats;
  const rep: SettlementReport = { settleNo: run.settleNo + 1, interest: 0, living: 0, paid: 0, unpaid: 0, forcedSold: 0 };

  // 숲속 증권(stocks.ts): 배당과 수수료 환급이 먼저 손에 들어온다(배당으로 생활비를 낼 수 있다)
  stocksPay(g);

  // 청구액
  const due: Record<string, number> = {};
  for (const id of LENDERS) {
    const i = interestDue(g, id);
    due[id] = i;
    rep.interest += i;
  }
  rep.living = livingDue(g);
  // 오소리 대부가 낸 라면값(연속 청산 세 번째, futures.ts)은 이번 한 번뿐이다
  if (run.livingWaiveNext) { delete run.livingWaiveNext; rep.livingWaived = true; }
  // 오래 든 판의 생활비 곱(단타 중독, liteTraits.ts)도 이번 한 번뿐이다. 판을 계속 들고 있으면 다음 틱에 다시 붙는다
  delete run.livingMulNext;
  due.upkeep = rep.living;
  const claim = Object.values(due).reduce((a, b) => a + b, 0);
  st.lastClaim = claim;

  // 모자라면 주식을 급매한다(작전주, 배당주, 숲 기관의 차례)
  if (run.cash < claim) rep.forcedSold += stockForcedSell(g, claim - run.cash);

  // 납부: 까마귀 -> 오소리 -> 캐피탈 -> 조합 -> 생활비
  const unpaid: Record<string, number> = {};
  for (const id of PAY) {
    const d = due[id] ?? 0;
    const pay = Math.min(d, run.cash);
    run.cash -= pay;
    unpaid[id] = d - pay;
    rep.paid += pay;
  }
  rep.unpaid = Object.values(unpaid).reduce((a, b) => a + b, 0);
  // 소개(U-65): 못 낸 돈을 다음 돈줄이 대신 낸다(연체가 아니다). rep.unpaid 는 모자랐던 돈 그대로.
  // 소개로도 못 메우면(까마귀, 또는 다음 돈줄 한도가 모자람) 연체 없이 이 정산에 파산(아래 파산 검사)
  const referBust = liteRefer(g, unpaid, rep);

  // 연체 처리
  const trig: BankruptCtx[] = [];
  const note = (c: BankruptCtx) => void (trig.length || trig.push(c));
  if (referBust) note(referBust);
  for (const id of LENDERS) {
    const d = run.debts[id];
    if (due[id] > 0 && unpaid[id] > 0) {
      d.principal += unpaid[id];
      d.overdue += 1;
      logEvent(run, `overdue:${id}`, `${lenderById[id].name} 이자 연체 ${d.overdue}회`, unpaid[id]);
    } else if (due[id] > 0 || d.principal <= 0) {
      d.overdue = 0;
    }
  }
  if (unpaid.upkeep > 0) {
    // 못 낸 생활비는 빚으로 넘어간다(한도와 무관). 숲속 캐피탈과 거래한 적 없는 생이면 아는 곳은 오소리 사무소뿐이다: 오소리 장부에 얹는다(U-39 ③)
    const knowsCapital = ((st['borrow.capital'] as number | undefined) ?? 0) > 0 || run.debts.capital.principal > 0;
    const to: 'shark1' | 'capital' = !knowsCapital ? 'shark1' : 'capital';
    run.debts[to].principal += unpaid.upkeep;
    bump(run, `livingToDebt.${to}`, unpaid.upkeep);
    logEvent(run, 'overdue:upkeep', to === 'shark1' ? '생활비를 못 내 오소리 장부에 얹음' : `생활비를 못 내 ${lenderById.capital.name} 비상금 대출로 넘어감`, unpaid.upkeep);
  }
  // 연체가 한도에 닿으면 그날로 파산(가져갈 것이 없다. 걸어 둔 증거금은 압류되지 않는다, U-56)
  for (const id of LENDERS) {
    if (run.debts[id].overdue >= lenderById[id].maxOverdue) note({ lastLender: id, shortfall: unpaid[id] || unpaid.upkeep });
  }
  refreshShark2Open(g);

  // 게임 안 사건
  decayEffects(g);
  rollEvent(g);

  // 파산 검사
  if (trig.length) declareBankruptcy(g, trig[0]);

  // 정산 봉을 닫는다
  if (!run.over) closeBars(run);
  st.liqLossPrev = st.liqLossCur ?? 0;
  st.liqLossCur = 0;
  st.liqLossTop = 0;
  st.liqsThisCycle = 0;

  // 통계·최고 순자산·알림
  run.settleNo += 1;
  // 새 날 아침: 하루 손실 한도(완납 선물)의 셈을 비운다
  if (run.settleNo % balance.settlement.dayCycleSettlements === 0) st.dayLoss = 0;
  const nw = netWorth(run);
  if (nw > run.peakNetWorth) run.peakNetWorth = nw;
  run.lastSettlement = rep;
  if (!run.over)
    notify(run, `정산: 이자와 생활비 -${comma(rep.interest + rep.living)}`, 'settle');
  // 숲속 증권(stocks.ts): 방금 산 주식이 자리를 잡고 값이 한 번 바뀐다
  if (!run.over) stocksRoll(g);
  // 폰 문자함(inbox.ts): 딜이 건 이자 배수와 배율 약속의 남은 정산을 줄이고, 돌발 딜을 뽑는다
  if (!run.over) inboxSettle(g);
}
