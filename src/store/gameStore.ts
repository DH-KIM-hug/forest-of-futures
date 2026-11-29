// 임시 디버그용 스토어(M7 전). 엔진은 순수라 여기서만 시계와 시세 출처를 붙인다.
// 시세 출처: 기본 게임 서버(ServerFeed). ?feed=sim|replay 면 서버 없이 SimFeed·ReplayFeed (개발용).
import { create } from 'zustand';
import { clone, createGame, step, stepMut } from '../engine/game';
import type { Action } from '../engine/actions';
import { SimFeed, SIM_FLY_EPOCH, simFly } from '../engine/feed/simFeed';
import { ReplayFeed, type Recording } from '../engine/feed/replayFeed';
import type { Tick } from '../engine/feed/types';
import type { AwayReport, GameState, Res } from '../engine/types';
import { loadGame, localStorageAdapter, saveGame } from '../engine/save';
import { pickFeedMode, serverUrl, type FeedMode } from '../net/feedMode';
import { min1Of } from '../net/protocol';
import { ServerFeed, type FeedStatus } from '../net/serverFeed';
import { attachServerFeed, type Session } from '../net/session';
import { HlDirectFeed } from '../net/hlDirect/feed';
import { attachHlFeed, type HlSession } from '../net/hlDirect/attach';
import { openSocket, postJson } from '../net/hlDirect/io';
import { prependHistory } from '../ui/priceHistory';
import { pushDayTick, setDayHistory } from '../ui/dayHistory';
import { simCatchUp, SIM_AWAY_CAP, type FeedMark } from '../ui/proto/protoSave';
import { awayClock, wireAwayClock } from '../net/awayClock';

const adapter = localStorageAdapter();
let lastSaved = 0;
export const persistFlag = { on: true };
const persist = (g: GameState) => {
  if (!persistFlag.on) return;
  void saveGame(adapter, g, Date.now());
  lastSaved = g.run.settleNo;
};

const hasWindow = typeof window !== 'undefined';

/** 시제품 저장에서 이어 가는 판(U-55, ui/proto/protoPersist.ts 가 채운다): 저장 시각, 시세 출처의 이어 붙일 값, 떠날 때의 살림 */
export interface ResumeHint { at: number; feed: FeedMark; purse: { cash: number; debt: number }; /** 연습 시세로 메웠다 */ simDone?: boolean }
export const resumeHint: { r: ResumeHint | null } = { r: null };
/** 연습 시세로 떠난 시간을 메운다(따라잡기 보고서는 net.away 로). 한 번만 */
function simResume(): void {
  const r = resumeHint.r;
  if (!r || r.simDone) return;
  r.simDone = true;
  const g = clone(useGame.getState().g);
  // 날다람쥐 시각: 저장 때의 기준이 있으면 그대로(떠난 사이를 메운 뒤 벽시계와 맞는다), 없으면 메운 뒤 지금에 닿게
  const n0 = r.feed.kind === 'sim' ? r.feed.n : simFeed.n;
  const ranSec = Math.floor(Math.max(0, Math.min((Date.now() - r.at) / 1000, SIM_AWAY_CAP)));
  const ep = r.feed.fly && r.feed.fly > 0 && (Date.now() - r.at) / 1000 <= SIM_AWAY_CAP ? r.feed.fly : Math.floor(Date.now() / 1000) - n0 - ranSec;
  simFeed.rebase(g.run.prices, r.feed.kind === 'sim' ? r.feed.n : undefined, ep);
  simFly.epoch = simFeed.flyEpoch;
  const away = simCatchUp(g, () => simFeed.next(), (Date.now() - r.at) / 1000);
  useGame.setState((s) => ({ g, net: away ? { ...s.net, away } : s.net }));
}
// 시제품(?proto=1)은 feed 값이 없으면 서버 없이 브라우저가 직접 받는 실시간 시세(hl)를 쓴다. &feed=sim 은 오프라인용 난수 시세.
const feedSearch = (): string => {
  const s = window.location.search;
  const q = new URLSearchParams(s);
  return q.get('proto') === '1' && !q.get('feed') ? s + (s ? '&' : '?') + 'feed=hl' : s;
};
export const feedMode: FeedMode = hasWindow ? pickFeedMode(feedSearch(), (import.meta as any).env?.VITE_FEED) : 'sim';

// 화면 확인용(U-52): &pfly=초 → 연습 시세가 그 번호에서 시작한다(날다람쥐코인의 모양이 끝나는 때로 건너뛰기)
const simStartN = hasWindow ? Math.max(0, Math.floor(+(new URLSearchParams(window.location.search).get('pfly') ?? 0)) || 0) : 0;
// 연습 시세의 날다람쥐코인은 벽시계를 따른다(U-56 ②, 사용자 결정): 실시간 판과 같은 때 같은 값, 같은 바람과 급등락. &pfly 화면 확인만 옛 기준 시각
const simFlyEpoch = simStartN > 0 ? SIM_FLY_EPOCH : Math.floor(Date.now() / 1000);
const simFeed = new SimFeed(Date.now() & 0xffff, simStartN, simFlyEpoch);
simFly.epoch = simFlyEpoch;
const first = simFeed.snapshot();
const pricesOf = (t: Tick) => Object.fromEntries(Object.entries(t.p).map(([k, v]) => [k, v[0]]));

let serverFeed: ServerFeed | null = null;
let replayFeed: ReplayFeed | null = null;
let session: Session | null = null;
let hlFeed: HlDirectFeed | null = null;
let hlSession: HlSession | null = null;
/** 이 시간 안에 첫 시세가 안 오면 연습 시세(sim)로 바꾼다. */
const HL_GIVE_UP_MS = 8000;

export interface NetInfo {
  source: FeedMode;
  conn: FeedStatus['conn'] | 'local';
  market: FeedStatus['market'];
  stale: boolean;
  everConnected: boolean;
  url?: string;
  away: AwayReport | null;
  /** hl 모드에서 실시간 시세를 못 받아 연습 시세(sim)로 돌고 있다. */
  fallback?: boolean;
}

interface Store {
  g: GameState;
  speed: number;
  net: NetInfo;
  act: (a: Action) => Res;
  setGame: (g: GameState) => void;
  /** frozen = 가려진 동안(U-58): 시세와 포지션만 움직이고 정산 시계는 멈춘 채 */
  advance: (seconds: number, frozen?: boolean) => void;
  reset: () => void;
  hydrate: () => Promise<string | null>;
  setSpeed: (n: number) => void;
}

const baseNet = (): NetInfo => ({ source: feedMode, conn: feedMode === 'server' ? 'idle' : feedMode === 'hl' ? 'connecting' : 'local', market: 'open', stale: false, everConnected: false, away: null });

export const useGame = create<Store>((set, get) => ({
  g: createGame({ seed: 1, prices: pricesOf(first) }),
  speed: 1,
  net: baseNet(),
  act: (action) => {
    const g = clone(get().g);
    const res = stepMut(g, { type: 'action', action });
    set({ g });
    if (action.type !== 'tap') persist(g);
    return res;
  },
  setGame: (g) => set({ g }),
  advance: (seconds, frozen = false) => {
    if (feedMode === 'server') return; // 서버 시계는 앞당길 수 없다
    if (feedMode === 'hl' && !get().net.fallback) return; // 실시간 시세도 앞당길 수 없다
    let g = get().g;
    for (let i = 0; i < seconds; i++) g = step(g, { type: 'tick', tick: (replayFeed ?? simFeed).next(), frozen });
    set({ g });
    if (g.run.settleNo !== lastSaved) persist(g);
  },
  hydrate: async () => {
    const r = await loadGame(adapter);
    set({ g: r.g });
    return r.notice;
  },
  reset: () => set({ g: createGame({ seed: 1, prices: pricesOf(simFeed.snapshot()) }) }),
  setSpeed: (speed) => set({ speed }),
}));

export async function startLoop(): Promise<void> {
  wireAwayClock(); // U-58: 가려진 지 5초가 넘으면 정산 시계가 멈춘다
  if (feedMode === 'server') {
    const url = serverUrl(window.location, (import.meta as any).env?.VITE_SERVER_URL);
    const feed = new ServerFeed({ baseUrl: url });
    serverFeed = feed;
    session = attachServerFeed(feed, {
      get: () => useGame.getState().g,
      set: (g) => {
        useGame.setState({ g });
        if (g.run.settleNo !== lastSaved) persist(g);
      },
      onAway: (away) => useGame.setState((s) => ({ net: { ...s.net, away } })),
      frozen: () => awayClock.frozenNow(Date.now()), // 서버 틱 번호는 벽시계가 아니다. 다시 보인 뒤의 재생 틱은 session 이 따로 멈춘다
    });
    // 서버의 hello 에 실린 최근 1분 봉(U-55): 지금 출렁이는 곳이 접속하자마자 뜬다
    const onHello = feed.helloHandler;
    let epochSec = 0;
    feed.helloHandler = (h) => {
      epochSec = h.ts - h.n;
      onHello?.(h);
      const day = min1Of(h);
      if (day) setDayHistory(day);
    };
    feed.subscribe((tick) => pushDayTick(tick, epochSec));
    const sync = (s: FeedStatus) =>
      useGame.setState((st) => ({ net: { ...st.net, conn: !s.everConnected && s.conn !== 'idle' && session?.localTicksRan() ? 'local' : s.conn, market: s.market, stale: s.stale, everConnected: s.everConnected, url } }));
    feed.onStatus(sync);
    sync(feed.status);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) session?.background();
      else session?.foreground();
    });
    window.addEventListener('pagehide', () => persist(useGame.getState().g));
    feed.connect();
    return;
  }
  if (feedMode === 'hl') startHl((n) => awayClock.frozenAt(n)); // 실시간 시세의 틱 번호 = 벽시계 초
  if (feedMode === 'sim') simResume();
  if (feedMode === 'replay') {
    const rec: Recording = (await import('../../docs/gdd/v2/sim/data/hl_3m.json')).default as unknown as Recording;
    replayFeed = new ReplayFeed(rec, 0, 0);
  }
  setInterval(() => {
    const { speed, advance, g } = useGame.getState();
    if (!g.run.over) advance(speed, awayClock.frozenNow(Date.now())); // 연습 시세의 틱 번호는 벽시계가 아니다: 지금 가려졌는지로
  }, 1000);
}

/** 브라우저 직결 실시간 시세. 못 붙으면 연습 시세로 내려간다. */
function startHl(frozen: (n: number) => boolean): void {
  const r = resumeHint.r;
  const g0 = useGame.getState().g;
  // 저장에서 이어 가면(U-55) 값은 저장된 가상 가격에서 시작하고, 실시간 시세로 저장한 판이면 떠난 사이를 진짜 1분 봉으로 메운다
  const resume = r ? { n: r.feed.kind === 'hl' && r.feed.n > 1e9 ? r.feed.n : Math.floor(Date.now() / 1000), prices: { ...g0.run.prices }, mids: r.feed.kind === 'hl' ? r.feed.mids : {} } : undefined;
  const feed = new HlDirectFeed({ socketFactory: openSocket, post: postJson, resume });
  hlFeed = feed;
  feed.subscribe((tick) => { if (!feed.resuming) pushDayTick(tick, 0); });
  hlSession = attachHlFeed(
    feed,
    {
      get: () => useGame.getState().g,
      set: (g) => {
        useGame.setState({ g });
        if (g.run.settleNo !== lastSaved) persist(g);
      },
      onAway: (away) => useGame.setState((s) => ({ net: { ...s.net, away } })),
      paused: () => useGame.getState().speed === 0,
      frozen,
    },
    (h, day) => { prependHistory(h); if (day) setDayHistory(day); },
  );
  feed.onStatus((s) =>
    useGame.setState((st) => (st.net.fallback ? st : { net: { ...st.net, conn: s.conn === 'idle' ? 'idle' : s.conn === 'live' ? 'open' : s.conn, market: s.market, stale: s.conn === 'down', everConnected: s.everConnected } })),
  );
  document.addEventListener('visibilitychange', () => {
    if (useGame.getState().net.fallback) return;
    if (document.hidden) hlSession?.background();
    else hlSession?.foreground();
  });
  feed.connect();
  setTimeout(() => {
    if (feed.status.everConnected) return;
    hlSession?.detach();
    feed.disconnect();
    feed.dropResume();
    useGame.setState((s) => ({ net: { ...s.net, source: 'sim', conn: 'local', market: 'open', stale: false, fallback: true } }));
    // 저장에서 이어 가던 판: 연습 시세를 저장된 값에 맞추고 떠난 시간을 연습 시세로 메운다
    if (resumeHint.r) simResume();
  }, HL_GIVE_UP_MS);
}

export const feedHandles = () => ({ serverFeed, session, hlFeed, hlSession, simFeed });
