// 폰 문자함의 돌발 딜 6종(재미 확장 6번, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md). 숫자와 글은 data/deals_lite.json.
// 라이트 생에만 온다. 한 번에 한 통, expireSec 초 뒤 조용히 사라진다. 받아도 거절해도 놓쳐도 벌은 없다.
// 시세와 청산 공식은 건드리지 않는다: 딜이 바꾸는 것은 이자, 한도, 배율 상한, 수수료, 정산까지 남은 시간, 작은 빚 탕감뿐이다.
// 딜을 뽑는 난수는 문자함이 따로 들고 있다(run.inbox.rng): 판의 난수(run.rng)는 한 번도 돌리지 않는다.
// 딜이 남긴 것을 읽는 셈은 dealFx.ts(selectors, skilltree, futures 가 거기서 읽는다).
import dealsJson from '../../data/deals_lite.json';
import { dealLevCap, happyHourLeft } from './dealFx';
import { traitAllFree, traitFx } from './liteTraits';
import { settleSec } from './pace';
import { nextRandom } from './rng';
import { lenderLimit, lenderDebtTotal } from './selectors';
import { settlementShort } from './settlement';
import { feeEventLeft } from './skilltree';
import { bump, stat } from './stats';
import { comma, logEvent } from './util';
import type { DebtId, GameState, InboxDeal, InboxState, Position, Res, RunState } from './types';

export interface DealDef {
  id: string;
  /** 보낸 이(senders 의 열쇠) */
  from: string;
  title: string;
  lines: string[];
  yes: string;
  no: string;
  /** 받은 자리에서 한 줄 */
  done: string;
  /** 내기가 끝났을 때 한 줄 */
  win?: string;
  lose?: string;
  /** 같은 딜이 다시 오기까지의 정산 수 */
  cooldown: number;
  /** 조건이 맞는 순간 바로 온다 */
  situational?: boolean;
  /** 생에 한 번 */
  once?: boolean;
  p: Record<string, number>;
}
interface DealsData { quietSettlements: number; rollProb: number; gapSettlements: number; expireSec: number; senders: Record<string, string>; deals: DealDef[] }
const DATA = dealsJson as unknown as DealsData;

export const DEALS: DealDef[] = DATA.deals;
export const dealById: Record<string, DealDef> = Object.fromEntries(DEALS.map((d) => [d.id, d]));
export const DEAL_SENDERS: Record<string, string> = DATA.senders;
/** 언제 오는가의 숫자(시험이 확률을 바꿔 가며 본다) */
export const DEAL_META = { quietSettlements: DATA.quietSettlements, rollProb: DATA.rollProb, gapSettlements: DATA.gapSettlements, expireSec: DATA.expireSec };

const refuse = (code: string, msg: string): Res => ({ ok: false, code, msg });
const LOG_MAX = 12;
/** 탕감이 지워 가는 순서 */
const FORGIVE_ORDER: DebtId[] = ['shark1', 'capital', 'shark2'];

/** 이 생의 문자함. 없던 저장(옛 저장)은 여기서 만든다. 난수는 판의 씨앗과 세대에서 따로 낸다 */
function box(g: GameState): InboxState {
  return (g.run.inbox ??= { rng: ((g.run.seed ^ Math.imul(g.family.generation, 0x85ebca6b) ^ 0x51ed270b) >>> 0) || 1 });
}
const metCapital = (run: RunState): boolean => stat(run, 'borrow.capital') > 0 || run.debts.capital.principal > 0;
const metCrow = (run: RunState): boolean => stat(run, 'borrow.shark2') > 0 || run.debts.shark2.principal > 0;
/** 손에 쥔 돈과 판에 건 돈 */
const seed = (run: RunState): number => run.cash + Object.values(run.positions).reduce((a, p) => a + p.margin, 0);

/** 그 딜을 지금 내밀 수 있는가: 조건이 맞으면 그 문자의 돈(돈이 없는 딜은 0), 아니면 null */
function terms(g: GameState, d: DealDef): number | null {
  const run = g.run, p = d.p;
  switch (d.id) {
    case 'credit_trim': {
      // 지금 갚고 한도도 반납: 오소리 빚이 있고, 목돈이 있고, 반납하고도 한도가 keepLimit 은 남는다
      const debt = run.debts.shark1.principal, limit = lenderLimit(g, 'shark1');
      if (debt < p.minDebt || run.cash < Math.max(p.minCash, debt * p.cashPerDebt) || limit <= p.keepLimit) return null;
      const hi = Math.floor(Math.min(debt, limit - p.keepLimit, run.cash) / 10_000) * 10_000;
      const x = Math.min(Math.round(Math.max(run.cash * p.cashShare, p.minX) / 10_000) * 10_000, hi);
      return x > 0 ? x : null;
    }
    case 'calm_oath': {
      // 오소리 빚이 있고, 지난 lookback 판 안에 lev 배 이상이 있었다. 이미 묶여 있거나 cap 아래를 못 누르는 생(고장 난 폰)에는 오지 않는다.
      // 한 판 내기가 걸린 동안에도 오지 않는다(받으면 내기 판을 100배로 열 수 없다)
      if (run.debts.shark1.principal <= 0 || dealLevCap(run) !== null || run.inbox?.bet) return null;
      const min = traitFx(run).levMin;
      if (min !== undefined && min > p.cap) return null;
      const ended = (run.tradeLog as { kind?: string; lev?: number; tut?: boolean }[]).filter((t) => !t.tut && (t.kind === 'close' || t.kind === 'tp' || t.kind === 'sl' || t.kind === 'liq'));
      return ended.slice(-p.lookback).some((t) => (t.lev ?? 0) >= p.lev) ? 0 : null;
    }
    case 'happy_hour':
      // 무료 거래를 다 쓴 뒤. 어차피 다 무료인 생, 이미 해피아워인 동안에는 오지 않는다
      return feeEventLeft(run) > 0 || traitAllFree(run) || happyHourLeft(run) > 0 ? null : 0;
    case 'raccoon_secret':
      // 시드가 말랐다(손과 판을 더해 cashBelow 아래). 캐피탈을 만난 뒤에만
      return metCapital(run) && seed(run) < p.cashBelow ? p.amount : null;
    case 'crow_delay':
      // 다음 정산을 못 낸다. 수고비는 있다
      return run.cash >= p.fee && settlementShort(g) ? p.fee : null;
    case 'high_lev_bet':
      // 빚이 있고 걸 돈이 있다. 내기 중이거나 약속으로 배율이 묶인 동안에는 오지 않는다
      return lenderDebtTotal(run) >= p.minDebt && run.cash >= p.minCash && !run.inbox?.bet && dealLevCap(run) === null ? p.forgive : null;
    default:
      return null;
  }
}

/** 새 문자가 올 수 있는 때인가: 라이트 생, 와 있는 문자가 없다, 첫 조용한 정산이 지났다, 지난 문자가 끝난 뒤의 빈 정산이 지났다 */
function quietNow(g: GameState): boolean {
  const run = g.run;
  if (run.over) return true;
  const b = run.inbox;
  if (b?.deal) return true;
  if (run.settleNo < DEAL_META.quietSettlements) return true;
  return b?.lastEnd !== undefined && run.settleNo - b.lastEnd < DEAL_META.gapSettlements;
}
/** 그 딜의 쉬는 정산이 지났는가(생에 한 번인 딜은 한 번 끝났으면 다시 없다) */
function rested(g: GameState, d: DealDef): boolean {
  const last = g.run.inbox?.seen?.[d.id];
  if (last === undefined) return true;
  return !d.once && g.run.settleNo - last >= d.cooldown;
}

/** 그 딜을 지금 내민다. 때가 아니거나 조건이 안 맞으면 false(아무것도 바뀌지 않는다) */
export function offerDeal(g: GameState, id: string): boolean {
  const d = dealById[id];
  if (!d || quietNow(g) || !rested(g, d)) return false;
  const x = terms(g, d);
  if (x === null) return false;
  const run = g.run;
  const deal: InboxDeal = { id, at: run.tick, until: run.tick + DEAL_META.expireSec, x };
  // 까마귀를 만나기 전의 시간 장사는 모르는 번호에서 온다
  if (id === 'crow_delay' && !metCrow(run)) deal.from = 'unknown';
  box(g).deal = deal;
  logEvent(run, `deal:${id}`, `${DEAL_SENDERS[deal.from ?? d.from]}: ${d.title}`);
  return true;
}

/** 와 있는 문자를 끝낸다: 같은 딜의 쉬는 정산과 다음 문자까지의 빈 정산이 여기서부터 센다 */
function endDeal(g: GameState, result: 'yes' | 'no' | 'expired'): void {
  const run = g.run, b = box(g), cur = b.deal;
  if (!cur) return;
  (b.seen ??= {})[cur.id] = run.settleNo;
  b.lastEnd = run.settleNo;
  b.deal = null;
  note(g, cur.id, result, cur.x);
}
function note(g: GameState, id: string, result: 'yes' | 'no' | 'expired' | 'win' | 'lose', x: number): void {
  const run = g.run, log = (box(g).log ??= []);
  log.push({ id, result, x, tick: run.tick, settleNo: run.settleNo });
  if (log.length > LOG_MAX) log.shift();
}
function addRate(g: GameState, lender: DebtId | 'all', mul: number, left: number, by: string): void {
  (box(g).rates ??= []).push({ lender, mul, left, by });
}

/** 와 있는 딜을 지금 받을 수 없는 까닭(받을 수 있으면 null): 온 뒤에 돈을 써 버렸다 */
function blocked(g: GameState, cur: InboxDeal): Res | null {
  const run = g.run;
  if ((cur.id === 'credit_trim' || cur.id === 'crow_delay') && run.cash < cur.x) return refuse('cash', '현금 부족');
  if (cur.id === 'credit_trim' && run.debts.shark1.principal < cur.x) return refuse('gone', '이미 갚은 빚입니다.');
  return null;
}

/** 받은 딜을 살림에 적는다(검사는 blocked 가 끝냈다) */
function apply(g: GameState, cur: InboxDeal): void {
  const run = g.run, d = dealById[cur.id], p = d.p, x = cur.x;
  switch (cur.id) {
    case 'credit_trim': {
      // 그 돈을 갚고, 그만큼 한도를 영영 반납한다(반납한 만큼은 다시 빌릴 수 없다). freeSettles 번의 정산 동안 오소리 이자가 없다
      const debt = run.debts.shark1;
      run.cash -= x;
      debt.principal -= x;
      if (debt.inherited > 0) debt.inherited = Math.min(debt.inherited, debt.principal);
      bump(run, 'repaid.shark1', x);
      bump(run, 'repaidGross.shark1', x);
      (run.lenderLimitCut ??= {}).shark1 = (run.lenderLimitCut.shark1 ?? 0) + x;
      addRate(g, 'shark1', 0, p.freeSettles, cur.id);
      break;
    }
    case 'calm_oath':
      run.levCapOverride = { cap: p.cap, settlesLeft: p.settles };
      addRate(g, 'shark1', p.rateMul, p.settles, cur.id);
      break;
    case 'happy_hour':
      run.feeFreeUntilTick = run.tick + p.sec;
      break;
    case 'raccoon_secret':
      // 한도를 넘겨서 내준다: 장부의 빚도 그만큼 는다(재산은 그대로). 캐피탈 이자가 settles 번 동안 rateMul 배
      run.cash += x;
      run.debts.capital.principal += x;
      bump(run, 'borrow.capital', 1);
      addRate(g, 'capital', p.rateMul, p.settles, cur.id);
      break;
    case 'crow_delay':
      run.cash -= x;
      run.settleIn += settleSec(run);
      break;
    case 'high_lev_bet':
      box(g).bet = { x };
      break;
  }
  logEvent(run, `deal:${cur.id}:yes`, `${d.title}: ${d.done}`, x || undefined);
}

/** 와 있는 딜에 답한다(action deal). 받을 수 없으면 문자는 그대로 남는다 */
export function answerDeal(g: GameState, id: string, accept: boolean): Res {
  const run = g.run, cur = run.inbox?.deal;
  if (run.over || !cur || cur.id !== id || !dealById[id]) return refuse('none', '그런 문자가 없습니다.');
  if (!accept) { endDeal(g, 'no'); return { ok: true }; }
  const why = blocked(g, cur);
  if (why) return why;
  apply(g, cur);
  endDeal(g, 'yes');
  return { ok: true, amount: cur.x };
}

/** 틱마다(game.ts): 시간이 다 된 문자를 지우고, 조건이 맞는 순간 오는 딜을 본다. 정산 시계가 멈춘 틱(frozen)에는 문자의 시간도 멈춘다 */
export function inboxTick(g: GameState, frozen = false): void {
  const run = g.run;
  if (run.over) return;
  const cur = run.inbox?.deal;
  if (frozen) { inboxShift(run, 1, run.tick - 1); return; }
  if (cur && run.tick >= cur.until) endDeal(g, 'expired');
  if (quietNow(g)) return;
  for (const d of DEALS) if (d.situational && offerDeal(g, d.id)) return;
}

/** 정산 시계가 멈춘 채 틱이 d 만큼 지났다(가려진 동안의 틱, 자리를 비운 사이의 따라잡기 offline.ts): 와 있는 문자와 해피아워의 남은 시간은 그대로다. from = 지나기 전의 틱 */
export function inboxShift(run: RunState, d: number, from: number): void {
  const cur = run.inbox?.deal;
  if (cur) { cur.at += d; cur.until += d; }
  if (run.feeFreeUntilTick !== undefined && run.feeFreeUntilTick > from) run.feeFreeUntilTick += d;
}

/** 정산이 끝난 자리(settlement.ts): 딜이 건 것들의 남은 정산을 하나 줄이고, rollProb 로 무작위 딜을 뽑는다 */
export function inboxSettle(g: GameState): void {
  const run = g.run;
  const b = run.inbox;
  if (b?.rates) {
    for (const e of b.rates) e.left -= 1;
    b.rates = b.rates.filter((e) => e.left > 0);
    if (!b.rates.length) delete b.rates;
  }
  if (run.levCapOverride && (run.levCapOverride.settlesLeft -= 1) <= 0) delete run.levCapOverride;
  if (quietNow(g)) return;
  const bx = box(g);
  if (!(nextRandom(bx) < DEAL_META.rollProb)) return;
  const pool = DEALS.filter((d) => rested(g, d) && terms(g, d) !== null);
  if (!pool.length) return;
  // 조건이 맞는 순간 오는 딜이 먼저다
  const pick = pool.find((d) => d.situational) ?? pool[Math.floor(nextRandom(bx) * pool.length)];
  offerDeal(g, pick.id);
}

/** 새 판을 열었다(futures.ts): 걸어 둔 내기가 있으면 이 판이 내기 판이다. 길잡이 판은 아니다 */
export function dealOnOpen(run: RunState, p: Position): void {
  const bet = run.inbox?.bet;
  if (bet && bet.openNo === undefined && !p.tut) { bet.openNo = p.openNo; bet.margin = p.margin0; }
}

/** 판이 끝났다(futures.ts finish): 내기 판이면 가린다. minBet 이상을 lev 배 이상으로 걸어, 수수료를 내고도 roe % 넘게 따고 나왔으면 빚을 지운다. 아니면 이자가 는다.
 *  건 돈은 판을 열 때의 증거금으로 본다(반 익절로 줄여 나와도 처음 건 돈). 끝난 생에서는 가리지 않는다 */
export function dealOnFinish(g: GameState, p: Position, liq: boolean, pnl: number): void {
  const run = g.run, b = run.inbox, bet = b?.bet;
  if (run.over || !b || !bet || bet.openNo === undefined || bet.openNo !== p.openNo) return;
  const d = dealById.high_lev_bet, c = d.p;
  const roe = (pnl / Math.max(1, p.margin0)) * 100;
  const staked = (bet.margin ?? p.margin0) >= (c.minBet ?? 0);
  b.bet = null;
  if (!liq && staked && p.lev >= c.lev && roe > c.roe) {
    let left = bet.x;
    for (const id of FORGIVE_ORDER) {
      const debt = run.debts[id], cut = Math.min(debt.principal, left);
      if (cut <= 0) continue;
      debt.principal -= cut;
      if (debt.inherited > 0) debt.inherited = Math.min(debt.inherited, debt.principal);
      left -= cut;
    }
    const cut = bet.x - left;
    bump(run, 'dealForgiven', cut);
    logEvent(run, 'deal:high_lev_bet:win', `${d.title}: 빚 탕감`, cut);
    note(g, d.id, 'win', cut);
  } else {
    addRate(g, 'all', c.rateMul, c.settles, d.id);
    logEvent(run, 'deal:high_lev_bet:lose', `${d.title}: 이자가 는다`);
    note(g, d.id, 'lose', bet.x);
  }
}

export interface DealView {
  id: string;
  from: string;
  fromName: string;
  title: string;
  lines: string[];
  yes: string;
  no: string;
  x: number;
  /** 사라지기까지 남은 초 */
  leftSec: number;
  /** 지금 받을 수 있는가(온 뒤에 돈을 써 버렸으면 false) */
  ok: boolean;
  /** 아직 열어 보지 않았다 */
  unread: boolean;
}
/** 그 딜의 글에 돈을 넣는다 */
export const dealText = (s: string, x: number): string => s.replace(/\{x\}/g, comma(x));
/** 와 있는 문자를 화면이 읽는 모양으로. 없으면 null */
export function dealView(g: GameState): DealView | null {
  const run = g.run, cur = run.inbox?.deal, d = cur ? dealById[cur.id] : undefined;
  if (!cur || !d) return null;
  const from = cur.from ?? d.from;
  return {
    id: cur.id, from, fromName: DEAL_SENDERS[from] ?? from, title: d.title, lines: d.lines.map((s) => dealText(s, cur.x)),
    yes: d.yes, no: d.no, x: cur.x, leftSec: Math.max(0, cur.until - run.tick), ok: blocked(g, cur) === null, unread: !cur.read,
  };
}

/** 와 있는 문자를 읽었다고 적는다(화면이 문자함을 열 때). 시계도 돈도 그대로다 */
export function readDeal(g: GameState): Res {
  const cur = g.run.inbox?.deal;
  if (g.run.over || !cur) return refuse('none', '온 문자가 없습니다.');
  cur.read = true;
  return { ok: true };
}

export interface DealLogView { id: string; from: string; fromName: string; title: string; result: 'yes' | 'no' | 'expired' | 'win' | 'lose'; /** 남긴 한 줄(거절했거나 지나갔으면 빈 글) */ text: string }
/** 지난 문자(끝난 차례대로, 가장 최근이 맨 끝) */
export function dealLog(g: GameState): DealLogView[] {
  return (g.run.inbox?.log ?? []).flatMap((l) => {
    const d = dealById[l.id];
    if (!d) return [];
    const line = l.result === 'yes' ? d.done : l.result === 'win' ? d.win : l.result === 'lose' ? d.lose : '';
    return [{ id: l.id, from: d.from, fromName: DEAL_SENDERS[d.from] ?? d.from, title: d.title, result: l.result, text: dealText(line ?? '', l.x) }];
  });
}
