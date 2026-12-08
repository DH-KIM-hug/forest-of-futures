// data/*.json 로더. 엔진은 숫자를 코드에 적지 않고 여기서 읽는다.
import balanceJson from '../../data/balance.json';
import marketsJson from '../../data/markets.json';
import lendersJson from '../../data/lenders.json';
import eventsJson from '../../data/events.json';
import skilltreeJson from '../../data/skilltree.json';

export interface MarketDef {
  id: string;
  name: string;
  startPrice: number;
  decimals: number;
  tradable: boolean;
  index?: boolean;
  /** 실제 시장이 없는 종목(FLY): 값은 시각만의 함수(feed/fly.ts) */
  synthetic?: boolean;
  /** 좁은 자리(거래소 종목 칸)에 쓰는 짧은 이름 */
  short?: string;
  color: string;
}
export interface LenderDef {
  id: string;
  name: string;
  npc: string;
  rate: number;
  maxOverdue: number;
  /** 한도: 집이 없는 자리(첫 칸)만 쓴다 */
  limitByHouse?: number[];
  borrowUnit?: number;
  stampUnit: number;
  upfront: number;
  lines: Record<string, string>;
}
export interface EventDef {
  id: string;
  weight: number;
  text: string;
  announceBefore?: number;
  cooldownSettlements?: number;
  notDuringFeeEvent?: boolean;
  /** settlements = 효과가 가는 정산 수(금리 인상 장면의 「그다음 N번」도 이 값) */
  effect: { type: 'rateMultiplier'; value: number; settlements: number };
}

/** 영구 스킬트리 노드(거래 한 갈래, data/skilltree.json) */
export interface SkillNodeDef {
  id: string;
  path: 'R' | 'A' | 'B' | 'C';
  tier: number;
  name: string;
  desc: string;
  openCost: number;
  kind: 'binary' | 'scaled';
  cap?: number;
  maxLevel?: number;
  /** 이 중 하나만 있으면 된다 */
  requires: string[];
  /** 3단계의 짝(한 생에 하나만 켜진다) */
  pair?: string;
  /** 켜고 끄는 노드의 숫자 꼬리(U-39 ⑨): Lv1 에서 도구가 켜지고, 레벨이 오르면 이 숫자가 상한(cap)에 다가간다 */
  tail?: { cap: number; text: string };
}

export const balance = balanceJson as any;
export const marketDefs = marketsJson.markets as MarketDef[];
export const simFeedCfg = marketsJson.simFeed as any;
export const replayMap = marketsJson.replayMap as any;
/** 정산 봉: 남기는 봉 수, 서버 hello 의 평소 값이 없을 때 쓰는 평소 값, 진입이 최근 고가·저가에 가까운가를 보는 폭(%) */
export const barsCfg = marketsJson.bars as { barsKept: number; defaultAvg: Record<string, { vol180: number; range180: number; range300s: number }>; entryNearHighLowPct: number };
export const defaultMarketAvg = barsCfg.defaultAvg;
export const lenderDefs = lendersJson.lenders as unknown as LenderDef[];
export const lendersMeta = lendersJson as any;
export const eventDefs = eventsJson.events as unknown as EventDef[];
export const eventsMeta = eventsJson as any;
export const skillMeta = skilltreeJson as any;
export const skillNodes = skilltreeJson.nodes as unknown as SkillNodeDef[];

export const marketById = Object.fromEntries(marketDefs.map((m) => [m.id, m])) as Record<string, MarketDef>;
export const lenderById = Object.fromEntries(lenderDefs.map((l) => [l.id, l])) as Record<string, LenderDef>;
export const eventById = Object.fromEntries(eventDefs.map((e) => [e.id, e])) as Record<string, EventDef>;
export const skillById = Object.fromEntries(skillNodes.map((n) => [n.id, n])) as Record<string, SkillNodeDef>;

export const MARKET_IDS = marketDefs.map((m) => m.id);
export const LENDER_IDS = ['bank', 'capital', 'shark1', 'shark2'] as const;
/** 빚이 있는 돈줄(라이트의 빚은 돈줄 빚뿐이다) */
export const DEBT_IDS = LENDER_IDS;
