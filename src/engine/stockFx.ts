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
  /** 정산마다 평가액에 곱하는 배당률 */
  div: number;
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
export interface StockRules { histKeep: number; majority: number; forcedSellFee: number; newsKeep: number; adMax: number }

export const STOCKS = stocksJson.stocks as unknown as StockDef[];
export const STOCK_GROUPS = stocksJson.groups as { id: StockGroup; name: string }[];
export const STOCK_RULES = stocksJson.rules as unknown as StockRules;
export const STOCK_NEWS = stocksJson.news as Record<string, string>;
export const STOCK_UI = stocksJson.ui as Record<string, string>;
export const stockById: Record<string, StockDef> = Object.fromEntries(STOCKS.map((d) => [d.id, d]));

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

/** 그 종목의 내 배당률(정산당): 잣나무 소비재는 버틴 정산만큼 오른다. 소식(리츠의 호황, 공실)은 넣지 않은 값 */
export function stockDivRate(run: RunState, id: string): number {
  const d = stockById[id];
  if (!d) return 0;
  const g = d.grow;
  if (!g) return d.div;
  const held = run.stocks?.own[id]?.held ?? 0;
  return Math.min(g.max, d.div + g.step * Math.floor(held / g.every));
}
/** 소식이 그 종목의 배당에 곱하는 값 */
export const stockMoodMul = (run: RunState, id: string): number => (run.stocks?.mood?.id === id ? run.stocks.mood.mul : 1);
/** 다음 정산에 그 종목에서 들어올 배당 */
export function stockDivOf(run: RunState, id: string): number {
  const n = stockSettled(run, id);
  if (n <= 0 || run.stocks?.q[id]?.out !== undefined) return 0;
  return floorS(n * stockPx(run, id) * stockDivRate(run, id) * stockMoodMul(run, id));
}
/** 다음 정산에 돌아올 선물 수수료(거래소 지분) */
export function stockRebate(run: RunState): number {
  const acc = run.stocks?.feeAcc ?? 0;
  if (acc <= 0) return 0;
  let back = 0;
  for (const d of STOCKS) if (d.feeBack && d.shares) back += floorS(acc * (stockSettled(run, d.id) / d.shares) * d.feeBack);
  return back;
}
/** 다음 정산에 주식에서 들어올 돈(배당 + 환급) */
export function stockIncome(run: RunState): number {
  if (!run.stocks) return 0;
  let v = stockRebate(run);
  for (const d of STOCKS) v += stockDivOf(run, d.id);
  return v;
}
/** 정산에 돈이 모자랄 때 주식이 메워 줄 수 있는 돈: 들어올 배당 + 급매로 손에 쥘 돈 */
export function stockCushion(run: RunState): number {
  const s = run.stocks;
  if (!s) return 0;
  let v = stockIncome(run);
  for (const [id, h] of Object.entries(s.own)) if (s.q[id]?.out === undefined) v += h.qty * floorS((s.q[id] ? stockPx(run, id) : 0) * (1 - STOCK_RULES.forcedSellFee));
  return v;
}
