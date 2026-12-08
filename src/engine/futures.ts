// 선물 거래(GDD_v2 3.10): 격리 마진, 수수료, 펀딩비, 청산, 손절·익절, 추가 진입. 봉 단위 처리(processBar)도 여기.
import { balance, marketById, marketDefs, tipsData } from './data';
import { ceilS, floorS, nextRandom } from './rng';
import { finishPortraitFor } from '../tradePortrait';
import { fundedByAt, refuse } from './loans';
import { inJump } from './market';
import { checkLiquidationWipeout } from './bankruptcy';
import { bump } from './stats';
import { logEvent, notify, josa } from './util';
import { totalDebt } from './selectors';
import { settlementShort } from './settlement';
import { addFeeMul, dayLimitHit, effectiveLevCapsRun, exitFeeMul, feeEventLeft, feeRateRun, hasRun, holdBuffer, liqRefund, openingEvent, paidFeeRateRun, popBonusAmt, popBonusAt, popBonusRate, spendFreeTrade, trailStop, winBonus } from './skilltree';
import { beastExit, scalpWindow, traitExitFree, traitFx, traitLevLocked, traitMarketLocked, traitRefuse } from './liteTraits';
import { dealLevCap } from './dealFx';
import { dealOnFinish, dealOnOpen } from './inbox';
import { leadOnFinish, leadOnOpen } from './leadroom';
import { stockOnFees, stockOnLiq } from './stocks';
import type { Bar } from './feed/types';
import type { Dir, GameState, LastPos, Position, Res, RunState } from './types';

import { recordQuote, recordLines, type ExitKind } from './tradeReplay';

import { pnlOf, entryFee, liqPrice, marginFromPct, closeBack, exitFee, liqDistPct, dangerOf } from './futuresMath';
export { pnlOf, entryFee, liqPrice, marginFromPct, closeBack, exitFee, liqDistPct, dangerOf };
const T = balance.trading;
/** 기사회생의 문턱(재미 확장 4번, data/balance.json trading.comeback) */
const COMEBACK = (T as unknown as { comeback: { danger: number; minRoe: number } }).comeback;
/** 오소리 대부가 라면값(다음 정산의 생활비)을 내는 연속 청산 수(trading.streak.ramenLiqs) */
export const RAMEN_LIQS: number = (T as unknown as { streak: { ramenLiqs: number } }).streak.ramenLiqs;
/** 거래 기록의 튜토리얼 표시: 튜토리얼 판이면 tut 을 단다(거래액과 승급 셈에서 뺀다, frxRank.ts) */
const tutMark = (p: Position): { tut?: true } => (p.tut ? { tut: true } : {});
/** 동시에 들 수 있는 포지션 수(U-47): 종목마다 하나, 거래할 수 있는 종목 수만큼 */
export const MAX_POSITIONS = marketDefs.filter((m) => m.tradable).length;

// ── 순수 공식 ───────────────────────────────────────────────────────────
export const roePct = (p: Position, price: number): number => (pnlOf(p, price) / p.margin0) * 100;
/** 손절·익절가 = 진입가 × (1 + 방향 × ROE / 배율). ROE 는 %. */
export const stopPrice = (p: Position, roe: number): number => p.entry * (1 + (p.dir * roe) / 100 / p.lev);
function replayLines(p: Position, tick: number) {
  return { sec: Math.max(0, tick - p.openTick), entry: p.entry, liq: liqPrice(p),
    tp: p.tpRoe === null ? null : stopPrice(p, p.tpRoe), sl: p.slRoe === null ? null : stopPrice(p, p.slRoe) };
}
function trackLines(p: Position, tick: number) {
  if (p.trace) recordLines(p.trace, replayLines(p, tick));
}
/** 이 판을 닫을 때 수수료에 곱하는 값: 나무의 할인(A2, 손절이면 C1). 이번 생의 사정이 나올 때 수수료를 없앤 판(야수의 심장, 단타 중독의 환급 시간 안)이면 0 */
export const exitMulOf = (run: RunState, p: Pick<Position, 'openTick' | 'maxDanger' | 'tut'>, kind: 'close' | 'sl' | 'tp' = 'close'): number =>
  traitExitFree(run, p) ? 0 : exitFeeMul(run, kind);
/** 걸어 둔 출구(익절, 손절)의 돈을 셈할 때 쓰는 곱: 나중에 닿을 값이라 곧 끝나는 환급 시간은 치지 않는다(야수의 심장만 친다) */
export const exitMulKept = (run: RunState, p: Pick<Position, 'maxDanger'>, kind: 'close' | 'sl' | 'tp' = 'close'): number => (beastExit(run, p) ? 0 : exitFeeMul(run, kind));
/** 지금 닫으면 이 판에서 수수료로 나간 돈: 들어갈 때 낸 것 + 나올 때 낼 것 − 단타 중독이 돌려주는 것 */
export const feesIfClosed = (run: RunState, p: Position): number => p.feesPaid + exitFee(p, exitMulOf(run, p)) - (scalpWindow(run, p) ? p.feesPaid : 0);
/** 지금 닫으면 손에 돌아오는 돈. 화면과 엔진이 같은 셈을 쓴다: 나올 때 수수료(exitMulOf)를 떼고, 단타 중독의 환급 시간 안이면 들어갈 때 낸 수수료를 얹는다 */
export function closeBackNow(run: RunState, p: Position, price: number, kind: 'close' | 'sl' | 'tp' = 'close'): number {
  return closeBack(p, price, exitMulOf(run, p, kind)) + (scalpWindow(run, p) ? p.feesPaid : 0);
}
/** 단타 중독(이번 생의 사정): 한 판을 정해진 초보다 오래 들었으면 다가오는 정산의 생활비에 곱이 붙는다(닫아도 그 정산까지 간다. settlement.ts 가 지운다) */
function holdTax(run: RunState, p: Position): void {
  const fx = traitFx(run);
  if (fx.holdOverSec !== undefined && !p.tut && run.tick - p.openTick > fx.holdOverSec) run.livingMulNext = fx.livingMulOnHold ?? 1;
}
function trackQuote(g: GameState, p: Position, price: number) {
  if (!p.trace) return;
  const net = closeBackNow(g.run, p, price) - p.margin0 - p.feesPaid;
  recordQuote(p.trace, g.run.tick - p.openTick, price, net / Math.max(1, p.margin0) * 100, settlementShort(g));
}

/** 지금 쓸 수 있는 배율 상한(U-47): 계좌를 열면 50, 위험 고지 확인서에 발도장을 찍으면 200. */
export function levCapNow(run: RunState): number {
  const f = run.futures;
  let cap = f.levCap;
  for (const c of effectiveLevCapsRun(run)) {
    if (c.closedTrades !== undefined && f.closedTrades < c.closedTrades) continue;
    if (c.waiver && !f.waiver) continue;
    cap = Math.max(cap, c.cap);
  }
  // 약속(돌발 딜 「얌전히 살기」)으로 묶인 동안은 그 상한까지만
  const oath = dealLevCap(run);
  return oath === null ? cap : Math.min(cap, oath);
}
/** 확인서에 발도장을 찍을 수 있는가: 계좌가 있고 이번 생에 아직 안 찍었다(U-47: 거래 수 조건 없음) */
export const waiverAvailable = (run: RunState): boolean => run.futures.open && !run.futures.waiver;

export const positionList = (run: RunState): Position[] => Object.values(run.positions);
/** 숏 보험: 가진 종목의 숏 명목 / 그 종목 지갑 평가액(%, 내림, 100 상한). */
export function shortInsurance(run: RunState, coin: string): { walletValue: number; shortNotional: number; ratioPct: number } {
  const w = (run.wallet[coin]?.qty ?? 0) * (run.prices[coin] ?? 0);
  const n = run.positions[coin]?.dir === -1 ? run.positions[coin].notional : 0;
  return { walletValue: w, shortNotional: n, ratioPct: w > 0 ? Math.min(100, floorS((n / w) * 100)) : 0 };
}
export const positionsValue = (run: RunState): number => positionList(run).reduce((a, p) => a + p.margin + pnlOf(p, run.prices[p.market]), 0);

// ── 진입 ────────────────────────────────────────────────────────────────
export interface OpenParams {
  market: string;
  dir: Dir;
  lev: number;
  margin?: number;
  marginPct?: number;
  sl?: number | null;
  tp?: number | null;
  /** 반대 단추(A3b)로 방금 정리한 포지션의 반대쪽에 들어간다(같은 틱 · 같은 종목 · 반대 방향일 때만 인정) */
  flip?: boolean;
}

function blockReason(g: GameState, market: string): Res | null {
  const run = g.run;
  if (run.over) return { ok: false };
  if (!run.futures.open) return refuse('locked', '선물 계좌가 없습니다.');
  const def = marketById[market];
  if (!def || !def.tradable) return refuse('market', '거래할 수 없는 종목입니다.');
  if (run.marketStatus !== 'open') return refuse('status', run.marketStatus === 'delayed' ? '시세 지연 중에는 진입할 수 없습니다.' : '시장이 정지되어 있습니다.');
  return null;
}

function tagsFor(g: GameState, p: Position): void {
  const run = g.run;
  const win = tipsData.followWindowSec;
  const near = run.recentTips.filter((t) => run.tick - t.tick <= win && t.market === p.market && t.dir !== 0);
  const same = near.filter((t) => t.dir === p.dir);
  if (same.length) {
    const last = same[same.length - 1];
    p.tipSource = tipSourceName(last.source);
    p.tipAgree = new Set(same.map((t) => t.source)).size;
  }
  if (near.some((t) => t.fact && t.dir === -p.dir)) p.fadedWire = true;
  p.fundedBy = fundedByAt(g);
  if (p.fundedBy === 'friend') bump(run, 'fundedByFriends', 1);
  if (p.fundedBy) bump(run, 'borrowedThenTraded', 1);
}
export const tipSourceName = (s: string): string => (['fox', 'raccoon', 'bear', 'rabbit', 'squirrel'].includes(s) ? `friend:${s}` : s);

function recent5Extreme(run: RunState, market: string, price: number): { high: boolean; low: boolean } {
  const bars = (run.mkt.bars[market] ?? []).slice(-5);
  if (!bars.length) return { high: false, low: false };
  const hi = Math.max(...bars.map((b) => b.h));
  const lo = Math.min(...bars.map((b) => b.l));
  const tol = tipsData.entryNearHighLowPct / 100;
  return { high: price >= hi * (1 - tol), low: price <= lo * (1 + tol) };
}

export function openPosition(g: GameState, o: OpenParams): Res {
  const run = g.run;
  const bad = blockReason(g, o.market);
  if (bad) return bad;
  const ex = run.positions[o.market];
  if (dayLimitHit(run)) return refuse('daylimit', DAY_LIMIT_MSG);
  if (ex) {
    if (ex.dir !== o.dir) return refuse('dir', '같은 종목에서는 한 방향만 잡을 수 있습니다.');
    if (ex.lev !== o.lev) return refuse('lev', '추가 진입은 같은 배율만 됩니다.');
    return addToPosition(g, { market: o.market, margin: o.margin, marginPct: o.marginPct });
  }
  if (Object.keys(run.positions).length >= MAX_POSITIONS) return refuse('count', `포지션은 종목마다 하나, 최대 ${MAX_POSITIONS}개입니다.`);
  if (!T.leverageOptions.includes(o.lev)) return refuse('lev', '없는 배율입니다.');
  // 이번 생의 사정(liteTraits.ts): 새 판을 못 여는 종목(외길 인생), 못 누르는 배율(고장 난 폰)
  if (traitMarketLocked(run, o.market)) return traitRefuse(run, 'market');
  if (traitLevLocked(run, o.lev)) return traitRefuse(run, 'lev');
  if (o.lev > levCapNow(run)) return refuse('cap', `배율 상한 ${levCapNow(run)}배`);
  const lc0 = run.lastClose;
  const flip = !!o.flip && hasRun(run, 'A3b') && !!lc0 && lc0.market === o.market && lc0.tick === run.tick && lc0.dir !== o.dir;
  // 첫 10거래 무료(2026-12-08): 무료 거래가 남아 있을 때 연 판은 들어갈 때도 나올 때도 무료다(수수료율 0 이 판에 적힌다)
  const free = feeEventLeft(run) > 0;
  const rate = feeRateRun(run, o.lev, { allIn: o.margin === undefined && (o.marginPct ?? T.defaultMarginPct) >= 100, flip, market: o.market });
  const noStops = !!traitFx(run).noStops; // 뜯긴 안전벨트: 주문에 붙여 보낸 익절, 손절도 걸리지 않는다
  const margin = o.margin ?? marginFromPct(run.cash, o.lev, o.marginPct ?? T.defaultMarginPct, rate);
  if (margin < T.minMargin) return refuse('min', '증거금이 모자랍니다.');
  const notional = margin * o.lev;
  if (notional > T.maxNotional) return refuse('max', '포지션 한도 2억');
  const fee = entryFee(notional, rate);
  if (margin + fee > run.cash) return refuse('cash', '현금 부족');
  const price = run.prices[o.market];
  const ext = recent5Extreme(run, o.market, price);
  run.cash -= margin + fee;
  const lastC = run.lastClose;
  const p: Position = {
    market: o.market, kind: 'perp', dir: o.dir, lev: o.lev, margin, margin0: margin, notional, entry: price,
    openNo: (run.stats.tradesOpened ?? 0) + 1, openTick: run.tick, openSettle: run.settleNo, slRoe: noStops ? null : o.sl ?? null, tpRoe: noStops ? null : o.tp ?? null, adds: 0,
    marginPct: run.cash + margin + fee > 0 ? Math.round((margin / (run.cash + margin + fee)) * 100) : 0,
    feesPaid: fee, fundingPaid: 0, peakRoe: 0, roeLowSec: 0, marginCalled: false, fundedBy: null, tipSource: null, tipAgree: 0,
    entryAtHigh: ext.high && o.dir === 1, entryAtLow: ext.low && o.dir === -1, fadedWire: false, newsAfterEntry: null,
    closeReserved: false, reservedStops: null, revenge: null,
  };
  if (rate !== T.feeRate) p.feeRate = rate;
  if (run.tutTrade) p.tut = true;
  if (free) p.feeFree = true;
  tagsFor(g, p);
  if (lastC && lastC.market === o.market) {
    if (lastC.liq) p.revenge = { dir: lastC.dir === o.dir ? 'same' : 'opposite', within: run.settleNo - lastC.settleNo };
    if (lastC.dir !== o.dir && run.tick - lastC.tick <= 180) bump(run, 'flips', 1); // 3분 안에 뒤집었다(정산 간격과 무관한 실제 시간)
  }
  if (!p.tut) {
    p.trace = { quotes: [], lines: [replayLines(p, run.tick)], bucketSec: 1 };
    trackQuote(g, p, price);
  }
  run.positions[o.market] = p;
  dealOnOpen(run, p); // 걸어 둔 내기(돌발 딜 「한 판 내기」)가 있으면 이 판이 내기 판이다
  leadOnOpen(g, p); // 리딩방 픽이 살아 있는 종목이면 따라 탔는지 반대로 탔는지 적는다(leadroom.ts)
  if (free) bump(run, 'eventNotional', notional); // 무료 거래로 수수료 없이 오간 크기(다 썼을 때 "아낀 수수료"를 셈한다)
  // 길잡이 판은 무료 거래를 쓰지 않는다(무료이기는 하다)
  if (!p.tut) spendFreeTrade(run);
  bump(run, 'tradesOpened', 1);
  if (p.tipSource) bump(run, 'tipTrades', 1);
  if (p.tipSource === 'leadroom') bump(run, 'leadroomFollowed', 1);
  run.tradeLog.push({ n: run.tick, market: o.market, dir: o.dir, lev: o.lev, margin, price, kind: 'entry', ...tutMark(p) });
  logEvent(run, 'entry', `${marketById[o.market].name} ${o.dir === 1 ? '롱' : '숏'} ${o.lev}배 진입`, margin);
  return { ok: true, amount: margin };
}

/** 이 판의 추가 진입이 무료인가: 무료로 연 판이고 아직 반 익절을 하지 않았다(화면의 미리 보기도 같은 셈을 쓴다) */
export const freeAddOn = (p: Pick<Position, 'feeFree' | 'halfs'>): boolean => !!p.feeFree && !(p.halfs?.length);

export function addToPosition(g: GameState, o: { market: string; margin?: number; marginPct?: number }): Res {
  const run = g.run;
  const bad = blockReason(g, o.market);
  if (bad) return bad;
  const p = run.positions[o.market];
  if (!p) return refuse('none', '열린 포지션이 없습니다.');
  if (dayLimitHit(run)) return refuse('daylimit', DAY_LIMIT_MSG);
  // 약속으로 배율이 묶인 동안: 그 전에 들고 있던 더 높은 배율의 판은 그대로지만 더 얹을 수는 없다
  const oath = dealLevCap(run);
  if (oath !== null && p.lev > oath) return refuse('cap', `배율 상한 ${oath}배`);
  // 오픈 기념(U-40, 2026-12-08 첫 10거래 무료)이 있는 판: 무료로 연 포지션의 추가 진입은 무료고 무료 거래를 더 쓰지 않는다(무료 거래를 다 쓴 뒤에도. 쪼개 넣기의 둘째, 셋째 몫이 한 주문이다).
  // 다만 반 익절을 한 포지션의 추가 진입은 무료 거래가 남아 있어도 수수료를 낸다(나올 때 수수료율은 크기로 가중 평균: 무료로 넣은 몫은 나올 때도 무료다).
  // 그러지 않으면 무료로 연 판 하나를 닫지 않고 넣었다 뺐다 하며 끝없이 무료로 거래할 수 있다. 수수료를 내고 연 판은 낸다
  const held = p.feeRate ?? T.feeRate;
  const freeAdd = freeAddOn(p);
  const now = !openingEvent() || freeAdd ? held : Math.max(held, paidFeeRateRun(run, p.lev, { market: p.market }));
  const rate = now * addFeeMul(run); // 쪼개 넣기(C3a)의 꼬리: 추가 진입 수수료 할인
  const m2 = o.margin ?? marginFromPct(run.cash, p.lev, o.marginPct ?? T.defaultMarginPct, rate);
  if (m2 < T.minMargin) return refuse('min', '증거금이 모자랍니다.');
  const n2 = m2 * p.lev;
  if (p.notional + n2 > T.maxNotional) return refuse('max', '포지션 한도 2억');
  const fee = entryFee(n2, rate);
  if (m2 + fee > run.cash) return refuse('cash', '현금 부족');
  const price = run.prices[o.market];
  run.cash -= m2 + fee;
  if (now !== held) p.feeRate = (held * p.notional + now * n2) / (p.notional + n2);
  p.entry = (p.notional + n2) / (p.notional / p.entry + n2 / price);
  p.notional += n2;
  p.margin += m2;
  p.margin0 += m2;
  p.feesPaid += fee;
  p.adds += 1;
  trackQuote(g, p, price);
  trackLines(p, run.tick);
  if (freeAdd && openingEvent()) bump(run, 'eventNotional', n2);
  // 크기가 바뀌어 청산가가 옮겨졌다: 그 전에 다가갔던 거리는 다른 판의 일이다(기사회생은 넣은 돈 그대로 버틴 판의 도장)
  resetDanger(p);
  logEvent(run, 'add', `${marketById[o.market].name} 추가 진입`, m2);
  run.tradeLog.push({ n: run.tick, market: o.market, dir: p.dir, lev: p.lev, margin: m2, price, kind: 'add', ...tutMark(p) });
  return { ok: true, amount: m2 };
}

export function setStops(g: GameState, market: string, sl: number | null, tp: number | null): Res {
  const run = g.run;
  const p = run.positions[market];
  if (!p) return refuse('none', '열린 포지션이 없습니다.');
  // 뜯긴 안전벨트(이번 생의 사정): 익절도 손절도 걸 수 없다. 걸린 것을 푸는 것은 된다
  if (traitFx(run).noStops && (sl !== null || tp !== null)) return traitRefuse(run, 'stops');
  if (run.marketStatus !== 'open') {
    p.reservedStops = { sl, tp };
    return { ok: true, code: 'reserved' };
  }
  p.slRoe = sl;
  p.tpRoe = tp;
  trackLines(p, run.tick);
  return { ok: true };
}

const DAY_LIMIT_MSG = '하루 한도에 닿았습니다. 다음 아침에 풀립니다.';

/** 증거금만 더 넣는다(물타기 B3b, 또는 마진콜 전화 B2 를 받은 포지션). 크기(명목)는 그대로, 청산가가 멀어지고 걸린 돈이 커진다. 수수료 없음. */
export function addMargin(g: GameState, market: string, amount: number): Res {
  const run = g.run;
  if (run.over) return { ok: false };
  const p = run.positions[market];
  if (!p) return refuse('none', '열린 포지션이 없습니다.');
  const called = hasRun(run, 'B2') && run.marginCall?.market === market;
  // 야수의 심장(이번 생의 사정): 물타기를 못 한다. 마진콜 전화를 받아 넣는 돈은 된다
  if (!called && traitFx(run).noWater) return traitRefuse(run, 'water');
  if (!(hasRun(run, 'B3b') || called)) return refuse('tree', '증거금을 더 넣을 수 없습니다.');
  const amt = floorS(amount);
  if (!(amt >= 1)) return refuse('min', '넣을 돈이 없습니다.');
  if (amt > run.cash) return refuse('cash', '현금 부족');
  run.cash -= amt;
  p.margin += amt;
  p.margin0 += amt;
  trackQuote(g, p, run.prices[market]);
  trackLines(p, run.tick);
  p.marginAdded = (p.marginAdded ?? 0) + amt;
  resetDanger(p); // 증거금을 더 넣어 청산가를 밀었다: 그 전의 아슬아슬함은 지운다
  bump(run, 'marginAdded', amt);
  logEvent(run, 'addMargin', `${marketById[market].name} 증거금 추가`, amt);
  if (run.marginCall?.market === market) run.marginCall = null;
  return { ok: true, amount: amt };
}
/** 마진콜 전화를 끊는다(넣지 않는다). */
export function marginCallDone(g: GameState): Res {
  g.run.marginCall = null;
  return { ok: true };
}

// ── 정리·청산 ───────────────────────────────────────────────────────────
function finish(g: GameState, p: Position, price: number, kind: ExitKind, opts: { viaFunding?: boolean } = {}): void {
  const run = g.run;
  // 강제 청산이면 돌아오는 돈이 없다. 비상금 주머니(C2)가 켜져 있으면 넣은 증거금의 일부만 돌아온다.
  const refund = kind === 'liq' ? liqRefund(run, p.margin0, p.marginAdded ?? 0) : 0;
  // 손으로 닫았든 예약에 닿았든: 나올 때 수수료와 단타 중독의 환급까지 셈한 돈(closeBackNow)
  const feeBack = kind !== 'liq' && scalpWindow(run, p) ? p.feesPaid : 0;
  const exitFree = kind !== 'liq' && traitExitFree(run, p);
  const back = kind === 'liq' ? refund : closeBackNow(run, p, price, kind);
  // 숲속 증권(stocks.ts): 이 판에 낸 수수료는 거래소 지분만큼 정산 때 돌아오고, 강제 청산은 까마귀 물류를 띄운다. 길잡이 판은 세지 않는다
  if (!p.tut) {
    stockOnFees(run, kind === 'liq' ? p.feesPaid : feesIfClosed(run, p));
    if (kind === 'liq') stockOnLiq(g, p.margin0 - refund);
  }
  holdTax(run, p);
  trackQuote(g, p, price);
  run.cash += back;
  if (feeBack > 0) bump(run, 'scalpRefund', feeBack);
  const pnl = back - p.margin0 - p.feesPaid + (kind === 'liq' ? 0 : 0);
  // 고배율 축하금(B3a, U-47): 거래 손익과 따로 현금에 얹는다(거래 기록의 손익 · 수익률은 시세가 낸 그대로)
  const bonus = kind === 'liq' ? 0 : winBonus(run, p.lev, pnl);
  if (bonus > 0) {
    run.cash += bonus;
    bump(run, 'winBonus', bonus);
    run.stats.lastBonus = { market: p.market, tick: run.tick, amount: bonus };
  }
  const loss = Math.max(0, -pnl);
  if (loss > 0) bump(run, 'dayLoss', loss);
  // 꾸밈용 추첨은 게임 사건의 난수 상태를 진행시키지 않는다.
  const stopRoll = kind === 'sl' ? nextRandom({ rng: run.rng ^ run.tick ^ run.futures.closedTrades }) : undefined;
  const netRoe = (pnl / Math.max(1, p.margin0)) * 100;
  const portrait = finishPortraitFor(kind, netRoe, stopRoll);
  // 기사회생(재미 확장 4번): 청산가 코앞까지 갔다가 수수료를 내고도 따고 나왔다. 돈은 주지 않는다(도장과 가문의 기록뿐)
  const savePct = !p.tut && kind !== 'liq' && pnl > 0 && netRoe >= COMEBACK.minRoe && (p.maxDanger ?? 0) >= COMEBACK.danger ? p.minLiqDistPct ?? 0 : undefined;
  if (savePct !== undefined) {
    bump(run, 'comebacks', 1);
    const best = g.family.bestSave;
    if (!best || savePct < best.pct) g.family.bestSave = { pct: savePct, market: p.market, lev: p.lev, roe: netRoe, at: g.family.generation };
  }
  if (!p.tut) {
    const lines = replayLines(p, run.tick);
    if (p.trace) recordLines(p.trace, lines);
    (run.recentFinishes ??= {})[p.market] = { market: p.market, dir: p.dir, lev: p.lev,
      openTick: p.openTick, sec: lines.sec, kind, portrait, exit: price, pnl, back, roe: kind === 'liq' ? -100 : roePct(p, price),
      margin: p.margin0, settlementShort: settlementShort(g), lines, trace: p.trace, ...(savePct !== undefined ? { savePct } : {}),
      ...(exitFree ? { exitFree: true as const } : {}), ...(feeBack > 0 ? { feeBack } : {}) };
    // 연승, 연속 청산(4번): 길잡이 판은 세지 않는다. 딴 판이 연속 청산을 끊고, 그냥 진 판은 연승만 끊는다
    if (kind === 'liq') {
      run.liqStreak = (run.liqStreak ?? 0) + 1;
      run.winStreak = 0;
      // 세 번째 연속 청산: 오소리 대부가 다음 정산의 생활비를 한 번 낸다. 라이트 생에만 준다(생활비 1,000 < 가장 작은 판 세 개):
      // 본편은 집에 따라 생활비가 21만 7천까지 커서, 가장 작은 판으로 일부러 세 번 청산당하는 편이 남는다
      // 생활비가 없는 생(이번 생의 사정: 라면 끊기)에는 낼 라면값도 없다
      if (run.liqStreak === RAMEN_LIQS && run.lite && (traitFx(run).livingMul ?? 1) > 0) run.livingWaiveNext = true;
    } else if (pnl > 0) {
      run.winStreak = (run.winStreak ?? 0) + 1;
      run.liqStreak = 0;
    } else run.winStreak = 0;
  }
  delete run.positions[p.market];
  if (run.marginCall?.market === p.market) run.marginCall = null;
  run.futures.closedTrades += 1;
  bump(run, 'trades', 1);
  bump(run, p.lev === 200 ? 'lev200Trades' : 'nonLev200Trades', 1);
  if (kind === 'liq') {
    bump(run, 'liqStreak', 1);
    bump(run, 'liqCount', 1);
    bump(run, 'liqsThisCycle', 1);
  } else run.stats.liqStreak = 0;
  run.stats.winStreak = pnl > 0 ? (run.stats.winStreak ?? 0) + 1 : 0;
  if (loss > 0) {
    run.stats.liqLossCur = (run.stats.liqLossCur ?? 0) + loss;
    if (loss >= (run.stats.liqLossTop ?? 0)) {
      run.stats.liqLossTop = loss;
      run.stats.liqTipCur = p.tipSource;
    }
    const prevMax = Math.max(run.stats.maxLossRun ?? 0, g.family.stats.maxLoss ?? 0);
    run.stats.lastLoss = loss;
    run.stats.lossRecord = loss > prevMax;
    run.stats.maxLossRun = Math.max(run.stats.maxLossRun ?? 0, loss);
  }
  const tipRec = run.recentTips.find((t) => p.tipSource && tipKey(t.source) === p.tipSource && t.market === p.market && t.dir === p.dir);
  const rec: LastPos = {
    market: p.market, dir: p.dir, lev: p.lev, margin0: p.margin0, marginPct: p.marginPct,
    holdSettles: run.settleNo - p.openSettle, holdTicks: run.tick - p.openTick,
    sl: p.slRoe !== null ? 'set' : 'none', tp: p.tpRoe !== null ? 'set' : 'none', tpRoe: p.tpRoe, adds: p.adds,
    viaJump: kind === 'liq' && inJump(run, p.market), viaFunding: !!opts.viaFunding, fundedBy: p.fundedBy,
    tipSource: p.tipSource, tipWasRight: tipRec?.result === 'hit', tipAgree: p.tipAgree, revenge: p.revenge,
    entryAtHigh: p.entryAtHigh, entryAtLow: p.entryAtLow, fadedWire: p.fadedWire, newsAfterEntry: p.newsAfterEntry,
    maxRoe: p.peakRoe, roeLowMin: Math.floor(p.roeLowSec / 60), fundingPaid: p.fundingPaid, pnl, ended: kind,
    settleNo: run.settleNo, tick: run.tick,
  };
  if (pnl < 0 || !run.lastPos || run.lastPos.pnl >= 0) run.lastPos = rec;
  run.lastClose = { market: p.market, dir: p.dir, settleNo: run.settleNo, tick: run.tick, liq: kind === 'liq' };
  run.tradeLog.push({ n: run.tick, market: p.market, dir: p.dir, lev: p.lev, margin: p.margin, price, kind, portrait, ...tutMark(p) });
  const name = marketById[p.market].name;
  const side = `${p.dir === 1 ? '롱' : '숏'} ${p.lev}배`;
  if (kind === 'liq') logEvent(run, 'liq', `${name} ${side} 강제 청산`, -p.margin0);
  else if (kind === 'tp') logEvent(run, 'tp', `${name} ${side} 익절`, pnl);
  else if (kind === 'sl') logEvent(run, 'sl', `${name} ${side} 손절`, pnl);
  else logEvent(run, 'close', `${name} ${side} 포지션 청산`, pnl);
  if (refund > 0) logEvent(run, 'liq:refund', `증거금 일부가 돌아왔다(비상금 주머니 · 물타기)`, refund);
  if (bonus > 0) logEvent(run, 'bonus', `오소리 대부의 고배율 축하금`, bonus);
  dealOnFinish(g, p, kind === 'liq', pnl); // 내기 판이었으면 여기서 가린다(inbox.ts)
  leadOnFinish(g, p, kind === 'liq', pnl); // 리딩방: 초대할 때인지 보고, 픽이 붙은 판이면 방이 떠든다(leadroom.ts)
  if (kind === 'liq') {
    notify(run, `${name} ${side} 강제 청산. 증거금 ${josa(p.margin0.toLocaleString('ko-KR'), '이', '가')} 사라졌습니다.`, 'warn');
    checkLiquidationWipeout(g);
  }
}
export const tipKey = (s: string): string => tipSourceName(s);

export function closePosition(g: GameState, market: string): Res {
  const run = g.run;
  const p = run.positions[market];
  if (!p) return refuse('none', '열린 포지션이 없습니다.');
  if (run.marketStatus === 'delayed') {
    p.closeReserved = true;
    return { ok: true, code: 'reserved' };
  }
  if (run.marketStatus === 'halted') return refuse('status', '시장이 정지되어 있습니다.');
  finish(g, p, run.prices[market], 'close');
  return { ok: true };
}

/** 반 익절(나무 A1 단골 수수료의 도구, U-51): 이익 중인 포지션의 절반을 지금 값에 닫는다.
 *  증거금 · 명목 · 들어갈 때 낸 수수료를 반으로 나눠, 닫는 쪽은 돈이 되어 손에 들어오고 남는 쪽은 같은 진입가로 계속 간다(증거금 ÷ 명목이 같아 청산가도 같다).
 *  시세 · 청산 공식은 그대로다. 손에 들어온 돈 = 반쪽 증거금 + 반쪽 손익 − 그 몫의 나올 때 수수료 */
export function halfClose(g: GameState, market: string): Res {
  const run = g.run;
  if (run.over) return { ok: false };
  const p = run.positions[market];
  if (!p) return refuse('none', '열린 포지션이 없습니다.');
  if (traitFx(run).noHalf) return traitRefuse(run, 'half'); // 야수의 심장(이번 생의 사정)
  if (!hasRun(run, 'A1')) return refuse('tree', '반 익절은 나무의 단골 수수료에서 열린다.');
  if (run.marketStatus !== 'open') return refuse('status', '시세가 멈춘 동안에는 나눠 청산할 수 없습니다.');
  if ((p.buf ?? 0) > 0) return refuse('held', '오소리가 대신 넣은 돈이 있는 포지션은 나눠 청산할 수 없습니다.');
  const half: Position = { ...p, margin: p.margin / 2, margin0: p.margin0 / 2, notional: p.notional / 2, buf: 0, feesPaid: p.feesPaid / 2 };
  if (half.margin0 < T.minMargin) return refuse('min', '반으로 나누기엔 포지션이 작습니다.');
  const price = run.prices[market];
  const back = closeBackNow(run, half, price);
  const feesIn = half.feesPaid;
  const pnl = back - half.margin0 - feesIn;
  if (!(pnl > 0)) return refuse('loss', '이익이 날 때만 반 익절.');
  if (!p.tut) stockOnFees(run, feesIfClosed(run, half)); // 반 익절의 수수료도 거래소 지분만큼 돌아온다(stocks.ts)
  run.cash += back;
  p.margin -= half.margin;
  p.margin0 -= half.margin0;
  p.notional -= half.notional;
  p.feesPaid -= feesIn;
  trackQuote(g, p, price);
  if (p.marginAdded) p.marginAdded /= 2;
  (p.halfs ??= []).push({ margin: half.margin0, pnl, tick: run.tick });
  bump(run, 'halfTakes', 1);
  bump(run, 'halfPnl', pnl);
  run.stats.lastHalf = { market, tick: run.tick, pnl, back, n: p.halfs.length };
  run.tradeLog.push({ n: run.tick, market, dir: p.dir, lev: p.lev, margin: half.margin, price, kind: 'half', ...tutMark(p) });
  logEvent(run, 'half', `${marketById[market].name} ${p.dir === 1 ? '롱' : '숏'} ${p.lev}배 반 익절`, pnl);
  return { ok: true, amount: pnl };
}

function touched(p: Position, price: number): 'liq' | 'sl' | 'tp' | null {
  if (p.dir === 1 ? price <= liqPrice(p) : price >= liqPrice(p)) return 'liq';
  if (p.slRoe !== null) {
    const s = stopPrice(p, p.slRoe);
    if (p.dir === 1 ? price <= s : price >= s) return 'sl';
  }
  if (p.tpRoe !== null) {
    const s = stopPrice(p, p.tpRoe);
    if (p.dir === 1 ? price >= s : price <= s) return 'tp';
  }
  return null;
}

/** 한 번 버티기(B1, U-47): 이 포지션이 처음 청산가에 닿았다 — 오소리가 증거금의 일부를 대신 넣는다(포지션마다 한 번). 넣었으면 true.
 *  넣은 돈(p.buf)은 정리할 때 먼저 돌려준다(closeBack). 끝내 청산되면 오소리가 떼인다. */
function holdOnce(g: GameState, p: Position): boolean {
  const run = g.run;
  if (p.held) return false;
  const buf = holdBuffer(run, p.margin0);
  if (buf < 1) return false;
  p.held = true;
  p.buf = buf;
  p.margin += buf;
  resetDanger(p); // 오소리가 넣은 돈으로 청산가가 멀어졌다: 닿았던 거리 0 은 지우고 옮겨진 청산가로 다시 잰다
  bump(run, 'holdSaves', 1);
  run.stats.lastHold = { market: p.market, tick: run.tick, amount: buf };
  logEvent(run, 'hold', `${marketById[p.market].name} 청산 직전, 오소리 대부가 ${buf.toLocaleString('ko-KR')} 대신 넣음`, buf);
  return true;
}

/** 들고 있는 동안 나무가 하는 일(U-50). 시세 · 청산가는 그대로다.
 *  R 고비 보상: 지금 닫으면 늘 돈(수수료 포함)의 비율이 고비를 처음 넘으면 FRX 가 넣은 돈의 몇 %를 현금으로 얹는다(포지션마다 고비당 한 번).
 *  C1 따라가는 손절: 손절이 걸려 있고 가장 높았던 ROE 가 +30% 를 넘었으면 손절을 본전 위로, 그 뒤 30%p 뒤를 따라 올린다(내리지 않는다). */
function treeRide(g: GameState, p: Position, price: number, roe: number): void {
  const run = g.run;
  if (popBonusRate(run) > 0) { // 뿌리 R 이 켜진 생, 또는 이번 생의 사정이 몫을 얹은 생(외길 인생)
    const net = closeBackNow(run, p, price) - p.margin0 - p.feesPaid;
    const nr = (net / Math.max(1, p.margin0)) * 100;
    let at = 0;
    for (const a of popBonusAt()) if (a > (p.popBest ?? 0) && nr >= a) at = a;
    if (at > 0) {
      p.popBest = at;
      const amt = popBonusAmt(run, p.margin0);
      if (amt >= 1) {
        run.cash += amt;
        bump(run, 'popBonus', amt);
        run.stats.lastPop = { market: p.market, tick: run.tick, at, amount: amt };
        logEvent(run, 'popBonus', `${marketById[p.market].name} +${at}% 고비 보상`, amt);
      }
    }
  }
  const sl = trailStop(run, p.slRoe, p.peakRoe, roe);
  if (sl !== null) {
    const first = !p.trailed;
    p.slRoe = sl;
    p.trailed = true;
    run.stats.lastTrail = { market: p.market, tick: run.tick, sl, first };
  }
}

/** 청산가에 얼마나 다가갔는가를 판에 적는다(기사회생 판정, 4번): 가장 컸던 위험(0~1)과 청산가까지 가장 가까웠던 거리(%). 시세도 청산 공식도 건드리지 않는다 */
function trackDanger(p: Position, price: number): void {
  const dist = liqDistPct(p, price);
  p.maxDanger = Math.max(p.maxDanger ?? 0, dangerOf(dist, p.lev));
  p.minLiqDistPct = Math.min(p.minLiqDistPct ?? Infinity, dist);
}
/** 청산가가 옮겨졌다(추가 진입, 물타기, 한 번 버티기): 그 전의 기록을 지운다 */
function resetDanger(p: Position): void {
  delete p.maxDanger;
  delete p.minLiqDistPct;
}

/** 한 틱: 시장이 열려 있을 때 포지션마다 청산 > 손절 > 익절 순으로 본다. 정지 중엔 얼린다. */
export function processPrice(g: GameState, market: string, price: number): void {
  const run = g.run;
  const p = run.positions[market];
  if (!p || run.over) return;
  holdTax(run, p);
  if (run.marketStatus === 'halted') {
    trackQuote(g, p, price);
    return;
  }
  if (run.marketStatus === 'open') {
    if (p.reservedStops) {
      p.slRoe = p.reservedStops.sl;
      p.tpRoe = p.reservedStops.tp;
      p.reservedStops = null;
    }
    if (p.closeReserved) {
      finish(g, p, price, 'close');
      return;
    }
  }
  const roe = roePct(p, price);
  p.peakRoe = Math.max(p.peakRoe, roe);
  if (roe <= T.marginCallRoe && !p.marginCalled) {
    p.marginCalled = true;
    bump(run, 'marginCalls', 1);
  }
  // 마진콜 전화(B2): 포지션마다 한 번. 받을지 말지는 화면이 묻는다(addMargin · marginCallDone).
  // 전화가 오는 때 = 청산까지 가는 길의 60%를 지났을 때(ROE 기준). 고정 −70% 로는 200배에서 청산(약 −80%)까지 틈이 0.05% 뿐이라 전화보다 청산이 먼저 온다(U-38).
  // 여러 종목을 함께 들 때(U-47): 다른 포지션의 전화를 받는 중이면 이 포지션은 기다린다(끊으면 다음 틱에 이쪽 전화가 온다)
  if (!p.called && !run.marginCall && hasRun(run, 'B2') && roe <= roePct(p, liqPrice(p)) * 0.6) {
    p.called = true;
    run.marginCall = { market, tick: run.tick };
  }
  if (roe <= -80) p.roeLowSec += 1;
  treeRide(g, p, price, roe);
  let hit = touched(p, price);
  if (hit === 'liq' && holdOnce(g, p)) hit = touched(p, price);
  // 청산가에 닿아 오소리가 버텨 준 틱은 옮겨진 청산가로 잰다(holdOnce 가 그 전 기록을 지운다)
  if (hit !== 'liq') trackDanger(p, price);
  trackLines(p, run.tick);
  trackQuote(g, p, price);
  if (hit === 'liq') finish(g, p, price, 'liq');
  else if (hit === 'sl') finish(g, p, stopPrice(p, p.slRoe!), 'sl');
  else if (hit === 'tp') finish(g, p, stopPrice(p, p.tpRoe!), 'tp');
}

/** 정산 3단계: 열린 포지션마다 명목의 0.001% 를 증거금에서 뺀다. 뺀 뒤 증거금 + 손익 <= 명목 × 0.1% 이면 청산. */
/** 정산마다의 펀딩비율. 1막 시제품(balance.act1)은 0 — U-46 사용자: "펀딩비까지 하면 어렵고, 대신 거래세를 낮추는 방안"(한쪽만 내는 진짜 펀딩이 아니라 늘 같은 몫을 걷던 것이라 헷갈렸다) */
export const fundingRateNow = (): number => ((balance as { act1?: unknown }).act1 ? 0 : (T.fundingRate as number));
export function applyFundingOne(g: GameState, p: Position): void {
  const run = g.run;
  const rate = fundingRateNow();
  if (!(rate > 0)) return;
  const f = ceilS(p.notional * rate);
  p.margin -= f;
  trackQuote(g, p, run.prices[p.market]);
  trackLines(p, run.tick);
  p.fundingPaid += f;
  bump(run, 'fundingPaid', f);
  const price = run.prices[p.market];
  if (p.margin + pnlOf(p, price) <= p.notional * T.maintenanceRate) finish(g, p, price, 'liq', { viaFunding: true });
}
export function applyFunding(g: GameState): void {
  const run = g.run;
  if (run.marketStatus === 'halted') return;
  for (const p of positionList(run)) {
    if (run.over) return;
    applyFundingOne(g, p);
  }
}

// ── 봉 단위 처리(오프라인) ──────────────────────────────────────────────
/** 한 봉 안에서는 포지션에 불리한 쪽을 먼저(롱: 저가 -> 고가). 순서는 청산 > 손절 > 익절. */
export function processBar(g: GameState, bar: Bar): void {
  const run = g.run;
  const p = run.positions[bar.market];
  if (!p || run.over) return;
  holdTax(run, p);
  if (p.trace) p.trace.incomplete = true;
  const unfav = p.dir === 1 ? bar.l : bar.h;
  const fav = p.dir === 1 ? bar.h : bar.l;
  const crossed = (price: number, level: number) => (p.dir === 1 ? price <= level : price >= level);
  const crossedFav = (price: number, level: number) => (p.dir === 1 ? price >= level : price <= level);
  if (crossed(unfav, liqPrice(p)) && !(holdOnce(g, p) && !crossed(unfav, liqPrice(p)))) return finish(g, p, liqPrice(p), 'liq');
  // 봉 안에서 불리한 쪽 끝까지 갔다 온 것으로 친다(청산 검사와 같은 가정): 그 거리도 판에 적는다. 오소리가 버텨 준 봉은 옮겨진 청산가로 잰다
  trackDanger(p, unfav);
  if (p.slRoe !== null && crossed(unfav, stopPrice(p, p.slRoe))) return finish(g, p, stopPrice(p, p.slRoe), 'sl');
  if (p.tpRoe !== null && crossedFav(fav, stopPrice(p, p.tpRoe))) return finish(g, p, stopPrice(p, p.tpRoe), 'tp');
  void totalDebt;
}
