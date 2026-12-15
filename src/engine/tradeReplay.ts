// 초 단위 시세만 재생한다. 봉으로 건너뛴 구간은 종가 카드로 남긴다.
import type { FinishPortrait } from '../tradePortrait';

export type ExitKind = 'tp' | 'sl' | 'liq' | 'close';
export type Quote = [sec: number, price: number, netRoe?: number, settlementShort?: boolean];
export interface ReplayLines {
  sec: number;
  entry: number;
  liq: number;
  tp: number | null;
  sl: number | null;
}
export interface TradeTrace {
  quotes: Quote[];
  lines: ReplayLines[];
  bucketSec: number;
  incomplete?: boolean;
}
export interface TradeFinish {
  market: string;
  dir: 1 | -1;
  lev: number;
  openTick: number;
  sec: number;
  kind: ExitKind;
  portrait?: FinishPortrait;
  exit: number;
  pnl: number;
  back: number;
  roe: number;
  margin: number;
  settlementShort?: boolean;
  lines: ReplayLines;
  trace?: TradeTrace;
  /** 이번 생의 사정(재미 확장 2번, liteTraits.ts)이 나올 때 수수료를 없앤 판에만(야수의 심장, 단타 중독의 환급 시간 안) */
  exitFree?: true;
  /** 단타 중독: 돌려받은 들어갈 때 수수료. back 과 pnl 에 이미 들어 있다 */
  feeBack?: number;
  /** 기사회생(재미 확장 4번): 청산가 코앞까지 갔다가 따고 나온 판에만. 들고 있는 동안 청산가까지 가장 가까웠던 거리(%) */
  savePct?: number;
  /** 이 판이 닫히며 두꺼비 점집 부적이 현금으로 준 돈. 0 인 효과는 넣지 않고, 하나도 없으면 칸이 없다.
   *  wealth(재물부), comeback(기사회생부), life(명줄부의 남은 몫)는 back 과 pnl 밖에서 따로 들어온 돈이다.
   *  ward(액막이부)는 강제 청산의 back 그 자체라 back 과 pnl 에 이미 들어 있다(보여 주기만 한다. 더하면 두 번 센다) */
  talisman?: Partial<Record<'wealth' | 'ward' | 'life' | 'comeback', number>>;
}

const LIMIT = 320;

export function recordQuote(trace: TradeTrace, sec: number, price: number, netRoe?: number, settlementShort?: boolean) {
  const quotes = trace.quotes;
  const last = quotes.at(-1);
  const quote: Quote = netRoe === undefined ? [sec, price] : [sec, price, netRoe, settlementShort];
  if (last && last[0] === sec && last[1] === price) {
    if (netRoe !== undefined) quotes[quotes.length - 1] = quote;
    return;
  }
  quotes.push(quote);
  if (quotes.length <= LIMIT) return;
  // 시간 구간을 넓혀도 이전 구간의 극값은 후보로 남는다.
  trace.bucketSec *= 2;
  const kept = [quotes[0]];
  for (let i = 1; i < quotes.length - 1;) {
    const bucket = Math.floor(quotes[i][0] / trace.bucketSec);
    let min = i, max = i;
    do {
      if (quotes[i][1] < quotes[min][1]) min = i;
      if (quotes[i][1] > quotes[max][1]) max = i;
      i++;
    } while (i < quotes.length - 1 && Math.floor(quotes[i][0] / trace.bucketSec) === bucket);
    kept.push(quotes[Math.min(min, max)]);
    if (min !== max) kept.push(quotes[Math.max(min, max)]);
  }
  kept.push(quotes[quotes.length - 1]);
  trace.quotes = kept;
}

export function recordLines(trace: TradeTrace, next: ReplayLines) {
  const last = trace.lines.at(-1);
  if (last && last.entry === next.entry && last.liq === next.liq && last.sl === next.sl && last.tp === next.tp) return;
  if (last?.sec === next.sec) trace.lines.pop();
  if (trace.lines.length >= LIMIT) {
    trace.incomplete = true;
    trace.lines.pop();
  }
  trace.lines.push(next);
}
