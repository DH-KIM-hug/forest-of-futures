// 숲속 증권(재미 확장 3번, engine/stocks.ts)이 살림에 남긴 것을 읽는 자리. 셈만 한다(아무것도 바꾸지 않는다).
// selectors.ts(순자산, 이자), settlement.ts(정산이 모자란가), 화면(전광판 자산, 거래소 이름)이 여기서 읽는다. 다른 엔진 파일을 끌어오지 않는 잎이다.
// 어느 값도 선물 시세와 청산 공식에는 닿지 않는다.
import stocksJson from '../../data/stocks.json';
import returnsJson from '../../data/stock_returns.json';
import { floorS, nextRandom } from './rng';
import type { DebtId, RunState } from './types';

export type StockGroup = 'div' | 'inst' | 'meme';
export interface StockDef {
  id: string;
  name: string;
  group: StockGroup;
  /** 생이 열릴 때의 값 */
  base: number;
  /** 등락율을 뽑는 성격(data/stock_returns.json refs) */
  ref: string;
  /** 뽑은 등락율에 곱하는 값(1 = 실제 주식 그대로) */
  scale: number;
  /** 실적이 기준(1)일 때의 주당 배당금(도토리, 정산마다). 값이 오르내려도 그대로고(U-86), 실적 발표를 따라 오르내린다(U-87) */
  dps: number;
  /** 하루 실적 발표의 폭(실적 로그의 정규 난수 폭). 없으면 실적이 없다(바이오) */
  earn?: number;
  /** 종목 한 줄 */
  line: string;
  /** 숲 기관: 발행 주식 수 */
  shares?: number;
  /** 지분 100% 일 때 돌아오는 선물 수수료의 몫 */
  feeBack?: number;
  mood?: { p: number; settles: number; boom: number; vacancy: number };
  grow?: { every: number; step: number; max: number };
  seat?: { rateMul?: Partial<Record<DebtId, number>>; rename?: string; ad?: boolean; title: string; /** 취임한 자리에서 그 기관이 건네는 한 줄 */ toast?: string };
  lab?: { pass: { p: number; mul: number }; dilute: { p: number; mul: number }; delist: { p: number }; relistAfter: number };
  liqPop?: { min: number; max: number; hedgeCap: number };
}
export interface StockEarnRules { epoch: string; keep: number; react: number; cut: number }
export interface StockRules { histKeep: number; majority: number; forcedSellFee: number; newsKeep: number; adMax: number; earn: StockEarnRules }

export const STOCKS = stocksJson.stocks as unknown as StockDef[];
export const STOCK_GROUPS = stocksJson.groups as { id: StockGroup; name: string }[];
export const STOCK_RULES = stocksJson.rules as unknown as StockRules;
export const STOCK_NEWS = stocksJson.news as Record<string, string>;
export const STOCK_UI = stocksJson.ui as Record<string, string>;
export const stockById: Record<string, StockDef> = Object.fromEntries(STOCKS.map((d) => [d.id, d]));
/** 실적 발표의 규칙(U-87) */
export const STOCK_EARN: StockEarnRules = STOCK_RULES.earn;

/** 실제 주식 수십 년치 하루 등락율의 눈금(scripts/stocks/build_returns.py). unit = 눈금 한 칸 */
export const STOCK_RETURNS = { unit: returnsJson.unit as number, refs: returnsJson.refs as Record<string, number[]> };

/** 그 성격의 하루 등락율 하나(0.01 = +1%). 눈금 사이를 곧게 이어 뽑는다: 실제 기록의 차례는 남아 있지 않다 */
export function sampleReturn(holder: { rng: number }, ref: string): number {
  const q = STOCK_RETURNS.refs[ref];
  const u = nextRandom(holder) * (q.length - 1);
  const i = Math.min(q.length - 2, Math.floor(u));
  return (q[i] + (q[i + 1] - q[i]) * (u - i)) * STOCK_RETURNS.unit;
}

/** 1초마다의 걸음이 쓰는 그 종목의 「끝 값 눈금」(U-84). 뽑기 눈금의 칸(칸마다 확률이 같다)을 로그로 바꾸고,
 *  몸통 흔들림의 1/4 폭 안에 드는 이웃 칸끼리 묶어 정규 덩어리로 본다(꼬리의 넓은 칸은 홀로 선다).
 *  sb2 = 몸통의 흔들림(사분위 폭으로 잰 분산): 1분 동안 낌새가 고르게 흘러나오는 빠르기. 흔들림이 없는 장(scale 0)은 null */
export interface WalkPrior { mu: Float64Array; v: Float64Array; lp: Float64Array; sb2: number }
const PRIORS = new Map<string, WalkPrior | null>();
let SCRATCH = new Float64Array(64);
/** 등락률 하나(뽑은 그대로)가 그 종목에서 값에 곱하는 로그 */
export const stockLnGross = (d: StockDef, ret: number): number => Math.log(Math.max(0.01, 1 + ret * d.scale));
export function walkPrior(d: StockDef): WalkPrior | null {
  const key = `${d.ref}:${d.scale}`;
  const had = PRIORS.get(key);
  if (had !== undefined) return had;
  const t = STOCK_RETURNS.refs[d.ref];
  let P: WalkPrior | null = null;
  if (t && t.length > 1 && d.scale > 0) {
    const L = t.map((x) => stockLnGross(d, x * STOCK_RETURNS.unit));
    const n = L.length - 1;
    let m1 = 0, m2 = 0;
    for (let k = 0; k < n; k++) { m1 += (L[k] + L[k + 1]) / 2; m2 += (L[k] ** 2 + L[k] * L[k + 1] + L[k + 1] ** 2) / 3; }
    const all = Math.max(0, m2 / n - (m1 / n) ** 2);
    const rob = (L[Math.round(n * 0.75)] - L[Math.round(n * 0.25)]) / 1.349;
    const sb2 = rob > 0 ? rob * rob : all;
    if (sb2 > 0) {
      const maxW = Math.sqrt(sb2) / 4;
      const mu: number[] = [], v: number[] = [], lp: number[] = [];
      for (let k = 0; k < n; ) {
        let e = k + 1;
        while (e < n && L[e + 1] - L[k] <= maxW) e++;
        let a = 0, b = 0;
        for (let i = k; i < e; i++) { a += (L[i] + L[i + 1]) / 2; b += (L[i] ** 2 + L[i] * L[i + 1] + L[i + 1] ** 2) / 3; }
        a /= e - k;
        b /= e - k;
        mu.push(a);
        v.push(Math.max(0, b - a * a));
        lp.push(Math.log((e - k) / n));
        k = e;
      }
      P = { mu: Float64Array.from(mu), v: Float64Array.from(v), lp: Float64Array.from(lp), sb2 };
      if (SCRATCH.length < mu.length) SCRATCH = new Float64Array(mu.length);
    }
  }
  PRIORS.set(key, P);
  return P;
}
/** 낌새의 평균 y 와 정보량 i 로 본 끝 값(로그)의 기대. 지금 값이 이 기대라서, 오르는 걸 보고 따라 사도 평균으로는 남지 않는다 */
export function walkFair(P: WalkPrior, y: number, i: number): number {
  const K = P.mu.length;
  const inv = 1 / i;
  let mx = -Infinity;
  for (let c = 0; c < K; c++) {
    const s = P.v[c] + inv;
    const x = P.lp[c] - 0.5 * ((y - P.mu[c]) ** 2 / s + Math.log(s));
    SCRATCH[c] = x;
    if (x > mx) mx = x;
  }
  let z = 0, e = 0;
  for (let c = 0; c < K; c++) {
    const p = Math.exp(SCRATCH[c] - mx);
    z += p;
    e += (p * (P.mu[c] + y * i * P.v[c])) / (1 + i * P.v[c]);
  }
  return e / z;
}
/** 표준 정규 난수 하나(박스-뮬러) */
export function gaussRandom(holder: { rng: number }): number {
  const u = Math.max(1e-12, nextRandom(holder));
  const v = nextRandom(holder);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** 지금 값(장이 아직 안 열린 생이면 시작 값). 정산 사이에는 1초마다 걷는다: 지난 정산 값 × e^w(U-84) */
export function stockPx(run: RunState, id: string): number {
  const q = run.stocks?.q[id];
  if (!q) return stockById[id]?.base ?? 0;
  return q.w ? Math.max(1, Math.round(q.px * Math.exp(q.w))) : q.px;
}
/** 가진 수량 */
export const stockQty = (run: RunState, id: string): number => run.stocks?.own[id]?.qty ?? 0;
/** 배당과 지분으로 치는 수량: 지난 정산 뒤에 산 것은 다음 정산부터 친다(정산 직전에 사서 배당만 받고 되파는 수를 막는다) */
export const stockSettled = (run: RunState, id: string): number => {
  const h = run.stocks?.own[id];
  return h ? Math.max(0, h.qty - (h.fresh ?? 0)) : 0;
};

/** 가진 주식의 평가액 */
export function stockValue(run: RunState): number {
  const s = run.stocks;
  if (!s) return 0;
  let v = 0;
  for (const [id, h] of Object.entries(s.own)) v += h.qty * (s.q[id] ? stockPx(run, id) : 0); // 그 초의 값(U-84)
  return v;
}
/** 가진 주식을 산 값의 합 */
export function stockCost(run: RunState): number {
  let c = 0;
  for (const h of Object.values(run.stocks?.own ?? {})) c += h.cost;
  return c;
}
/** 이번 생에 주식으로 번 돈: 팔아서 번 것 + 배당과 환급 + 들고 있는 것의 평가 이익. 전광판 자산은 이 값이 0 보다 크면 그만큼 뺀다(ranking.ts) */
export function stockGain(run: RunState): number {
  const s = run.stocks;
  if (!s) return 0;
  return s.realizedPnl + s.dividendsTotal + stockValue(run) - stockCost(run);
}

/** 전광판 자산에 치는 주식의 몫 = 평가액 − max(0, 주식으로 번 돈).
 *  이 값을 현금, 증거금, 빚에 더하면 「주식을 한 번도 안 만졌을 때의 순자산 + min(0, 주식 손익)」이 된다: 번 돈은 안 들어가고 잃은 돈은 깎인다.
 *  서버 검사(ranking/src/verify.ts)는 자산의 위쪽 끝을 선물 거래로만 재니, 주식 이익을 빼고 올리면 서버를 고칠 일이 없다 */
export const stockRankValue = (run: RunState): number => (run.stocks ? stockValue(run) - Math.max(0, stockGain(run)) : 0);

/** 지분(%). 방금 산 것도 친다(화면의 눈금) */
export function stakePct(run: RunState, id: string): number {
  const d = stockById[id];
  return d?.shares ? (stockQty(run, id) / d.shares) * 100 : 0;
}
/** 대주주로 앉았나: 정산을 한 번 넘긴 주식만으로 51% */
export function seated(run: RunState, id: string): boolean {
  const d = stockById[id];
  return !!d?.shares && (stockSettled(run, id) / d.shares) * 100 >= STOCK_RULES.majority;
}
/** 대주주라서 그 돈줄의 이자에 곱하는 값(오소리 대부 51%: 오소리 이자 절반) */
export function stockRateMul(run: RunState, id: DebtId): number {
  if (!run.stocks) return 1;
  let m = 1;
  for (const d of STOCKS) {
    const k = d.seat?.rateMul?.[id];
    if (k !== undefined && seated(run, d.id)) m *= k;
  }
  return m;
}
/** 대주주가 바꾼 거래소 이름(FRX 숲거래소 51%). 아니면 null */
export function exchangeRename(run: RunState): string | null {
  for (const d of STOCKS) if (d.seat?.rename && seated(run, d.id)) return d.seat.rename;
  return null;
}
/** 신문에 한 줄을 실을 수 있나(도토리일보 51%) */
export const paperOwner = (run: RunState): boolean => STOCKS.some((d) => d.seat?.ad && seated(run, d.id));

// ── 실적 발표(U-87) ─────────────────────────────────────────────────────────
// 2026-12-10 사용자: 「배당금은 근데 뭔가 실적애 따라 정해져야하지않나」 → 「하루마다 갱신」 → 「실제 하루」.
// 실적은 전광판의 하루(한국 시각 아침 8시에 바뀐다)마다 한 번 발표된다. 날짜만으로 정해져 누구에게나 같다(같은 날 같은 소식).
// 엔진은 시계를 모른다: 화면이 그날의 날짜를 행동(stockDay)으로 넣고, 살림은 맞춘 날짜(run.stocks.earnDay)만 들고 있다.
const DAY_MS = 86_400_000;
const dayNo = (date: string): number => {
  const t = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(date + 'T00:00:00Z') : NaN;
  return Number.isFinite(t) ? Math.floor(t / DAY_MS) : NaN;
};
const EPOCH_NO = dayNo(STOCK_EARN.epoch);
/** 기준일 뒤로 이만큼까지만 센다(기기 시계가 터무니없을 때 멈추지 않게) */
const EARN_MAX_DAYS = 36_500;
/** 날짜와 종목으로 정해지는 난수의 씨앗(FNV-1a) */
function earnSeed(key: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0 || 1;
}
/** 종목마다 기준일부터 하루씩 쌓은 실적과 주당 배당금(한 번 센 날은 다시 세지 않는다) */
const EARN_SERIES = new Map<string, { e: number[]; dps: number[] }>();
function earnSeries(d: StockDef, k: number): { e: number[]; dps: number[] } {
  let c = EARN_SERIES.get(d.id);
  if (!c) EARN_SERIES.set(d.id, (c = { e: [1], dps: [d.dps] }));
  for (let i = c.e.length; i <= k; i++) {
    const z = gaussRandom({ rng: earnSeed(`${d.id}:${EPOCH_NO + i}`) });
    const e = Math.exp(STOCK_EARN.keep * Math.log(c.e[i - 1]) + (d.earn ?? 0) * z);
    const prev = c.dps[i - 1];
    const target = Math.round(d.dps * e);
    c.e.push(e);
    c.dps.push(target > prev || target < prev * (1 - STOCK_EARN.cut) ? target : prev);
  }
  return c;
}
export interface StockEarn {
  /** 실적(기준일 = 1) */
  e: number;
  /** 그날의 주당 배당금(도토리) */
  dps: number;
  /** 어제의 주당 배당금 */
  prevDps: number;
  /** 어제보다 실적이 얼마나 바뀌었나(0.06 = +6%) */
  chg: number;
  /** 그날 아침에 발표가 있었나(기준일과 그 전, 실적이 없는 종목은 없다) */
  live: boolean;
}
/** 그 종목의 그날(전광판 날짜) 실적. 기준일 전이나 날짜가 아닌 글은 기준일로 본다 */
export function stockEarnOn(id: string, date: string): StockEarn {
  const d = stockById[id];
  const n = dayNo(date);
  const k = Number.isFinite(n) ? Math.min(EARN_MAX_DAYS, Math.max(0, n - EPOCH_NO)) : 0;
  if (!d?.earn || k === 0) return { e: 1, dps: d?.dps ?? 0, prevDps: d?.dps ?? 0, chg: 0, live: false };
  const c = earnSeries(d, k);
  return { e: c.e[k], dps: c.dps[k], prevDps: c.dps[k - 1], chg: c.e[k] / c.e[k - 1] - 1, live: true };
}
/** 살림이 맞춘 날짜의 그 종목 주당 배당금(회사가 정한 것). 아직 날짜를 못 받았으면 기준일 값 */
export const stockCoDps = (run: RunState, id: string): number => stockEarnOn(id, run.stocks?.earnDay ?? STOCK_EARN.epoch).dps;

/** 그 종목의 내 주당 배당금(도토리, 정산당). 값을 따라 움직이지 않고(U-86) 그날 발표된 실적을 따른다(U-87).
 *  잣나무 소비재는 버틴 정산만큼 오른다(실적이 기준일 때 175 → 425, 그날의 배당에 같은 배수). 소식(리츠의 호황, 공실)은 넣지 않은 값 */
export function stockDps(run: RunState, id: string): number {
  const d = stockById[id];
  if (!d) return 0;
  const co = stockCoDps(run, id);
  const g = d.grow;
  if (!g || d.dps <= 0) return co;
  const held = run.stocks?.own[id]?.held ?? 0;
  const mine = Math.min(g.max, d.dps + g.step * Math.floor(held / g.every));
  return mine === d.dps ? co : Math.round((co * mine) / d.dps);
}
/** 소식이 그 종목의 배당에 곱하는 값 */
export const stockMoodMul = (run: RunState, id: string): number => (run.stocks?.mood?.id === id ? run.stocks.mood.mul : 1);
/** 다음 정산에 그 종목에서 들어올 배당: 주식 수 × 주당 배당금(값과 상관없다, U-86) */
export function stockDivOf(run: RunState, id: string): number {
  const n = stockSettled(run, id);
  if (n <= 0 || run.stocks?.q[id]?.out !== undefined) return 0;
  return floorS(n * stockDps(run, id) * stockMoodMul(run, id));
}
/** 다음 정산에 돌아올 선물 수수료(거래소 지분) */
export function stockRebate(run: RunState): number {
  const acc = run.stocks?.feeAcc ?? 0;
  if (acc <= 0) return 0;
  let back = 0;
  for (const d of STOCKS) if (d.feeBack && d.shares) back += floorS(acc * (stockSettled(run, d.id) / d.shares) * d.feeBack);
  return back;
}
/** 다음 정산에 들어올 배당만(수수료 환급은 뺀다). 곳간부(두꺼비 점집 부적)가 이 몫에 붙는다 */
export function stockDividends(run: RunState): number {
  if (!run.stocks) return 0;
  let v = 0;
  for (const d of STOCKS) v += stockDivOf(run, d.id);
  return v;
}
/** 다음 정산에 주식에서 들어올 돈(배당 + 환급). 곳간부 몫은 들지 않는다(가문을 읽는 자리, stocks.ts stocksPay 가 더한다) */
export function stockIncome(run: RunState): number {
  if (!run.stocks) return 0;
  return stockRebate(run) + stockDividends(run);
}
/** 정산에 돈이 모자랄 때 주식이 메워 줄 수 있는 돈: 들어올 배당 + 급매로 손에 쥘 돈 */
export function stockCushion(run: RunState): number {
  const s = run.stocks;
  if (!s) return 0;
  let v = stockIncome(run);
  for (const [id, h] of Object.entries(s.own)) if (s.q[id]?.out === undefined) v += h.qty * floorS((s.q[id] ? stockPx(run, id) : 0) * (1 - STOCK_RULES.forcedSellFee));
  return v;
}
