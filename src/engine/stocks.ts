// 숲속 증권(재미 확장 3번, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md): 빚을 다 갚고 순자산 100만을 넘기면 열리는 주식 탭.
// 배당주 3, 숲 기관 3, 작전주 2(data/stocks.json). 지렛대도 강제 청산도 없다. 주식은 생의 재산이라 파산하면 사라진다.
//
// 값: 정산마다 한 번 바뀐다. 그 종목의 성격에 맞는 실제 주식 수십 년치 하루 등락율 눈금에서 하나를 뽑아 곱한다(사용자 지시 2026-12-08, stockFx.ts sampleReturn).
//     난수는 주식이 따로 든다(run.stocks.rng): 판의 난수(run.rng)와 선물 시세(run.prices)는 한 번도 건드리지 않는다.
// 정산의 차례(settlement.ts): ① 배당과 수수료 환급이 손에 들어온다(stocksPay) → 이자와 생활비 → 모자라면 주식 급매(stockForcedSell) → ② 값이 바뀐다(stocksRoll).
//     방금 산 주식은 ② 에서 자리를 잡는다: 배당, 지분, 대주주는 정산을 한 번 넘긴 주식으로만 친다(정산 직전에 사서 받고 되파는 수를 막는다).
// 문은 화면이 잠근다(proto/stockUnlock.ts, 기기에 남는 해금). 엔진은 장을 첫 정산부터 돌린다: 탭이 열렸을 때 지난 값들이 있다.
import { livingDue } from './selectors';
import { floorS, nextRandom } from './rng';
import { bump } from './stats';
import { logEvent } from './util';
import {
  STOCKS, STOCK_NEWS, STOCK_RULES, STOCK_UI, paperOwner, sampleReturn, seated, stakePct, stockById, stockCost, stockDivOf, stockDivRate, stockGain, stockIncome,
  stockMoodMul, stockRebate, stockValue, type StockDef, type StockGroup,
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

function addNews(run: RunState, s: StockRunState, id: string, kind: string, x?: number): void {
  s.newsSeq += 1;
  const n: StockNews = { n: s.newsSeq, id, kind, settleNo: run.settleNo };
  if (x !== undefined) n.x = x;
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
  const px = cur?.q[id]?.px ?? d.base;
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
/** 정산의 첫머리: 배당과 수수료 환급이 손에 들어온다. 들어온 돈을 돌려준다 */
export function stocksPay(g: GameState): number {
  const run = g.run;
  const s = run.stocks;
  if (!s) return 0;
  const got = stockIncome(run);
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
      const per = floorS(q.px * keep);
      if (per <= 0) continue;
      const n = Math.min(h.qty, Math.ceil(left / per));
      const net = n * per;
      run.cash += net;
      takeShares(s, d.id, n, net);
      left -= net;
      sold += n * q.px;
      addNews(run, s, d.id, 'forced');
    }
  }
  if (sold > 0) {
    bump(run, 'stockForcedSold', sold);
    logEvent(run, 'forced_sell', '정산에 모자라 주식을 급매했다', sold);
  }
  return sold;
}

/** 종목 하나의 값을 한 번 굴린다 */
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
      addNews(run, s, d.id, 'relist');
    }
    return;
  }
  let mul = 1 + sampleReturn(s, d.ref) * d.scale;
  if (d.lab) {
    const L = d.lab;
    const u = nextRandom(s);
    if (u < L.delist.p) {
      // 상장폐지: 값은 1 에 묶이고, 가진 주식은 휴지가 된다(증서 한 장이 남는다)
      q.px = 1;
      q.out = L.relistAfter;
      q.hist.push(1);
      if (s.own[d.id]) {
        s.realizedPnl -= s.own[d.id].cost;
        delete s.own[d.id];
        badges(g.family).delistedCount += 1;
        bump(run, 'stockPapers', 1);
      }
      addNews(run, s, d.id, 'delist');
      return;
    }
    if (u < L.delist.p + L.pass.p) { mul = L.pass.mul; addNews(run, s, d.id, 'pass'); }
    else if (u < L.delist.p + L.pass.p + L.dilute.p) { mul = L.dilute.mul; addNews(run, s, d.id, 'dilute'); }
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
  q.px = Math.max(1, Math.round(q.px * mul));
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
      addNews(run, s, d.id, 'seat');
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
    const have = (s.own[d.id]?.qty ?? 0) * q.px;
    if (have > 0) pct = Math.min(pct, (lost * P.hedgeCap) / have);
    const next = Math.floor(q.px * (1 + pct));
    if (next <= q.px) continue;
    q.px = next;
    q.hist[q.hist.length - 1] = next;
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
  /** 지금 내 배당률(정산당, 소식까지 곱한 값) */
  divRate: number;
  qty: number;
  /** 방금 사서 아직 배당을 못 받는 수량 */
  fresh: number;
  /** 넘긴 정산 수 */
  held: number;
  value: number;
  /** 들고 있는 것의 평가 이익 */
  gain: number;
  /** 숲 기관: 발행 주식 수, 내 지분(%), 대주주인가 */
  shares?: number;
  stakePct?: number;
  seated: boolean;
  /** 더 살 수 있는 수량의 끝(숲 기관은 남은 주식, 나머지는 null) */
  room: number | null;
  /** 손의 돈과 남은 주식으로 지금 살 수 있는 수량 */
  maxBuy: number;
}

export function stockViews(g: GameState): StockView[] {
  const run = g.run;
  const s = run.stocks;
  return STOCKS.map((d) => {
    const q = s?.q[d.id] ?? { px: d.base, hist: [d.base] };
    const h = s?.own[d.id];
    const qty = h?.qty ?? 0;
    const prev = q.hist.length > 1 ? q.hist[q.hist.length - 2] : q.px;
    const out = q.out !== undefined;
    const room = d.shares !== undefined ? Math.max(0, d.shares - qty) : null;
    const afford = out || q.px <= 0 ? 0 : Math.floor(Math.max(0, run.cash) / q.px);
    return {
      id: d.id,
      name: q.gen ? `${d.name} ${q.gen + 1}호` : d.name,
      group: d.group,
      line: d.line,
      px: q.px,
      chgPct: prev > 0 ? (q.px / prev - 1) * 100 : 0,
      hist: q.hist,
      out,
      divRate: stockDivRate(run, d.id) * stockMoodMul(run, d.id),
      qty,
      fresh: h?.fresh ?? 0,
      held: h?.held ?? 0,
      value: qty * q.px,
      gain: h ? qty * q.px - h.cost : 0,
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
  return { value: stockValue(run), cost: stockCost(run), gain: stockGain(run), div: stockIncome(run), rebate: stockRebate(run), living: livingDue(g) };
}

/** 소식 한 줄(가장 새 것부터) */
export function stockNewsLines(g: GameState): { n: number; id: string; kind: string; settleNo: number; text: string; x?: number }[] {
  const s = g.run.stocks;
  if (!s) return [];
  return [...s.news].reverse().map((n) => {
    const d = stockById[n.id];
    const gen = s.q[n.id]?.gen;
    const name = d ? (gen && n.kind !== 'delist' ? `${d.name} ${gen + 1}호` : d.name) : n.id;
    return { n: n.n, id: n.id, kind: n.kind, settleNo: n.settleNo, text: (STOCK_NEWS[n.kind] ?? '{name}').replace('{name}', name), ...(n.x !== undefined ? { x: n.x } : {}) };
  });
}
void stockDivOf;
