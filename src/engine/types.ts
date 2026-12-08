// 선물의 숲 엔진 타입 (GDD_v2 5.1). 이 폴더는 React/DOM/네트워크/시계를 쓰지 않는다.
import type { TradeFinish, TradeTrace } from './tradeReplay';

export type LenderId = 'bank' | 'capital' | 'shark1' | 'shark2';
export type DebtId = LenderId | 'tax';
export type PayId = DebtId | 'upkeep';
export type CoinId = 'DTC' | 'BTH' | 'SMS' | 'MDT';
export type MarketId = CoinId | 'JQQ';
export type Dir = 1 | -1;
export type Branch = 'forced' | 'simple' | 'limited' | 'renounce' | 'gift';
export type MarketStatus = 'open' | 'delayed' | 'halted';
export type DayTime = 0 | 1 | 2 | 3; // 아침 낮 저녁 밤

export interface EventLogItem {
  kind: string;
  at: { tick: number; settleNo: number; time: DayTime };
  text: string;
  amount?: number;
}

export interface Notice {
  id: string;
  kind: 'wire' | 'settle' | 'warn' | 'bubble' | 'info';
  text: string;
  tick: number;
}

export interface DebtState {
  principal: number;
  inherited: number; // 승계 빚(원금 중 물려받은 몫). 통계 `inheritedDebt.*`
  overdue: number;
  graceLeft: number; // 남은 이자 유예 정산 수
  rateCap?: number | null; // 승계 몫(inherited)에만 적용되는 금리 상한(단순승인 4%)
  /** 원금 가운데 따로 정한 금리가 붙는 몫(U-31: 오소리 대부의 두 번째 대출부터). 갚을 때는 이 몫부터 줄어든다 */
  tranches?: { amount: number; rate: number }[];
}

export interface FriendState {
  trust: number;
  debt: number;
  broken: boolean;
  dueAt: number | null; // 갚기로 한 날(run.settleNo 기준)
  everBorrowed: boolean;
  maxedOut: boolean;
}

export interface CoinWheelState {
  on: boolean;
  autoSell: boolean;
  tagBy: LenderId | 'tax' | null;
  /** 알바 햄스터가 이 쳇바퀴를 돌린다(U-30). 없으면 주인공이 탭할 때만 돈다 */
  staffed?: boolean;
}

export interface EquipmentUnit {
  uid: string;
  tier: string;
  coin: CoinId;
  on: boolean;
  cost: number; // 낸 값(구매가). 평가·공매·가압류 계산의 기준
  tagBy: LenderId | 'tax' | null;
  boughtWithLoan: boolean;
  inheritedSign: boolean;
  boughtTick: number;
  /** 알바가 붙어 있다(일당이 있는 설비만 뜻이 있다, U-30) */
  staffed?: boolean;
}

export interface UpgradeState {
  body: Record<string, number>;
  run: Record<string, number>;
  coinWheel: Record<string, Record<string, number>>; // 종목 id -> { oil, spokes, power }
  tier: Record<string, number>; // 설비 단계 id -> 단계
}

export interface Position {
  trace?: TradeTrace;
  market: string;
  kind: 'perp'; // 2단계(옵션)에서 'option' 이 붙는다
  /** 튜토리얼 판이면 true(RunState.tutTrade 가 켜진 동안 연 판). 거래 기록의 tut 표시와 맞는다 */
  tut?: boolean;
  dir: Dir;
  lev: number;
  margin: number; // 지금 증거금(펀딩비 차감 후)
  margin0: number; // 넣은 증거금 합
  notional: number;
  entry: number;
  openTick: number;
  /** 같은 틱에 다시 연 판을 가르는 이번 생 진입 번호. 예전 저장에는 없다. */
  openNo?: number;
  openSettle: number;
  slRoe: number | null; // %
  tpRoe: number | null; // %
  adds: number;
  marginPct: number; // 진입 때 현금 대비 증거금(%)
  feesPaid: number;
  fundingPaid: number;
  peakRoe: number; // %
  roeLowSec: number; // ROE -80% 아래에 머문 초
  marginCalled: boolean;
  fundedBy: string | null;
  tipSource: string | null;
  tipAgree: number;
  entryAtHigh: boolean;
  entryAtLow: boolean;
  fadedWire: boolean;
  newsAfterEntry: 'up' | 'down' | null;
  closeReserved: boolean; // 시장 지연 중 예약된 정리
  reservedStops: { sl: number | null; tp: number | null } | null;
  revenge: { dir: 'same' | 'opposite'; within: number } | null; // 청산 뒤 다시 들어간 포지션
  /** 들어갈 때의 수수료율(스킬트리 할인·보험료 포함). 없으면 기본 수수료율 */
  feeRate?: number;
  /** 무료 거래(첫 10거래 무료, 2026-12-08)로 연 판: 들어갈 때도 나올 때도 거래소 수수료가 없고 추가 진입도 무료다(반 익절을 한 뒤의 추가 진입 몫만 낸다). 예전 저장에는 없다(그때 무료로 연 판은 feeRate 0 으로 같은 대접을 받는다) */
  feeFree?: boolean;
  /** 기사회생 판정(재미 확장 4번): 들고 있는 동안 청산가 쪽으로 가장 멀리 간 정도(0 = 진입가, 1 = 청산가. futuresMath.ts dangerOf) */
  maxDanger?: number;
  /** 들고 있는 동안 청산가까지 가장 가까웠던 거리(그때 값의 %) */
  minLiqDistPct?: number;
  /** 마진콜 전화(B2)를 이미 받았다 */
  called?: boolean;
  /** 진입 뒤에 증거금만 더 넣은 돈(물타기 B3b · 마진콜 전화 B2). 물타기의 꼬리(청산 때 일부 환급)가 읽는다 */
  marginAdded?: number;
  /** 리딩방 픽이 살아 있는 동안 그 종목에 들어간 판(재미 확장 1번, engine/leadroom.ts): follow = 픽과 같은 쪽, fade = 반대쪽. vip = 원금 보장 각서가 붙었다(fee = 그 특약의 가입비) */
  leadroom?: { id: number; mode: 'follow' | 'fade'; vip: boolean; fee: number };
  /** 한 번 버티기(B1, U-47): 이미 한 번 버텼다 · 오소리가 대신 넣어 준 돈(정리할 때 먼저 돌려준다) */
  held?: boolean;
  buf?: number;
  /** 고비 보상(나무 R, U-50): 이 포지션이 보상을 받은 가장 높은 고비(ROE %) */
  popBest?: number;
  /** 따라가는 손절(나무 C1, U-50): 손절이 한 번이라도 따라 올라왔다 */
  trailed?: boolean;
  /** 반 익절(나무 A1, U-51): 나눠 닫은 몫마다 그때의 증거금(넣은 돈) · 손익 · 틱 */
  halfs?: { margin: number; pnl: number; tick: number }[];
}

/** 끝난 마지막 포지션(손실이면 우선)의 기록. 엔딩 조건 `lev`·`dir`... 이 읽는다. */
export interface LastPos {
  market: string;
  dir: Dir;
  lev: number;
  margin0: number;
  marginPct: number;
  holdSettles: number;
  holdTicks: number;
  sl: 'none' | 'set';
  tp: 'none' | 'set';
  tpRoe: number | null;
  adds: number;
  viaJump: boolean;
  viaFunding: boolean;
  fundedBy: string | null;
  tipSource: string | null;
  tipWasRight: boolean;
  tipAgree: number;
  revenge: { dir: 'same' | 'opposite'; within: number } | null;
  entryAtHigh: boolean;
  entryAtLow: boolean;
  fadedWire: boolean;
  newsAfterEntry: 'up' | 'down' | null;
  maxRoe: number;
  roeLowMin: number;
  fundingPaid: number;
  pnl: number; // 실현 손익(수수료 포함, 청산이면 -증거금)
  ended: 'liq' | 'sl' | 'tp' | 'close';
  settleNo: number;
  tick: number;
}

export interface TipRecord {
  id: string;
  source: string;
  market: string;
  dir: 0 | 1 | -1;
  tick: number;
  settleNo: number;
  base: number; // 말한 때의 가격
  counted: boolean;
  fact: boolean;
  result: 'hit' | 'miss' | null;
}

export interface SettleBar {
  n: number;
  o: number;
  h: number;
  l: number;
  c: number;
  vol: number; // 평소 = 1
  buy: number; // 매수 체결 비율
  jump: boolean;
}

export interface MarketAvg {
  vol180: number;
  range180: number;
  range300s: number;
}

export interface AwayEntry {
  tick: number;
  kind: string;
  text: string;
  amount?: number;
  market?: string;
}

export interface AwayReport {
  awayHours: number;
  awaySec: number;
  fromTick: number;
  toTick: number;
  economySettlements: number;
  openAtLeave: { market: string; dir: Dir; lev: number; margin: number }[];
  entries: AwayEntry[];
  bankrupt: boolean;
  settlementSummary: { mined: number; power: number; interest: number };
}

export interface ActiveEffect {
  id: string;
  type: 'rateMultiplier' | 'appraisalMultiplier';
  multiplier: number;
  remaining: number; // 남은 정산 회차
}

export interface PendingEvent {
  id: string;
  startsIn: number; // 이 값이 0 이 되는 정산에서 효과가 시작
}

export interface OfferState {
  id: string; // offers.list 의 id
  from: number; // 생긴 정산 번호
  by: string;
}

export interface PromoLoan {
  amount: number;
  n: number; // 대출 뒤 지난 정산 수
}

export interface RecentBorrow {
  src: string;
  kind: 'lender' | 'friend';
  tick: number;
  counted: boolean;
}

export interface Bankruptcy {
  cause: string; // LIQ TIP SHARK BANK UPKEEP SEIZE FRIEND LEGACY
  lastLender: PayId | null;
  shortfall: number;
  tick: number;
  settleNo: number;
  immediate: boolean;
  offline: boolean;
}

export interface FamilyState {
  generation: number;
  han: number; // 영구 재화(legacyPoints). 표시 이름은 data/legacy.json
  hanSpent: number;
  tree: Record<string, number>;
  pending: { peakNetWorth: number; minedValue: number; endingPoints: number; simpleStreak: number };
  ledger: Record<string, { count: number; holders: { gen: number; name: string }[]; firstAt: number; scenes: EventLogItem[] }>;
  peakNetWorth: number;
  barehandPeak: number;
  tipBook: Record<string, { said: number; hit: number }>;
  heirlooms: Record<string, { level: number; pawnedTo: string | null; lostCount?: number }>;
  traits: string[]; // 최대 2 (기질 id)
  deepBlood: boolean;
  lenderRelations: Record<string, 'tie' | 'grudge' | null>;
  traces: string[];
  lineage: { gen: number; name: string; endedBy: string; branch: string; peak: number }[];
  stats: Record<string, number>;
  retireStreak: number;
  chainBroken: boolean;
  /** 황금 실물 도토코인: 영구 스킬트리(거래 한 갈래)의 재화. han 과 따로 센다 */
  gold: number;
  /** 지금까지 받은 황금 도토코인 합 */
  goldEarned: number;
  /** 스킬트리 노드 레벨(가진 것). 그 생에 켜진 것은 run.skill */
  skill: Record<string, number>;
  /** 길마다 3단계 둘 중 이번에 켤 것 */
  skillPick: Partial<Record<'A' | 'B' | 'C', string>>;
  /** 라이트 엔딩 도감(engine/liteEndings.ts): 엔딩 id → 본 횟수, 처음 본 세대. 생과 저장을 넘어 남는다 */
  liteBook?: Record<string, { count: number; firstAt: number }>;
  /** 완납 영수증을 처음 받은 세대와 빚 없는 현금으로 찍은 최고 도장 단계 */
  liteClearGen?: number;
  liteSavings?: number;
  /** 라이트 나무의 재화 열매(U-62, engine/liteFruit.ts): 처음 보는 엔딩마다 1개. 황금 도토코인 대신 */
  fruit?: number;
  /** 지금까지 받은 열매 합 */
  fruitEarned?: number;
  /** 기사회생(재미 확장 4번): 청산가에 가장 가까이 갔다가 따고 나온 판. pct = 그 거리(%), roe = 수수료까지 넣은 수익률(%), at = 그 판을 닫은 세대. 생과 저장을 넘어 남는다 */
  bestSave?: { pct: number; market: string; lev: number; roe: number; at: number };
  /** 숲속 증권의 훈장(재미 확장 3번): 대주주로 앉아 본 종목, 받은 휴지조각 증서 수, 신문에 싣는 한 줄. 생과 저장을 넘어 남는다 */
  stockBadges?: { takeover: string[]; delistedCount: number; paperAd?: string };
}

export interface FuturesState {
  open: boolean;
  edu: number; // 본 사전교육 장 수
  mock: boolean; // 모의거래를 마쳤는가
  defaultLev: number;
  openedAtSettle: number | null;
  levCap: number;
  closedTrades: number;
  waiver: boolean;
}

export interface SettlementReport {
  settleNo: number;
  mined: number; // 캔 값(시가 도토리)
  power: number; // 전기세
  interest: number;
  living: number;
  tax: number;
  paid: number;
  unpaid: number;
  forcedSold: number;
  /** 낸 알바 일당 합과 일당을 못 받아 나간 알바 수(U-30) */
  wages: number;
  quit: number;
  /** 라이트의 소개(U-65): 이 정산에 못 낸 돈을 다음 돈줄이 빌려 대신 냈다. paid = 대신 낸 돈, signed = 그 돈줄 장부에 적힌 돈(선이자 포함) */
  refer?: { from: 'shark1' | 'capital'; to: 'capital' | 'shark2'; paid: number; signed: number; first: boolean }[];
  /** 이 정산의 생활비를 오소리 대부가 냈다(연속 청산 세 번째의 라면값, 재미 확장 4번). living 은 0 */
  livingWaived?: boolean;
}

export interface RunState {
  seed: number;
  rng: number;
  startTick: number;
  refPrice: Record<string, number>; // 세대 시작가(종목별, 고정)
  prices: Record<string, number>; // 지금 가격(틱마다 갱신, 런타임에서 들어옴)
  marketStatus: MarketStatus;
  branch: Branch;
  tick: number;
  settleIn: number;
  settleNo: number;
  cash: number;
  cashLocked: 0;
  wallet: Record<string, { qty: number; locked: 0 }>;
  walletTagBy: LenderId | 'tax' | null;
  walletPeakValue: number;
  coinWheels: Record<string, CoinWheelState>; // 키 = 종목 id (DTC ...)
  equipment: EquipmentUnit[];
  upgrades: UpgradeState;
  riding: CoinId | null;
  /** 캐는 즉시 팔 때 1도토리에 못 미친 나머지(다음 판매에 얹는다) */
  sellFrac: number;
  minedValue: number; // 이번 세대 누적 채굴(세대 시작가 기준 도토리어치)
  futures: FuturesState;
  debts: Record<DebtId, DebtState>;
  taxDueIn: number | null;
  upkeepArrears: number;
  upkeepOverdue: number;
  friends: Record<string, FriendState>;
  house: number;
  positions: Record<string, Position>;
  recentFinishes?: Record<string, TradeFinish>;
  effects: ActiveEffect[];
  pendingEvents: PendingEvent[];
  offers: OfferState[];
  offerSeen: Record<string, number>; // 제안 id -> 마지막으로 나온 정산 번호(쿨다운)
  shark2Open: boolean;
  eventLog: EventLogItem[];
  tradeLog: unknown[];
  recentTips: TipRecord[];
  mkt: { cur: Record<string, SettleBar & { ticks: number }>; bars: Record<string, SettleBar[]>; avg: Record<string, MarketAvg>; avgFromServer: boolean };
  lastPos: LastPos | null;
  lastClose: { market: string; dir: Dir; settleNo: number; tick: number; liq: boolean } | null;
  tipCooldown: Record<string, number>;
  reserved: { kind: 'close'; market: string }[];
  view: { tab: 'village' | 'trade' };
  report: AwayEntry[] | null;
  recentBorrows: RecentBorrow[];
  stats: Record<string, any>;
  peakNetWorth: number;
  lastSeenTick: number;
  over: boolean;
  // 엔진 내부 상태
  uidSeq: number;
  tapsThisTick: number;
  garnishAcc: Record<string, number>; // 가압류로 모은 소수(채권처별)
  rolloverPending: Record<string, boolean>;
  waivePending: Record<string, boolean>;
  promos: Record<string, PromoLoan[]>;
  subsidyUsed: boolean;
  surplusAnnounced: boolean;
  firstWheelHintShown: boolean;
  notices: Notice[];
  bankruptcy: Bankruptcy | null;
  lastSettlement: SettlementReport | null;
  /** 이번 생에 켜진 스킬트리 노드 레벨(생이 시작될 때 가문 값에서 뜬다. 그 생에 산 노드는 다음 생부터) */
  skill: Record<string, number>;
  /** 마진콜 전화(B2)가 걸려 온 포지션. 받거나 포지션이 닫히면 null */
  marginCall: { market: string; tick: number } | null;
  /** 하루 손실 한도(C3b). null = 없음 */
  dayLossLimit: number | null;
  /** 첫 생의 튜토리얼 동안: 정산 간격이 balance.settlement.introSec(U-47). 끝나면 false(pace.ts endIntro) */
  intro?: boolean;
  /** 튜토리얼 판(길잡이, 짜 둔 시세)을 여는 동안 true. 여기서 연 판은 tut 표시를 달고 거래액과 승급 셈에서 빠진다(frxRank.ts). 화면이 켜고 끈다(tutTrade.ts) */
  tutTrade?: boolean;
  /** FRX 회원 등급(U-56 ③, 사용자 결정): 새싹 0, 단골 1 … 등급마다 수수료가 조금 준다(skilltree.ts baseFeeRate). 화면이 도장으로 셈해 넣는다(setFeeTier) */
  feeTier?: number;
  /** 라이트 모드의 생(engine/lite.ts): 쳇바퀴가 없어도 시세와 주문 칸이 열린다(selectors stage) */
  lite?: boolean;
  lastLiteGift?: { k: number; receipt: LiteReward | null; savings: number[] };
  /** 연승(재미 확장 4번): 수수료를 내고도 딴 판이 이어진 수. 길잡이 판은 세지 않는다. 진 판(청산 포함)이 끊는다. stats.winStreak(길잡이 판도 세는 엔딩 조건용)과 다르다 */
  winStreak?: number;
  /** 연속 청산(4번): 강제 청산이 이어진 수. 딴 판이 끊고, 그냥 진 판은 끊지 않는다. stats.liqStreak(어떤 정리든 끊는 엔딩 조건용)과 다르다 */
  liqStreak?: number;
  /** 연속 청산 세 번째에 오소리 대부가 라면값을 냈다: 다음 정산 한 번은 생활비가 없다(selectors.ts livingDue, settlement.ts 가 끈다) */
  livingWaiveNext?: boolean;
  /** 이번 생의 사정(재미 확장 2번, engine/liteTraits.ts): 라이트의 둘째 생부터 환생 때 고른 카드. 없으면 평범한 생 */
  traitId?: string;
  /** 고르라고 내민 카드 세 장(고르면 지운다). 껐다 켜도 같은 세 장이다 */
  traitOffer?: string[];
  /** 다음 정산 한 번의 생활비에 곱한다(단타 중독: 한 판을 1분 넘게 들었다). settlement.ts 가 지운다 */
  livingMulNext?: number;
  /** 폰 문자함(재미 확장 3단계, engine/inbox.ts): 와 있는 돌발 딜 한 통, 지난 딜, 딜이 건 이자 배수와 내기. 없던 옛 저장은 처음 쓸 때 만든다 */
  inbox?: InboxState;
  /** 돈줄마다 영영 반납한 한도(돌발 딜 「목돈 정리」). selectors.ts lenderLimit 이 뺀다 */
  lenderLimitCut?: Partial<Record<LenderId, number>>;
  /** 잠깐 묶인 배율 상한(돌발 딜 「얌전히 살기」): 정산이 settlesLeft 번 지나면 풀린다 */
  levCapOverride?: { cap: number; settlesLeft: number };
  /** 이 틱 전까지 여는 판은 거래소 수수료가 없다(돌발 딜 「번개 해피아워」) */
  feeFreeUntilTick?: number;
  /** 불법 VIP 리딩방(재미 확장 1번, engine/leadroom.ts). 초대받기 전에는 없다 */
  leadroom?: LeadRoomState;
  /** 숲속 증권(재미 확장 3번, engine/stocks.ts): 주식 값, 가진 주식, 번 돈. 첫 정산에 생긴다. 생의 재산이라 다음 생에는 없다 */
  stocks?: StockRunState;
}

/** 숲속 증권의 종목 하나의 시세 */
export interface StockQuote {
  px: number;
  /** 지난 값들(오래된 것부터, 맨 끝이 지금 값) */
  hist: number[];
  /** 상장폐지: 다시 상장할 때까지 남은 정산(있는 동안 거래가 멈춘다) */
  out?: number;
  /** 다시 상장한 횟수(1 이면 「2호」) */
  gen?: number;
}
/** 가진 주식 */
export interface StockHolding {
  qty: number;
  /** 산 값의 합 */
  cost: number;
  /** 지난 정산 뒤에 산 수량: 다음 정산부터 배당과 지분으로 친다 */
  fresh?: number;
  /** 다 팔지 않고 버틴 정산 수(잣나무 소비재의 배당 성장) */
  held?: number;
}
export interface StockNews { n: number; id: string; kind: string; settleNo: number; x?: number }
export interface StockRunState {
  /** 주식만의 난수(판의 난수 run.rng 는 돌리지 않는다) */
  rng: number;
  q: Record<string, StockQuote>;
  own: Record<string, StockHolding>;
  /** 팔아서(급매, 상장폐지 포함) 번 돈의 합 */
  realizedPnl: number;
  /** 받은 배당과 수수료 환급의 합 */
  dividendsTotal: number;
  /** 지난 정산에 들어온 배당과 환급 */
  lastDiv?: number;
  /** 거래소 주식을 든 동안 이번 정산 주기에 낸 선물 수수료(환급 셈) */
  feeAcc?: number;
  /** 소식이 배당에 곱하는 값과 남은 정산(도토리 리츠의 호황, 공실) */
  mood?: { id: string; kind: string; mul: number; left: number };
  news: StockNews[];
  newsSeq: number;
}

/** 리딩방의 픽 하나 */
export interface LeadPick {
  id: number;
  market: string;
  dir: Dir;
  lev: number;
  /** 올라온 틱, 사라지는 틱 */
  at: number;
  until: number;
  /** VIP 특약의 픽(fee = 그 특약의 가입비) */
  vip?: boolean;
  fee?: number;
  /** 이 픽으로 연 판이 있다(한 픽에 한 판) */
  used?: boolean;
}
/** 대화방의 한 줄. who = weasel, bot1~3, sys(공지). d = 그 틱 안에서 늦게 뜨는 ms(바람잡이가 조금씩 늦게 친다). hl = 한 줄 알림으로도 띄울 줄 */
export interface LeadLine { n: number; who: string; text: string; tick: number; d?: number; pick?: number; hl?: boolean }
/** 리딩방의 상태. 방에서 쫓겨났거나(banUntil) 방이 터졌거나(blownUntil) 대표가 삐진(sulkUntil) 동안에는 픽이 없다(값은 풀리는 정산 번호) */
export interface LeadRoomState {
  /** 픽과 대사를 뽑는 난수(판의 난수 run.rng 와 따로 돈다) */
  rng: number;
  /** 초대받은 틱 */
  at: number;
  /** 방의 기수(방이 터지면 2기, 3기) */
  gen: number;
  /** 어디까지 읽었나(줄 번호). 그 뒤의 줄이 안 읽은 줄이다 */
  readTo?: number;
  /** 픽 번호, 줄 번호 */
  seq: number;
  lineSeq: number;
  /** 다음 무료 픽이 올라올 틱 */
  nextPickAt: number;
  pick?: LeadPick | null;
  /** 픽의 방향을 정하려고 lookbackSec 마다 적어 두는 값(최근 둘) */
  snaps?: { t: number; p: Record<string, number> }[];
  log: LeadLine[];
  /** 이 생에 반대로 타서 딴 수 */
  fadeWins?: number;
  sulkUntil?: number;
  banUntil?: number;
  blownUntil?: number;
  /** 특약을 다시 권하는 정산 번호. vipTempt = 방금 청산당했다(쉬는 정산과 상관없이 권한다) */
  vipAt?: number;
  vipTempt?: boolean;
  /** 이 생에 산 특약 수 */
  vipUsed?: number;
  /** 우수 회원(성공 보수를 냈다): 다음 가입비가 싸다 */
  member?: boolean;
  /** 성공 보수 청구서(at = 받은 정산 번호, nag = 재촉한 정산 수) */
  bill?: { amount: number; at: number; nag?: number } | null;
  /** 환불을 요청할 수 있는 각서(margin = 잃은 증거금, fee = 가입비) */
  claim?: { margin: number; fee: number; at: number } | null;
}

/** 와 있는 돌발 딜 한 통 */
export interface InboxDeal {
  id: string;
  /** 온 틱, 사라지는 틱 */
  at: number;
  until: number;
  /** 그 문자의 돈(갚을 돈, 빼 줄 돈, 수고비, 지워 줄 빚). 돈이 없는 딜은 0 */
  x: number;
  /** 보낸 이를 바꿔 적을 때(까마귀를 만나기 전의 「모르는 번호」) */
  from?: string;
  /** 문자함을 열어 읽었다(빨간 점이 꺼진다) */
  read?: boolean;
}
/** 폰 문자함의 상태(engine/inbox.ts). 모든 칸이 없어도 된다 */
export interface InboxState {
  /** 딜을 뽑는 난수(판의 난수 run.rng 와 따로 돈다) */
  rng: number;
  deal?: InboxDeal | null;
  /** 딜마다 마지막으로 끝난(받았든 거절했든 놓쳤든) 정산 번호 */
  seen?: Record<string, number>;
  /** 마지막 문자가 끝난 정산 번호 */
  lastEnd?: number;
  /** 딜이 건 이자 배수: 그 돈줄(all = 모든 돈줄)의 이자에 mul 을 곱한다. 정산이 left 번 지나면 사라진다 */
  rates?: { lender: DebtId | 'all'; mul: number; left: number; by: string }[];
  /** 걸어 둔 내기(한 판 내기): 받은 뒤 처음 여는 판(openNo)이 내기 판이다 */
  bet?: { x: number; openNo?: number } | null;
  /** 지난 딜(최근 12개): 받음, 거절, 놓침, 내기의 끝 */
  log?: { id: string; result: 'yes' | 'no' | 'expired' | 'win' | 'lose'; x: number; tick: number; settleNo: number }[];
}

/** 라이트 엔딩 하나가 준 것(engine/liteFruit.ts) */
export interface LiteReward {
  /** 받은 열매 합(새 엔딩 + 도감 보상, 공짜 가지가 다 자란 노드면 그 몫) */
  fruit: number;
  /** 새로 도감에 적힌 엔딩 수(이번 카드, 도감 완성 포함) */
  newCount: number;
  gift: { node: string; name: string; kind: 'open' | 'level' | 'fruit'; level: number; line: string } | null;
  milestone: { at: number; fruit: number; name: string; text: string } | null;
  /** 배드 엔딩 본 수(이번 포함), 다음 보상(없으면 null) */
  seen: number;
  next: { at: number; left: number; text: string } | null;
}

export interface PendingEnding {
  id: string; // END-xxx
  cause: string;
  isNew: boolean;
  via: 'normal' | 'repeat';
  nth: number; // 이 엔딩을 얻은 횟수(이번 포함)
  title: string;
  line: string; // {laborTaps} 등을 채운 대사
  lastThree: EventLogItem[];
  nearMisses: { id: string; hint: string; missing: string }[]; // 한 끗 차이(최대 2)
  nextGen: { trait: string | null; trace: string; heirloom: string | null };
  collected: number; // 장부에 모은 수(이번 포함)
  peakNetWorth: number;
  settleNo: number;
  offline: boolean;
  awayHours: number | null;
  snapshot: Record<string, any>;
  /** 라이트 엔딩(engine/liteEndings.ts): 글 줄, 모은 수와 전체, 고를 때 본 꼬리표 */
  lite?: { lines: string[]; total: number; tags: string[]; death: boolean;
    /** 이 엔딩이 준 것(U-62): 열매, 공짜 가지, 도감 보상. 다시 본 엔딩은 열매 0 */
    reward?: LiteReward;
    /** 특별한 결말(완납 영수증 LX01, 도감 완성 LX02)이면 도장 글 */
    stamp?: string;
  };
}

export interface Settings {
  name: string;
  priceColors: 'kr' | 'intl';
  prologueSeen: boolean;
  guides: Record<string, boolean>;
}

/** 세대가 끝난 뒤 엔딩 카드 -> 재산 명세서 -> 가문 특성 트리 -> 다음 세대 시작. 저장되므로 어디서 꺼도 이어진다(AC-v2-148). */
export interface HanCalc {
  peak: number; mined: number; endingPoints: number; peakTerm: number; minedTerm: number; score: number;
  ledgerMul: number; repeatMul: number; crestMul: number; branchMul: number; award: number;
}
export interface Estate {
  kind: 'bankrupt' | 'retire';
  step: 'card' | 'statement' | 'tree';
  chosen: Branch | null;
  award: number;
  calc: HanCalc | null;
  maxim: string | null;
  simpleStreakBefore: number;
  cause: string;
  surplus: number; // 상속 개시 때 경매 잉여금(한정승인 현금)
  /** 이 생이 받은 황금 실물 도토코인(스킬트리 재화). 한 번만 준다 */
  gold?: number;
}

export interface GameState {
  version: 2;
  savedAt: number;
  deviceId: string;
  family: FamilyState;
  run: RunState;
  settings: Settings;
  pendingEnding: PendingEnding | null;
  estate: Estate | null;
}

/** 행동의 결과. s 는 항상 새 상태(실패하면 원래 상태 그대로). */
export interface R {
  s: GameState;
  ok: boolean;
  code?: string;
  msg?: string;
  paid?: number;
  cleared?: boolean;
  amount?: number;
}

/** 내부용: 제자리 수정 함수의 결과. */
export interface Res {
  ok: boolean;
  code?: string;
  msg?: string;
  paid?: number;
  cleared?: boolean;
  amount?: number;
}
