// 「오늘 망한 자들」(U-59, 사용자: "뉴스에서 누구 망했는지 뜨기"): 도토리일보에 숲에서 망한 이들의 소식을 싣는다.
//   - 진짜 사람: 전광판에 이름을 적은(빚을 한 번 다 갚아 전광판이 풀린) 기기가 파산하면 소식 한 건을 랭킹 Worker 에 올린다(POST /event).
//     이름 없는 기기, 장면 건너뛰기(&pdev), 치트(&cheat), 자동 시험(&e2e)은 올리지 않는다(부르는 쪽 ranking.ts 가 거른다)
//   - 신문은 GET /recent 로 최근 소식을 받아 웃긴 제목으로 만든다. 진짜 소식이 적으면 숲 단타방(rivals.ts)의 마을 사람들이 청산한 이야기로 채운다
//     (이름은 늘 그 마을 사람의 이름이다. 진짜 사람 이름을 지어내지 않는다)
import { create } from 'zustand';
import { marketById } from '../../engine/data';
import { lenderLimit } from '../../engine/selectors';
import { comma } from '../../engine/util';
import { crowdOpen, getRank, getRecentNow, postEvent } from '../../net/rankingIo';
import { sayCalm } from './watch';
import { RIVALS, rivalById, pickLine, type RivalEvent } from './rivals';
import type { GameState } from '../../engine/types';
import type { Who } from './protoStore';

export type BustCause = 'liq' | 'interest' | 'overdue' | 'noLender';
export const BUST_CAUSE_LABEL: Record<BustCause, string> = { liq: '청산', interest: '이자 미납', overdue: '연체 한도', noLender: '빌릴 곳 막힘' };
/** 마지막으로 닫힌 판 */
export interface LastTrade { market: string; dir: 1 | -1; lev: number; pnl: number; liq: boolean }
/** 올리는 소식(서버 ranking/src/events.ts parseEvent 와 같은 모양) */
export interface BustEvent {
  deviceId: string; name: string; cause: BustCause;
  coin: string | null; dir: 1 | -1 | null; lev: number | null;
  /** 마지막 판에서 잃은 돈(없으면 0) */ loss: number;
  /** 이번 생 가장 많았던 자산 */ peak: number;
  /** 라이트 엔딩 제목(있으면) */ ending: string | null;
  lite: boolean; ts: number;
}
/** 받아 온 소식 한 줄 */
export interface BustRow { name: string; cause: BustCause; coin: string | null; dir: 1 | -1 | null; lev: number | null; loss: number; peak: number; ending: string | null; lite: boolean; at: number }

/** 엔진의 파산 원인 → 신문의 원인 */
export function bustCause(g: GameState): BustCause {
  const b = g.run.bankruptcy;
  const c = b?.cause ?? g.pendingEnding?.cause ?? '';
  if (b?.immediate || c === 'LIQ') return 'liq';
  if (c === 'UPKEEP') return 'interest';
  // 오소리 한도를 다 쓴 채 연체로 끝났다 = 더 빌릴 곳이 없었다
  if (lenderLimit(g, 'shark1') - g.run.debts.shark1.principal <= 0) return 'noLender';
  return 'overdue';
}

/** 파산한 게임 상태에서 올릴 소식 하나(이름이 없으면 null) */
export function bustFromGame(g: GameState, last: LastTrade | null, name: string | null, deviceId: string, now = Date.now()): BustEvent | null {
  if (!name || !g.run.over) return null;
  const p = g.pendingEnding;
  return {
    deviceId, name, cause: bustCause(g),
    coin: last?.market ?? null, dir: last?.dir ?? null, lev: last?.lev ?? null,
    loss: last && last.pnl < 0 ? Math.min(3e9, Math.round(-last.pnl)) : 0,
    peak: Math.max(-1e9, Math.min(3e9, Math.round(Math.max(g.run.peakNetWorth ?? 0, p?.peakNetWorth ?? 0)))),
    ending: p?.lite ? p.title.slice(0, 24) : null,
    lite: true, ts: now, // 랭킹 서버가 받는 모양 그대로(게임은 라이트 하나)
  };
}

// ── 제목 만들기(순수) ──────────────────────────────────────────────────
function h(s: string, n: number): number { let x = 2166136261 ^ n; for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619); return (x >>> 0); }
const coinShort = (id: string | null): string => (id ? marketById[id]?.short ?? marketById[id]?.name ?? id : '코인');
const dirWord = (d: 1 | -1 | null): string => (d === 1 ? '롱' : d === -1 ? '숏' : '');

/** 숲 단타방 마을 사람의 청산 · 파산 → 제목 한 줄(이름은 그 마을 사람) */
export function rivalHeadline(e: RivalEvent): string | null {
  const d = rivalById[e.id];
  if (!d) return null;
  if (e.kind === 'liq') return `[숲 단타방] ${d.name}, ${coinShort(e.market)} ${e.lev}배 ${dirWord(e.dir)} 청산. 「${e.line}」`;
  if (e.kind === 'bust') return `[숲 단타방] ${d.name} 파산. 「${e.line}」`;
  return null;
}
/** 그날의 단타방 청산(정해진 이야기, 날짜로 고른다): 진짜 소식도 방금 일도 없을 때 신문이 비지 않게 */
export function dailyRivalHeadlines(day: number, n = 2): { who: Who; text: string }[] {
  const pool = RIVALS.filter((d) => d.lev >= 50);
  const out: { who: Who; text: string }[] = [];
  for (let i = 0; i < n && i < pool.length; i++) {
    const d = pool[(day + i) % pool.length];
    const fly = (h(d.id, day) % 100) / 100 < d.fly;
    const coin = fly ? '날다람쥐' : ['도토코인', '밤더리움', '멍도토'][h(d.id, day + 7) % 3];
    const dir = d.dir === 'short' ? '숏' : d.dir === 'long' ? '롱' : h(d.id, day + 3) % 2 ? '롱' : '숏';
    out.push({ who: d.who, text: `[숲 단타방] ${d.name}, ${coin} ${d.lev}배 ${dir} 청산. 「${pickLine(d.lines.liq, day, i + 1)}」` });
  }
  return out;
}

export interface NewsItem { key: string; text: string; real: boolean; who: Who | null }

// ── 받기 · 올리기 ─────────────────────────────────────────────────────
interface BustUi { rows: BustRow[]; at: number; /** 가장 최근에 본 합동 청산 묶음(신문의 호외) */ cluster: SeenCluster | null }
export const useBust = create<BustUi>(() => ({ rows: [], at: 0, cluster: null }));
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const FRESH_MS = 120_000;
/** 화면 확인용(장면 건너뛰기 + &pnews=1): 서버에 닿지 않는 시험 줄 */
const DEV_ROWS = (now: number): BustRow[] => [
  { name: '시험 다람쥐 A1', cause: 'liq', coin: 'FLY', dir: 1, lev: 200, loss: 84_000, peak: 120_000, ending: null, lite: true, at: now - 60_000 },
  { name: '시험 토끼 B2', cause: 'interest', coin: null, dir: null, lev: null, loss: 0, peak: 40_000, ending: '딱 맞는 드럼통', lite: true, at: now - 600_000 },
];
/** 최근 소식을 받는다(2분에 한 번까지). 실패하면 그대로 둔다 */
export async function refreshBusts(force = false): Promise<void> {
  const s = useBust.getState();
  const now = Date.now();
  if (!force && now - s.at < FRESH_MS) return;
  useBust.setState({ at: now });
  if (q.get('pdev')) { if (q.get('pnews') === '1') useBust.setState({ rows: DEV_ROWS(now), cluster: { coin: 'FLY', dir: 1, count: 5, totalLoss: 424_000, maxLev: 200, latestAt: now - 20_000, mine: false, seenAt: now - 20_000 } }); return; }
  try {
    const j = (await getRank('/recent?limit=20')) as { rows?: BustRow[]; clusters?: unknown; now?: unknown };
    if (Array.isArray(j.rows)) useBust.setState({ rows: j.rows.filter((r) => r && typeof r.name === 'string') });
    if (crowdOpen) noteClusters(j.clusters, Date.now(), true, serverClock(j.now)); // 신문을 펴는 길이다: 호외로 싣기만 하고 알림 줄은 조용히
  } catch { /* 신문은 단타방 소식으로 버틴다 */ }
}
/** 소식 하나를 올린다(한 번 실패하면 20초 뒤 한 번 더) */
export function postBust(ev: BustEvent, send: (b: BustEvent) => Promise<{ status: number }> = postEvent): void {
  const go = (n: number) => { send(ev).then((r) => { if (r.status >= 500 && n < 1) setTimeout(() => go(n + 1), 20_000); }).catch(() => { if (n < 1) setTimeout(() => go(n + 1), 20_000); }); };
  go(0);
}

// ── 합동 청산 호외(재미 확장 5단계): 다 같이 망하는 맛 ──────────────────────
//   - 파산이 아니어도 큰 청산 한 건(50배 이상, 2만 이상 잃음)을 올린다. 「오늘 망한 자들」에는 안 실린다. 이름은 묶음에 나가지 않는다.
//   - 서버가 90초 안에 같은 종목 같은 쪽으로 터진 손님이 둘 이상이면 묶어 준다(GET /recent 의 clusters).
//   - 새 묶음은 알림 줄에 한 줄로 온다. 내 큰 청산이 60초 안에 같은 종목 같은 쪽이면 「나 포함」.
/** 큰 청산 한 건의 문턱(서버 ranking/src/events.ts SINGLE_LIQ 와 같다) */
export const BIG_LIQ = { minLev: 50, minLoss: 20_000, /** 한 번에 이보다 많은 틱이 지나갔으면 따라잡기다(자리를 비운 사이의 청산은 「방금」이 아니다) */ maxLagTicks: 5 };
export interface BigLiqEvent extends Omit<BustEvent, 'cause'> { cause: 'single_liq' }
/** 방금 닫힌 판이 큰 청산이면 올릴 것 하나, 아니면 null */
export function bigLiqEvent(last: LastTrade, name: string, deviceId: string, now = Date.now()): BigLiqEvent | null {
  const loss = Math.round(-last.pnl);
  if (!last.liq || !(last.lev >= BIG_LIQ.minLev) || !(loss >= BIG_LIQ.minLoss)) return null;
  return { deviceId, name, cause: 'single_liq', coin: last.market, dir: last.dir, lev: last.lev, loss: Math.min(3e9, loss), peak: 0, ending: null, lite: true, ts: now };
}

export interface LiqCluster { coin: string; dir: 1 | -1; count: number; totalLoss: number; maxLev: number; latestAt: number }
export interface SeenCluster extends LiqCluster { /** 나도 그 안에 있었다 */ mine: boolean; /** 터진 때를 내 시계로 옮긴 것(신문의 「몇 분 전」) */ seenAt: number }
/** 묶음이 「방금」인 동안, 내 청산을 같은 묶음으로 보는 동안, 신문에 싣는 동안 */
export const CLUSTER_MS = { fresh: 90_000, mine: 60_000, paper: 600_000 };
const lossText = (n: number): string => {
  if (n >= 1e8) { const man = Math.floor((n % 1e8) / 10_000); return `${comma(Math.floor(n / 1e8))}억${man ? ` ${comma(man)}만` : ''}`; }
  return n >= 10_000 ? `${comma(Math.floor(n / 10_000))}만` : comma(n);
};
/** 「날다람쥐 롱 5마리 동시 드럼통행」 */
export const clusterHead = (c: LiqCluster): string => `${coinShort(c.coin)} ${dirWord(c.dir)} ${c.count}마리 동시 드럼통행`;
export const clusterLoss = (c: LiqCluster): string => lossText(c.totalLoss);
/** 알림 줄의 글 */
export const clusterLine = (c: LiqCluster, mine: boolean): string =>
  (mine ? `[합동 청산] 나 포함 ${clusterHead(c)}` : `[합동 청산] 방금 ${clusterHead(c)} (−${clusterLoss(c)} 도토리)`);

interface MyLiq { market: string; dir: 1 | -1; at: number }
/** 내 마지막 큰 청산(서버가 받은 것)이 그 묶음에 들었는가(60초 안, 같은 종목, 같은 쪽. 둘 다 내 시계다) */
export const mineIn = (c: LiqCluster, my: MyLiq | null, now: number): boolean =>
  !!my && my.market === c.coin && my.dir === c.dir && now - my.at <= CLUSTER_MS.mine;

let myLiq: MyLiq | null = null;
const said: Record<string, { at: number; mine: boolean }> = {};
export function __resetClustersForTest(): void { myLiq = null; for (const k of Object.keys(said)) delete said[k]; }

/** 받은 숫자의 상한: 마릿수, 한 마리가 잃는 돈(증거금 상한, ranking/src/verify.ts maxMargin). 꾸며 낸 숫자가 그대로 화면에 가지 않게 */
const CLUSTER_CAP = { count: 999, lossEach: 200_000_000 };
const serverClock = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined);
function cleanClusters(xs: unknown): LiqCluster[] {
  if (!Array.isArray(xs)) return [];
  const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const out: LiqCluster[] = [];
  for (const x of xs as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object' || typeof x.coin !== 'string' || !marketById[x.coin] || (x.dir !== 1 && x.dir !== -1)) continue;
    const count = num(x.count), totalLoss = num(x.totalLoss), maxLev = num(x.maxLev), latestAt = num(x.latestAt);
    if (count === null || count < 2 || totalLoss === null || maxLev === null || latestAt === null) continue;
    const n = Math.min(CLUSTER_CAP.count, Math.floor(count));
    out.push({ coin: x.coin, dir: x.dir, count: n, totalLoss: Math.min(Math.floor(totalLoss), n * CLUSTER_CAP.lossEach), maxLev, latestAt });
  }
  return out.sort((a, b) => b.latestAt - a.latestAt);
}
/** 받은 묶음을 본다: 가장 새 것을 신문용으로 두고, 처음 보는 「방금」의 묶음이면 알림 줄에 한 번 낸다(quiet 면 두기만).
 *  serverNow = 그 답을 만든 서버 시각. 묶음이 얼마나 지났는지는 서버의 시계끼리 잰다(내 시계가 틀려도 된다). 안 주는 옛 서버면 방금 것으로 본다 */
export function noteClusters(xs: unknown, now = Date.now(), quiet = false, serverNow?: number): void {
  const top = cleanClusters(xs)[0];
  if (!top) return;
  const age = serverNow === undefined ? 0 : Math.max(0, serverNow - top.latestAt);
  const prev = useBust.getState().cluster;
  const same = !!prev && prev.coin === top.coin && prev.dir === top.dir && top.latestAt - prev.latestAt < CLUSTER_MS.fresh;
  if (same && top.latestAt < prev!.latestAt) return; // 늦게 도착한 옛 답
  const mine = mineIn(top, myLiq, now) || (same && prev!.mine);
  useBust.setState({ cluster: { ...top, mine, seenAt: now - age } });
  if (quiet || age >= CLUSTER_MS.fresh) return;
  const k = `${top.coin}:${top.dir}`;
  const last = said[k];
  // 같은 묶음은 한 번만 말한다. 그새 나도 끼었으면 한 번 더
  if (last && now - last.at < CLUSTER_MS.fresh && (last.mine || !mine)) return;
  said[k] = { at: now, mine };
  sayCalm(clusterLine(top, mine), 5000);
}
let clusterBusy = false;
/** 묶음을 지금 것으로 읽는다(판을 든 동안 45초마다, 내 큰 청산 직후). 꺼져 있으면 아무것도 안 한다 */
export async function refreshClusters(get: () => Promise<unknown> = getRecentNow): Promise<void> {
  if (!crowdOpen || clusterBusy) return;
  clusterBusy = true;
  try {
    const j = (await get()) as { rows?: BustRow[]; clusters?: unknown; now?: unknown } | null;
    const now = Date.now();
    if (Array.isArray(j?.rows)) useBust.setState({ rows: j.rows.filter((r) => r && typeof r.name === 'string'), at: now });
    noteClusters(j?.clusters, now, false, serverClock(j?.now));
  } catch { /* 다음에 */ } finally { clusterBusy = false; }
}
/** 큰 청산 한 건을 올린다(한 번만 보낸다). 서버가 받았으면 내 청산으로 적어 두고, 조금 뒤에 같이 터진 손님이 있는지 본다 */
export function postBigLiq(ev: BigLiqEvent, send: (b: BigLiqEvent) => Promise<{ status: number }> = postEvent): void {
  send(ev).then((r) => {
    if (r.status !== 200) return; // 서버가 안 받았다: 묶음에 내가 들었을 리 없다
    if (ev.coin && ev.dir) myLiq = { market: ev.coin, dir: ev.dir, at: ev.ts };
    if (typeof window !== 'undefined') for (const ms of [4_000, 25_000]) window.setTimeout(() => { void refreshClusters(); }, ms);
  }).catch(() => { /* 재미용 줄이라 다시 보내지 않는다 */ });
}
