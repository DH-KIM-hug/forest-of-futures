// 숲속 증권(재미 확장 3번, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md): 빚을 다 갚고 순자산 100만을 넘기면 열리는 주식 탭.
// 배당주 3, 숲 기관 3, 작전주 2(data/stocks.json). 지렛대도 강제 청산도 없다. 주식은 생의 재산이라 파산하면 사라진다.
//
// 값: 정산마다 다음 1분의 등락률을 그 종목의 성격에 맞는 실제 주식 수십 년치 하루 등락율 눈금에서 하나 뽑아 두고(사용자 지시 2026-12-08, stockFx.ts sampleReturn),
//     1분 동안 1초마다 오르내리다가 정산 순간 그 등락률에 정확히 닿는다(U-84, 「그러면 올랐다 내렸다 랜덤으로 하면서 1분이 지나면 최종적으로는 그 등락률로 가도록」).
//     1초마다의 값은 「지금까지 흘러나온 낌새로 본 끝 값의 기대」다(stocksTick): 오르는 걸 보고 따라 사도 평균으로는 남지 않는다(수수료가 없으니 끌려가는 걸음이면 돈 기계가 된다).
//     뽑은 등락률은 화면에도 소식에도 내지 않는다. 임상 통과, 유상증자, 상장폐지는 정산 순간에 뛴다(1분 동안 미리 새지 않는다).
//     난수는 주식이 따로 든다(run.stocks.rng, 1초 걸음은 run.stocks.walk): 판의 난수(run.rng)와 선물 시세(run.prices)는 한 번도 건드리지 않는다.
// 정산의 차례(settlement.ts): ① 배당과 수수료 환급이 손에 들어온다(stocksPay) → 이자와 생활비 → 모자라면 주식 급매(stockForcedSell) → ② 값이 바뀐다(stocksRoll).
//     방금 산 주식은 ② 에서 자리를 잡는다: 배당, 지분, 대주주는 정산을 한 번 넘긴 주식으로만 친다(정산 직전에 사서 받고 되파는 수를 막는다).
// 문은 화면이 잠근다(proto/stockUnlock.ts, 기기에 남는 해금). 엔진은 장을 첫 정산부터 돌린다: 탭이 열렸을 때 지난 값들이 있다.
// 실적(U-87): 날마다 아침 8시 종목마다 실적이 발표된다(stockFx.ts stockEarnOn, 날짜만으로 정해져 누구에게나 같다). 주당 배당금이 그날의 실적을 따르고,
//     발표 순간 값이 뛴다(stocksDay). 엔진은 시계를 모르니 화면(proto/stockDay.ts)이 그날의 날짜를 행동 stockDay 로 넣는다.
import { livingDue } from './selectors';
import { floorS, nextRandom } from './rng';
import { bump } from './stats';
import { logEvent } from './util';
import { barnExtra } from './talisman';
import {
  STOCKS, STOCK_EARN, STOCK_NEWS, STOCK_RULES, STOCK_UI, gaussRandom, paperOwner, sampleReturn, seated, stakePct, stockById, stockCost, stockDivOf, stockDividends, stockDps, stockEarnOn, stockGain, stockIncome,
  stockLnGross, stockMoodMul, stockPx, stockRebate, stockValue, walkFair, walkPrior, type StockDef, type StockGroup,
} from './stockFx';
import type { FamilyState, GameState, Res, RunState, StockNews, StockQuote, StockRunState } from './types';

export { STOCKS, STOCK_GROUPS, STOCK_NEWS, STOCK_RULES, STOCK_UI, stockById } from './stockFx';
export type { StockDef, StockGroup } from './stockFx';

const refuse = (code: string, msg: string): Res => ({ ok: false, code, msg });
const GROUP_SELL_ORDER: StockGroup[] = ['meme', 'div', 'inst']; // 급매의 차례: 경영권이 걸린 숲 기관을 맨 나중에

/** 이 생의 장(없으면 시작 값으로 연다). 난수는 씨앗과 세대를 섞는다: 환생은 씨앗을 물려받는다 */
export function stockState(g: GameState): StockRunState {
  return (g.run.stocks ??= {
    rng: ((g.run.seed ^ Math.imul(g.family.generation, 0x9e3779b1) ^ 0x57c0c5ed) >>> 0) || 1,
    q: Object.fromEntries(STOCKS.map((d) => [d.id, { px: d.base, hist: [d.base] }])),
    own: {},
    realizedPnl: 0,
    dividendsTotal: 0,
    news: [],
    newsSeq: 0,
  });
}
const quote = (s: StockRunState, d: StockDef): StockQuote => (s.q[d.id] ??= { px: d.base, hist: [d.base] });
const badges = (f: FamilyState) => (f.stockBadges ??= { takeover: [], delistedCount: 0 });

/** 소식 한 줄. mine = 내 일인가(안 주면 지금 그 종목을 들고 있는지로 본다) */
function addNews(run: RunState, s: StockRunState, id: string, kind: string, x?: number, mine = (s.own[id]?.qty ?? 0) > 0): void {
  s.newsSeq += 1;
  const n: StockNews = { n: s.newsSeq, id, kind, settleNo: run.settleNo };
  if (x !== undefined) n.x = x;
  if (mine) n.mine = true;
  s.news.push(n);
  if (s.news.length > STOCK_RULES.newsKeep) s.news.splice(0, s.news.length - STOCK_RULES.newsKeep);
}

/** 가진 주식에서 n 주를 덜어 낸다. got = 손에 들어온 돈. 번 돈(got − 그 몫의 산 값)을 돌려준다. 방금 산 것부터 나간다 */
function takeShares(s: StockRunState, id: string, n: number, got: number): number {
  const h = s.own[id];
  const part = n >= h.qty ? h.cost : Math.round((h.cost * n) / h.qty);
  h.qty -= n;
  h.cost -= part;
  if (h.fresh !== undefined) h.fresh = Math.max(0, h.fresh - n);
  if (h.qty <= 0) delete s.own[id];
  s.realizedPnl += got - part;
  return got - part;
}

// ── 사고팔기 ──────────────────────────────────────────────────────────────
export function tradeStock(g: GameState, op: 'buy' | 'sell', id: string, qty: number): Res {
  const run = g.run;
  if (run.over) return { ok: false };
  const d = stockById[id];
  if (!d) return refuse('none', '없는 종목입니다.');
  if (!Number.isInteger(qty) || qty <= 0) return refuse('qty', '수량이 맞지 않습니다.');
  const cur = run.stocks;
  const have = cur?.own[id]?.qty ?? 0;
  if (op === 'sell' && have < qty) return refuse('qty', '그만큼 갖고 있지 않습니다.');
  if (cur?.q[id]?.out !== undefined) return refuse('halted', STOCK_UI.halted);
  const px = stockPx(run, id); // 그 초의 값(U-84)
  if (op === 'buy') {
    if (d.shares !== undefined && have + qty > d.shares) return refuse('full', STOCK_UI.full);
    const cost = qty * px;
    if (cost > run.cash) return refuse('cash', STOCK_UI.poor);
    const s = stockState(g);
    quote(s, d);
    run.cash -= cost;
    const h = (s.own[id] ??= { qty: 0, cost: 0 });
    h.qty += qty;
    h.cost += cost;
    h.fresh = (h.fresh ?? 0) + qty;
    bump(run, 'stockBuys', 1);
    return { ok: true, paid: cost };
  }
  const s = stockState(g);
  const got = qty * px;
  run.cash += got;
  const pnl = takeShares(s, id, qty, got);
  bump(run, 'stockSells', 1);
  return { ok: true, amount: pnl, paid: got };
}

/** 신문에 실을 한 줄(도토리일보 대주주). 빈 글이면 지운다. 기기 밖으로 나가지 않는 글이다 */
export function setPaperAd(g: GameState, text: string): Res {
  if (g.run.over) return { ok: false };
  if (!paperOwner(g.run)) return refuse('seat', '신문의 대주주만 실을 수 있습니다.');
  const clean = [...String(text ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, (c) => (c === '<' || c === '>' ? '' : ' ')).replace(/\s+/g, ' ').trim()]
    .slice(0, STOCK_RULES.adMax).join('').trim();
  const b = badges(g.family);
  if (clean) b.paperAd = clean;
  else delete b.paperAd;
  return { ok: true };
}

// ── 정산 ──────────────────────────────────────────────────────────────────
/** 다음 정산에 주식에서 들어올 돈 = 배당 + 환급 + 곳간부(두꺼비 점집 부적)가 배당에 얹는 몫. 정산(stocksPay), 정산 예고(settlement.ts), 증권 탭이 같은 값을 쓴다 */
export const stockIncomeOf = (g: GameState): number => stockIncome(g.run) + barnExtra(g, stockDividends(g.run));
/** 정산의 첫머리: 배당과 수수료 환급이 손에 들어온다. 들어온 돈을 돌려준다 */
export function stocksPay(g: GameState): number {
  const run = g.run;
  const s = run.stocks;
  if (!s) return 0;
  const got = stockIncomeOf(g);
  delete s.feeAcc;
  s.lastDiv = got;
  if (got > 0) {
    run.cash += got;
    s.dividendsTotal += got;
    bump(run, 'stockDividends', got);
  }
  return got;
}

/** 정산에 need 만큼 모자란다: 주식을 급매해 메운다(작전주, 배당주, 숲 기관의 차례. 모자란 만큼만, 수수료를 뗀다). 판 값(수수료 포함)을 돌려준다 */
export function stockForcedSell(g: GameState, need: number): number {
  const run = g.run;
  const s = run.stocks;
  if (!s || need <= 0) return 0;
  const keep = 1 - STOCK_RULES.forcedSellFee;
  let left = need;
  let sold = 0;
  for (const grp of GROUP_SELL_ORDER) {
    for (const d of STOCKS) {
      if (left <= 0) break;
      if (d.group !== grp) continue;
      const h = s.own[d.id];
      const q = s.q[d.id];
      if (!h || h.qty <= 0 || !q || q.out !== undefined) continue;
      const px = stockPx(run, d.id); // 그 초의 값(정산 순간이라 그 1분의 끝 값이다)
      const per = floorS(px * keep);
      if (per <= 0) continue;
      const n = Math.min(h.qty, Math.ceil(left / per));
      const net = n * per;
      run.cash += net;
      takeShares(s, d.id, n, net);
      left -= net;
      sold += n * px;
      addNews(run, s, d.id, 'forced', undefined, true);
    }
  }
  if (sold > 0) {
    bump(run, 'stockForcedSold', sold);
    logEvent(run, 'forced_sell', '정산에 모자라 주식을 급매했다', sold);
  }
  return sold;
}

/** 이번 1분이 끝날 때 닿을 로그 거리(뛴 만큼 포함). 목표가 아직 없는 1분(장이 막 열렸거나 다시 상장한 첫 1분)은 걸어온 그대로 */
const goalLn = (q: StockQuote, d: StockDef): number => (q.r !== undefined ? stockLnGross(d, q.r) + (q.j ?? 0) : (q.w ?? 0));
/** 1분의 걸음을 지운다(새 1분은 지난 정산 값에서 시작한다) */
function clearWalk(q: StockQuote): void {
  delete q.w;
  delete q.r;
  delete q.j;
  delete q.clue;
}

/** 종목 하나의 정산: ① 지난 1분의 끝 값에 닿고 ② 다음 1분의 등락률을 뽑아 둔다(뽑는 차례는 예전 그대로: 등락률, 임상, 소식) */
function rollOne(g: GameState, s: StockRunState, d: StockDef): void {
  const run = g.run;
  const q = quote(s, d);
  if (q.out !== undefined) {
    q.out -= 1;
    if (q.out <= 0) {
      // 다음 호로 다시 상장
      delete q.out;
      q.gen = (q.gen ?? 0) + 1;
      q.px = d.base;
      q.hist = [d.base];
      clearWalk(q);
      addNews(run, s, d.id, 'relist');
    }
    return;
  }
  // ① 걸어온 길이 어디였든(걸음이 한 번도 없었어도: 따라잡기, 가려진 동안) 그 1분의 등락률과 그 사이 뛴 만큼에 닿는다
  q.px = Math.max(1, Math.round(q.px * Math.exp(goalLn(q, d))));
  clearWalk(q);
  // ② 다음 1분
  const ret = sampleReturn(s, d.ref);
  if (d.lab) {
    const L = d.lab;
    const u = nextRandom(s);
    if (u < L.delist.p) {
      // 상장폐지: 값은 1 에 묶이고, 가진 주식은 휴지가 된다(증서 한 장이 남는다)
      q.px = 1;
      q.out = L.relistAfter;
      q.hist.push(1);
      const held = !!s.own[d.id];
      if (held) {
        s.realizedPnl -= s.own[d.id].cost;
        delete s.own[d.id];
        badges(g.family).delistedCount += 1;
        bump(run, 'stockPapers', 1);
      }
      addNews(run, s, d.id, 'delist', undefined, held);
      return;
    }
    // 임상 통과, 유상증자: 정산 순간에 뛴다. 뛴 만큼은 새 1분의 등락에 얹힌다(화면의 등락에 바로 보이고, 다음 정산 값에 그대로 남는다)
    if (u < L.delist.p + L.pass.p) { q.j = Math.log(L.pass.mul); addNews(run, s, d.id, 'pass'); }
    else if (u < L.delist.p + L.pass.p + L.dilute.p) { q.j = Math.log(L.dilute.mul); addNews(run, s, d.id, 'dilute'); }
  }
  if (d.mood) {
    const u = nextRandom(s); // 소식이 도는 동안에도 뽑는다: 난수의 차례가 소식에 따라 달라지지 않게
    if (!s.mood) {
      const kind = u < d.mood.p ? 'boom' : u < d.mood.p * 2 ? 'vacancy' : null;
      if (kind) {
        s.mood = { id: d.id, kind, mul: d.mood[kind], left: d.mood.settles };
        addNews(run, s, d.id, kind);
      }
    }
  }
  q.r = ret;
  if (q.j) q.w = q.j;
  q.hist.push(q.px);
  if (q.hist.length > STOCK_RULES.histKeep) q.hist.splice(0, q.hist.length - STOCK_RULES.histKeep);
}

/** 정산의 끝: 방금 산 주식이 자리를 잡고(대주주 취임), 소식이 하루 줄고, 값이 바뀐다 */
export function stocksRoll(g: GameState): void {
  const run = g.run;
  if (run.over) return;
  const s = stockState(g);
  for (const d of STOCKS) {
    const h = s.own[d.id];
    if (!h) continue;
    const was = seated(run, d.id);
    delete h.fresh;
    h.held = (h.held ?? 0) + 1;
    if (!was && seated(run, d.id)) {
      addNews(run, s, d.id, 'seat', undefined, true);
      const b = badges(g.family);
      if (!b.takeover.includes(d.id)) b.takeover.push(d.id);
      bump(run, 'stockSeats', 1);
    }
  }
  if (s.mood) {
    s.mood.left -= 1;
    if (s.mood.left <= 0) {
      addNews(run, s, s.mood.id, 'calm');
      delete s.mood;
    }
  }
  for (const d of STOCKS) rollOne(g, s, d);
}

/** 1초(U-84): 정산 사이의 값이 한 걸음 걷는다. game.ts 가 정산 시계가 도는 틱마다, 남은 초를 줄이기 전에 부른다(가려진 동안의 틱과 따라잡기에는 걸음이 없다).
 *  1분의 등락률(q.r)을 아는 것은 엔진뿐이다. 1초마다 그 등락률에 잡음이 섞인 낌새가 조금씩 흘러나오고, 지금 값은 그 낌새로 본 끝 값의 기대다.
 *  낌새는 남은 초에 맞춰 고르게 흘러나와 마지막 1초에 끝 값과 같아진다: 정산이 늦어져 남은 초가 늘어도(까마귀의 유예) 그 끝에서 닿는다 */
export function stocksTick(g: GameState): void {
  const run = g.run;
  const s = run.stocks;
  if (!s || run.over) return;
  const left = run.settleIn; // 이 틱을 포함해 정산까지 남은 초
  const walk = (s.walk ??= { rng: ((s.rng ^ 0x2c1b3c6d) >>> 0) || 1 });
  for (const d of STOCKS) {
    const q = s.q[d.id];
    if (!q || q.out !== undefined) continue;
    if (q.r === undefined) {
      // 목표가 없는 1분(장이 막 열렸거나 다시 상장한 첫 1분, 옛 저장): 걸음의 난수로 뽑는다(정산의 뽑기 줄기는 그대로 둔다)
      q.r = sampleReturn(walk, d.ref);
      delete q.clue;
    }
    const j = q.j ?? 0;
    const end = stockLnGross(d, q.r);
    const P = walkPrior(d);
    if (left <= 1) {
      q.w = end + j; // 마지막 1초는 끝 값 그대로(정산의 값과 같은 셈, goalLn)
      continue;
    }
    if (!P) {
      q.w = j; // 흔들림이 없는 장(scale 0)은 움직이지 않는다
      continue;
    }
    const c = (q.clue ??= { i: 0, s: 0 });
    const keep = 1 / (1 / P.sb2 + c.i); // 아직 모르는 만큼(분산)
    const i2 = 1 / ((keep * (left - 1)) / left) - 1 / P.sb2; // 남은 초에 고르게 나눠 이번 1초에 그만큼을 푼다
    const di = i2 - c.i;
    c.s += (end + gaussRandom(walk) / Math.sqrt(di)) * di;
    c.i = i2;
    q.w = walkFair(P, c.s / c.i, c.i) + j;
  }
}

// ── 실적 발표(U-87, stockFx.ts stockEarnOn) ───────────────────────────────
/** 화면이 넣어 준 그날의 전광판 날짜로 실적을 맞춘다. 지난 날짜, 같은 날짜는 받지 않는다.
 *  처음 받는 날짜(새 생, 옛 저장)와 기준일까지는 날짜만 맞춘다(code 'first'). 그 뒤 새 날이면 발표다(code 'earn'):
 *  실적이 있는 종목마다 지금 값과 그 1분의 끝 값이 실적 변화의 로그 × react 만큼 뛰고(며칠 만이면 그 사이의 변화가 한 번에), 소식 한 줄이 남는다.
 *  주당 배당금은 맞춘 날짜를 따르니 따로 바꿀 것이 없다(stockDps) */
export function stocksDay(g: GameState, date: string): Res {
  const run = g.run;
  const s = run.stocks;
  if (!s || run.over || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false };
  const from = s.earnDay;
  if (from !== undefined && date <= from) return { ok: false };
  s.earnDay = date;
  if (from === undefined || !(date > STOCK_EARN.epoch)) return { ok: true, code: 'first' };
  for (const d of STOCKS) {
    const q = s.q[d.id];
    if (!d.earn || !q || q.out !== undefined) continue;
    const dj = STOCK_EARN.react * Math.log(stockEarnOn(d.id, date).e / stockEarnOn(d.id, from).e);
    if (!dj) continue;
    // 까마귀의 급등(stockOnLiq)과 같은 길: 지금 값과 1분의 끝 값이 같은 만큼 뛴다
    q.j = (q.j ?? 0) + dj;
    q.w = (q.w ?? 0) + dj;
  }
  addNews(run, s, '', 'earn', undefined, false);
  return { ok: true, code: 'earn' };
}

// ── 선물 쪽에서 오는 것(futures.ts) ───────────────────────────────────────
/** 선물 판에서 수수료를 냈다: 거래소 주식을 든 동안 낸 것만 모아 둔다(정산 때 지분만큼 돌아온다) */
export function stockOnFees(run: RunState, fee: number): void {
  const s = run.stocks;
  if (!s || !(fee > 0)) return;
  if (!STOCKS.some((d) => d.feeBack && (s.own[d.id]?.qty ?? 0) > 0)) return;
  s.feeAcc = (s.feeAcc ?? 0) + fee;
}

/** 선물에서 강제 청산당했다(lost = 날린 증거금): 까마귀 물류의 값이 뛴다.
 *  내가 든 몫이 버는 돈은 lost × hedgeCap 을 넘지 않는다: 헷지이지 돈 찍는 기계가 아니다(가장 작은 판으로 일부러 청산당해도 남지 않는다) */
export function stockOnLiq(g: GameState, lost: number): void {
  const run = g.run;
  const s = run.stocks;
  if (!s || !(lost > 0)) return;
  for (const d of STOCKS) {
    const P = d.liqPop;
    const q = s.q[d.id];
    if (!P || !q || q.out !== undefined) continue;
    let pct = P.min + (P.max - P.min) * nextRandom(s);
    const now = stockPx(run, d.id); // 그 초의 값(U-84)
    const have = (s.own[d.id]?.qty ?? 0) * now;
    if (have > 0) pct = Math.min(pct, (lost * P.hedgeCap) / have);
    const next = Math.floor(now * (1 + pct));
    if (next <= now) continue;
    // 지금 값이 next 가 되게 뛰고, 1분의 끝 값도 같은 만큼 뛴다(번 돈이 1분 끝에 사라지거나 두 번 붙지 않는다)
    const dj = Math.log(next / q.px) - (q.w ?? 0);
    q.j = (q.j ?? 0) + dj;
    q.w = (q.w ?? 0) + dj;
    addNews(run, s, d.id, 'pop', pct);
  }
}

// ── 화면이 읽는 것 ────────────────────────────────────────────────────────
export interface StockView {
  id: string;
  /** 다시 상장한 종목은 「2호」가 붙는다 */
  name: string;
  group: StockGroup;
  line: string;
  px: number;
  /** 지난 정산의 값에서 얼마나 움직였나(%) */
  chgPct: number;
  hist: number[];
  /** 거래 정지(상장폐지) */
  out: boolean;
  /** 지금 내 주당 배당금(도토리, 정산당, 소식까지 곱한 값). 값을 따라 움직이지 않고(U-86) 그날 발표된 실적을 따른다(U-87) */
  dps: number;
  /** 그날 아침 발표된 실적이 어제보다 얼마나 바뀌었나(%). 발표가 없는 날(기준일)과 실적이 없는 종목은 null */
  earnPct: number | null;
  qty: number;
  /** 방금 사서 아직 배당을 못 받는 수량 */
  fresh: number;
  /** 넘긴 정산 수 */
  held: number;
  value: number;
  /** 들고 있는 것의 평가 이익 */
  gain: number;
  /** 내 수익률(%): 평가액이 산 값보다 얼마나 늘었나. 안 가졌으면 null */
  retPct: number | null;
  /** 숲 기관: 발행 주식 수, 내 지분(%), 대주주인가 */
  shares?: number;
  stakePct?: number;
  seated: boolean;
  /** 더 살 수 있는 수량의 끝(숲 기관은 남은 주식, 나머지는 null) */
  room: number | null;
  /** 손의 돈과 남은 주식으로 지금 살 수 있는 수량 */
  maxBuy: number;
}

/** 맞춘 날짜에 발표된 그 종목의 실적 변화(%). 발표가 없으면 null */
function earnPctOf(run: RunState, id: string): number | null {
  const day = run.stocks?.earnDay;
  if (day === undefined) return null;
  const x = stockEarnOn(id, day);
  return x.live ? x.chg * 100 : null;
}
/** 소수 한 자리 부호 붙은 %(−0.0 은 +0.0) */
const signedPct1 = (n: number): string => {
  const r = Math.round(n * 10) / 10 + 0;
  return (r < 0 ? '−' : '+') + Math.abs(r).toFixed(1) + '%';
};
const fill = (t: string, o: Record<string, string>): string => t.replace(/\{(\w+)\}/g, (_, k: string) => o[k] ?? '');

/** 실적 발표 알림 한 줄(화면이 그날 처음 발표를 맞췄을 때 띄운다): 가진 종목 가운데 실적이 가장 크게 움직인 곳과 그 주당 배당금.
 *  실적이 있는 종목을 안 가졌으면 발표가 났다는 것만 */
export function stockEarnLine(g: GameState): string {
  const run = g.run;
  const s = run.stocks;
  const day = s?.earnDay;
  let best: { d: StockDef; x: ReturnType<typeof stockEarnOn> } | null = null;
  if (s && day !== undefined) {
    for (const d of STOCKS) {
      if (!d.earn || !((s.own[d.id]?.qty ?? 0) > 0)) continue;
      const x = stockEarnOn(d.id, day);
      if (x.live && (!best || Math.abs(x.chg) > Math.abs(best.x.chg))) best = { d, x };
    }
  }
  if (!best) return STOCK_UI.earnToastNone;
  const { d, x } = best;
  const gen = s!.q[d.id]?.gen;
  return fill(x.dps === x.prevDps ? STOCK_UI.earnToastSame : STOCK_UI.earnToast, {
    name: gen ? `${d.name} ${gen + 1}호` : d.name, x: signedPct1(x.chg * 100), a: x.prevDps.toLocaleString('ko-KR'), b: x.dps.toLocaleString('ko-KR'),
  });
}

export function stockViews(g: GameState): StockView[] {
  const run = g.run;
  const s = run.stocks;
  return STOCKS.map((d) => {
    const q = s?.q[d.id] ?? { px: d.base, hist: [d.base] };
    const px = stockPx(run, d.id); // 그 초의 값(U-84). 등락은 지난 정산 값(q.px)에서 지금까지
    const h = s?.own[d.id];
    const qty = h?.qty ?? 0;
    const out = q.out !== undefined;
    const room = d.shares !== undefined ? Math.max(0, d.shares - qty) : null;
    const afford = out || px <= 0 ? 0 : Math.floor(Math.max(0, run.cash) / px);
    return {
      id: d.id,
      name: q.gen ? `${d.name} ${q.gen + 1}호` : d.name,
      group: d.group,
      line: d.line,
      px,
      chgPct: q.px > 0 ? (px / q.px - 1) * 100 : 0,
      hist: [...q.hist, px], // 지난 정산 값들 + 지금 값
      out,
      dps: stockDps(run, d.id) * stockMoodMul(run, d.id),
      earnPct: earnPctOf(run, d.id),
      qty,
      fresh: h?.fresh ?? 0,
      held: h?.held ?? 0,
      value: qty * px,
      gain: h ? qty * px - h.cost : 0,
      retPct: h && qty > 0 && h.cost > 0 ? ((qty * px) / h.cost - 1) * 100 : null,
      ...(d.shares !== undefined ? { shares: d.shares, stakePct: stakePct(run, d.id) } : {}),
      seated: seated(run, d.id),
      room,
      maxBuy: room === null ? afford : Math.min(afford, room),
    };
  });
}

/** 탭 머리의 한 줄: 주식 평가액, 다음 정산에 들어올 돈(배당 + 환급), 나갈 생활비 */
export function stockSummary(g: GameState): { value: number; cost: number; gain: number; div: number; rebate: number; living: number } {
  const run = g.run;
  return { value: stockValue(run), cost: stockCost(run), gain: stockGain(run), div: stockIncomeOf(g), rebate: stockRebate(run), living: livingDue(g) };
}

/** 소식 한 줄(가장 새 것부터) */
export function stockNewsLines(g: GameState): { n: number; id: string; kind: string; settleNo: number; text: string; x?: number; mine?: boolean }[] {
  const s = g.run.stocks;
  if (!s) return [];
  return [...s.news].reverse().map((n) => {
    const d = stockById[n.id];
    const gen = s.q[n.id]?.gen;
    const name = d ? (gen && n.kind !== 'delist' ? `${d.name} ${gen + 1}호` : d.name) : n.id;
    return { n: n.n, id: n.id, kind: n.kind, settleNo: n.settleNo, text: (STOCK_NEWS[n.kind] ?? '{name}').replace('{name}', name), ...(n.x !== undefined ? { x: n.x } : {}), ...(n.mine ? { mine: true } : {}) };
  });
}
void stockDivOf;
