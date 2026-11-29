// 시제품 화면 상태(저장하지 않음). 게임 상태(엔진)는 store/gameStore 가 가진다.
import { create } from 'zustand';
import type { CardData } from './shareCard';
import { tipSeen, type HlKey } from './guide';
import { loadPanel, savePanel } from './home';
import type { AwayCard } from './away';
import type { WinTier } from './tension';
import type { Board } from './quests';
import type { RivalEvent, RivalState } from './rivals';

/** 이긴 판이 터지는 화면(U-48 → U-49: 어느 탭에서든). market = 닫힌 종목 */
export interface Burst { k: number; tier: WinTier; pnl: number; margin: number; streak: number; lev: number; market: string; dir: 1 | -1; name: string; how: 'tp' | 'close' | 'sl'; /** 이번 생 가장 크게 딴 판(U-51) */ record?: boolean; /** 이 판으로 오른 FRX 회원 등급(U-51) */ rankUp?: string }
/** 들고 있는 동안의 고비 팝(+50%, 두 배!, 살았다! …): 어느 탭에서든 뜬다(U-49) */
export interface Pop { k: number; text: string; cls: string; market: string; /** 둘째 줄(나무가 한 일, U-50: 고비 보상 +n, 따라가는 손절) */ sub?: string }
/** 나무가 방금 판에 한 일(U-50): 거래소 머리의 「나무」 칩이 반짝이고 한 줄이 잠깐 뜬다 */
export interface TreePing { k: number; id: string; text: string }
/** 한 번 버티기(나무 B1)가 잡은 순간(U-50): 화면 가득 금빛 숨 */
export interface Wind { k: number; market: string; amount: number; name: string }

/** 탭 셋(U-29·U-30): 지도 · 집(가운데) · 거래소. 'phone' 은 거래소 탭의 내부 이름(중고폰 속 FRX 앱). */
export type Tab = 'lot' | 'phone' | 'map' | 'stock';
export interface Collector { interest: number; fill: number; overdue: boolean; at: number }

/** 컷인에 나오는 사람(§7.7). hero = 주인공 속마음, sms = 폰 문자, note = 지문 */
/** raccoon = 숲속 캐피탈 창구 너구리, viper = 뒷골목 독사 대부, owl = 숲속중앙조합 부엉이 지점장, news = 도토리일보 속보(소리 없음) */
export type Who = 'collector' | 'boss' | 'weasel' | 'hero' | 'sms' | 'note' | 'raccoon' | 'viper' | 'owl' | 'news' | 'snake';
/** tip = 튜토리얼 설명 줄의 이름(guide.ts, 평생 한 번만 나온다). hl = 그 줄이 비추는 화면 조각 */
/** textOf = 줄이 뜰 때 읽는 글(현금처럼 장면이 대기열에 있는 동안 바뀌는 숫자는 뜰 때 다시 셈한다). 없으면 text */
export interface Line { who: Who; text: string; mood?: 'smile' | 'flat'; tip?: string; hl?: HlKey; textOf?: () => string }
/** subOf = 고르는 단추의 둘째 줄을 그릴 때 읽는다(선택지가 떠 있는 동안 바뀌는 숫자). 없으면 sub */
export interface Choice { id: string; label: string; sub?: string; subOf?: () => string; primary?: boolean; run: () => void }
/** 컷인 한 장면: 줄을 탭으로 넘긴다. settle 이 있으면 정산 합계를 같이 보여 준다. unlock 은 끝날 때 열리는 탭. */
export interface Scene {
  id: string;
  lines: Line[];
  settle?: { net: number; interest: number; win: boolean; no: number; /** 이번 정산에 나간 것(U-46: 일당이 언제 나가는지 보이게) */ other?: number; living?: number; wages?: number; hamsters?: number; mined?: number };
  unlock?: Tab;
  /** 한 줄짜리 정산 컷인은 가만두면 사라진다(ms) */
  auto?: number;
  /** 마지막 줄에서 고르는 단추(있으면 탭으로 닫히지 않는다) */
  choices?: Choice[];
  /** 장면이 끝난 뒤 한 번(같은 생에 다시 나올 수 있는 장면은 again) */
  onEnd?: () => void;
  again?: boolean;
  /** 떠 있는 동안 게임 시계를 멈춘다(설명 줄이 든 장면은 저절로 켜진다) */
  hold?: boolean;
  /** 설명 줄이 들어 있다(건너뛰기 단추가 붙는다). pushScene 이 채운다 */
  guide?: boolean;
  /** 청산 임박 경고 장면(마진콜). 청산 임박 게이트가 켜져 있어도 뜨고, 카드는 화면 위에 올라 거래 단추를 가리지 않는다 */
  warn?: boolean;
}

/** 이번 생에서 이미 지나간 이야기 사건(다음 생에서는 다시 나오지 않는 것들) */
export const KNOWN_AFTER_FIRST_LIFE = ['firstWin', 'firstLoss', 'sms', 'repay', 'hamsterHint', 'capitalSms'];

interface P {
  tab: Tab;
  visited: Partial<Record<Tab, boolean>>;
  everUnlocked: Partial<Record<Tab, boolean>>;
  goalIdx: number;
  everOpened: boolean;
  scenes: Scene[];
  seen: Record<string, boolean>;
  cutCount: number;
  negSettles: number;
  toast: string | null;
  /** 알림이 새로 뜰 때마다 1 씩(같은 글이 장면 뒤에 다시 떠도 거래소 말 자리가 다시 보이게, U-52) */
  toastK: number;
  /** 지금 알림이 꼭 읽혀야 하는 것(승급 등): 거래소 말 자리에서도 제 시간만큼 둔다 */
  toastKeep: boolean;
  collector: Collector | null;
  tapping: boolean;
  wallet: boolean;
  gen: number;
  profit: CardData | null;
  wins: number;
  closes: number;
  /** 잇따라 딴·잃은·본전치기한 거래 수, 이번 생에 낸 수수료, 잇따른 적자 정산 수(react.ts 가 읽는다) */
  winStreak: number; lossStreak: number; tinyStreak: number; feesLife: number; negRun: number;
  /** 이번 생에 빌린 뒤 이자를 못 낸 정산 수 */
  odSeen: number;
  /** 프롤로그가 떠 있는 동안에는 게임 시계와 이야기 사건을 멈춘다 */
  prologue: boolean;
  /** 추심원이 이자를 걷으러 왔는데 낼 돈이 없다: 그가 문 앞에서 기다리는 동안 시계가 멈춘다(사무소에서 빌리거나, 돌려보내 연체로 적히거나) */
  waiting: boolean;
  /** 이번 생에 오소리 사무소에서 처음 빌렸다(중고폰·거래소를 받았다) */
  loanTaken: boolean;
  /** 추심원을 돌려보낸 정산 번호(같은 정산에 다시 묻지 않는다) */
  sentAwayAt: number;
  /** 튜토리얼 거래(U-31): none = 아직, await = 거래소에서 롱/숏을 고르길 기다림, run = 짜 둔 시세가 가는 중, lost = 청산됨(더 빌리기 전), notice = '지금부터 실제 시세' 알림, done */
  tutorial: 'none' | 'await' | 'run' | 'lost' | 'notice' | 'done';
  /** 지도에서 강조할 장소 */
  mapFocus: string | null;
  /** 집 아래 판(쳇바퀴 자리 칸)을 펴 두었는가(U-34). 마지막 상태를 기억한다(home.ts PANEL_KEY) */
  panelOpen: boolean;
  /** 더 놓은 쳇바퀴가 앉은 바닥 자리(uid → 자리 1~5). 칸을 눌러 놓은 자리를 기억한다. 적히지 않은 쳇바퀴는 빈 자리 번호순 */
  slotOf: Record<string, number>;
  /** 방금 누른 칸의 자리(세상에서 잠깐 밝힌다) */
  slotHi: number | null;
  /** 포지션을 들고 있는 동안 주인공이 속으로 하는 말(잠깐 떴다 사라진다, tension.ts holdBeat) */
  think: { text: string; k: number; /** 여러 종목을 들 때 어느 종목 얘기인지(말풍선 앞에 작은 로고, U-48) */ m?: string } | null;
  /** 판이 닫힌 순간의 숨(U-48): 이 시각(ms)까지는 장면(컷인)과 인증서 물음을 띄우지 않는다 — 결과 카드, 도장, 축하가 먼저 보이게 */
  beatUntil: number;
  /** 이긴 판이 터지는 화면(U-49: 집에서도) */
  burst: Burst | null;
  /** 고비 팝(U-49: 집에서도) */
  pops: Pop[];
  treePing: TreePing | null;
  wind: Wind | null;
  /** 첫 실전 한 판(U-50, 첫 생): 남은 시도(0 = 끝났다). 이긴 판이 터지면 끝 */
  firstTry: number;
  /** 라이트: 프롤로그 뒤 날다람쥐코인 길잡이(lite/flyTutSteps.ts). off = 안 돈다, run = 도는 중, done = 끝까지 봤다, skip = 건너뛰었다 */
  flyTut: 'off' | 'run' | 'done' | 'skip';
  /** 라이트: 도토코인·밤더리움·멍도토가 처음 열린 뒤 한 번 도는 길잡이(lite/coinTutSteps.ts). off = 안 돈다, run = 도는 중, done = 끝까지 봤다, skip = 건너뛰었다 */
  coinTut: 'off' | 'run' | 'done' | 'skip';
  /** FRX 회원 등급(U-65): 이번 생에 오른 가장 높은 등급(예탁금과 거래액으로, frxRank.ts) · 이번 생 가장 크게 딴 돈 · 방금 오른 등급(머리 칩이 튄다, why = 「거래액 1천만 돌파」) */
  frxBest: number; bestWin: number; rankUp: { k: number; r: number; name: string; why?: string } | null;
  /** 이번 생 가장 크게 딴 판의 기록(U-53: 집 벽의 액자) · 승급 축하를 보여 준 rankUp.k(폰을 열 때 한 번) */
  bestTrade: { pnl: number; market: string; lev: number; dir: 1 | -1; roe: number } | null; rankSeen: number;
  /** 엄마 이야기의 단서를 마지막으로 보여 준 정산 번호(한 번 들를 때 하나만) */
  clueAt: number;
  /** 자리를 비운 사이 보고서(돌아왔을 때 한 장, away.ts) */
  away: AwayCard | null;
  /** 도토리일보 시세면이 펴져 있다(daynote.ts) */
  dayNote: boolean;
  /** 이번 생에 거래가 벌어 온 돈(수수료 포함, 튜토리얼 거래는 빼고), 넣은 돈만큼 넘게 딴 판(ROE +100% 이상)의 수, 정산 때 낸 돈의 합(U-41: 집 판과 장부의 한 줄).
   *  claimWins 는 저장 칸 이름이라 그대로 둔다(11-28 결정: 세는 문턱만 ROE 로 바꿨다) */
  tradeLife: number; claimWins: number; paidLife: number;
  /** 방금 크게 땄다: 집이 잠깐 들썩인다(알바가 뛰고 쳇바퀴에 불이 켜진다). at = 그때(ms), amount = 딴 돈, roe = 그 판의 ROE(%, 11-28 결정) */
  cheer: { at: number; amount: number; roe: number } | null;
  /** 포지션을 든 채 쳇바퀴를 굴려 번 돈(U-42): rolledKey = 그 판의 열쇠(가장 먼저 연 포지션의 틱), rolled = 번 돈, rolledTaps = 굴린 횟수 */
  rolled: number; rolledKey: number | null; rolledTaps: number;
  /** 크게 연달아 딴 판(ROE +100% 이상), 잃은 판(−50% 이하) 수(본전치기 ±5% 는 끊지 않는다)와 그 합(U-42: 연달아 이긴, 진 판의 장면).
   *  저장 칸 이름(claim…)은 옛 저장과 맞추려고 그대로 둔다(11-28 결정: 문턱만 ROE 로 바꿨다) */
  claimWinRun: number; claimLossRun: number; claimRunSum: number;
  /** 아래 탭 하나를 잠깐 가리킨다(U-43: 알바가 쳇바퀴를 다 돌리면 주인공은 폰을 본다) */
  pointTab: Tab | null;
  /** 중고폰이 울렸다(U-43): 튜토리얼 거래를 걸 때까지 거래소 탭(폰의 앱)만 열 수 있다(지도 · 집의 할 일은 잠기고 정산 시계가 멈춘다) */
  forceTrade: boolean;
  /** 청산 임박 게이트(tension.ts nearGate)가 켜져 있다: 열린 판이 청산가 쪽으로 70% 넘게 갔다. 켜져 있는 동안 덜 급한 말 · 장면 · 만화 컷은 기다린다(watch.ts) */
  nearLiq: boolean;
  /** FRX 의뢰판(U-56): 걸린 의뢰 셋과 돌풍 특보. 튜토리얼이 끝나면 생긴다 */
  quests: Board | null;
  /** 방금 닫힌 판이 의뢰를 움직였다(결과 카드의 꼬리표) */
  questFx: { k: number; lines: string[]; done: boolean; market: string; tick: number } | null;
  /** 숲 단타방(U-56): 라이벌 넷의 장부와 판 · 방금 일어난 일(저장하지 않는다) */
  rivals: RivalState | null;
  rivalLog: RivalEvent[];
  /** 숲 게시판(의뢰 · 단타방 · 트로피 장)이 열려 있다 */
  forest: null | 'quest' | 'rival' | 'trophy' | 'rank';
  setPanel: (open: boolean) => void;
  setTab: (t: Tab) => void;
  patch: (p: Partial<P>) => void;
  pushScene: (s: Scene) => void;
  resetLife: (gen: number, first: boolean) => void;
}

const fresh = () => ({
  tab: 'lot' as Tab, goalIdx: 0, everOpened: false, scenes: [] as Scene[], cutCount: 0, negSettles: 0,
  toast: null, toastK: 0, toastKeep: false, collector: null, tapping: false, wallet: false, profit: null, wins: 0, closes: 0, mapFocus: null,
  winStreak: 0, lossStreak: 0, tinyStreak: 0, feesLife: 0, negRun: 0, odSeen: 0,
  waiting: false, loanTaken: false, sentAwayAt: -1, tutorial: 'none' as P['tutorial'],
  slotOf: {} as Record<string, number>, slotHi: null as number | null,
  think: null as P['think'], away: null as P['away'], clueAt: -1,
  dayNote: false, tradeLife: 0, claimWins: 0, paidLife: 0, cheer: null as P['cheer'],
  beatUntil: 0, burst: null as Burst | null, pops: [] as Pop[], treePing: null as TreePing | null, wind: null as Wind | null, firstTry: 3, flyTut: 'off' as P['flyTut'], coinTut: 'off' as P['coinTut'], frxBest: 0, bestWin: 0, rankUp: null as P['rankUp'], bestTrade: null as P['bestTrade'], rankSeen: 0,
  rolled: 0, rolledKey: null as number | null, rolledTaps: 0, claimWinRun: 0, claimLossRun: 0, claimRunSum: 0, pointTab: null as Tab | null, forceTrade: false, nearLiq: false,
  quests: null as Board | null, questFx: null as P['questFx'], rivals: null as RivalState | null, rivalLog: [] as RivalEvent[], forest: null as P['forest'],
});

export const useProto = create<P>((set) => ({
  ...fresh(), visited: { lot: true }, everUnlocked: { lot: true }, seen: {}, gen: 0, prologue: false, panelOpen: loadPanel(),
  setPanel: (open) => set((s) => { if (s.panelOpen === open) return s; savePanel(open); return { panelOpen: open }; }),
  setTab: (tab) => set((s) => ({ tab, visited: { ...s.visited, [tab]: true } })),
  patch: (p) => set(p as any),
  pushScene: (sc) => set((s) => {
    if ((!sc.again && s.seen[sc.id]) || s.scenes.some((x) => x.id === sc.id)) return s;
    // 이미 본 설명 줄은 뺀다. 설명 줄이 남은 장면은 읽는 동안 시계를 멈추고, 저절로 닫히지 않는다.
    const lines = sc.lines.filter((l) => !l.tip || !tipSeen(l.tip));
    if (!lines.length) return s;
    const guide = lines.some((l) => !!l.tip);
    return { scenes: [...s.scenes, { ...sc, lines, guide, hold: sc.hold ?? guide, auto: guide ? undefined : sc.auto }] };
  }),
  // 다음 생: 사무소 가는 길은 이미 안다(지도는 열린 채). 폰과 거래소는 다시 빌려야 받는다.
  resetLife: (gen, first) => set(first
    ? { ...fresh(), visited: { lot: true }, everUnlocked: { lot: true }, seen: {}, gen }
    : { ...fresh(), firstTry: 0, tutorial: 'done' as const, visited: { lot: true, map: true }, everUnlocked: { lot: true, map: true },
        seen: Object.fromEntries(KNOWN_AFTER_FIRST_LIFE.map((k) => [k, true])), gen }),
}));
