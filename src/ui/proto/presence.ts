// 숲 단타방의 실제 손님(재미 확장 5단계, docs/design/REAL_PLAYERS_2026-11-29.md): 지금 든 판 하나를 올리고, 다른 손님의 판과 쏠림을 읽는다.
//   - 올리는 것은 다섯 칸뿐이다(순번, 종목, 쪽, 배율, 든 시간). 이름, 기기 번호, 장부 번호는 보내지 않는다. 별명은 서버가 붙인다.
//   - 쓰는 권한은 게시를 시작할 때 만든 비밀값(기억에만 둔다). 마지막 판을 내리면 다음 판은 새 비밀값으로 시작한다.
//   - 값이 움직이거나 반만 익절한 것으로는 다시 보내지 않는다. 판이 바뀌면 바로, 같은 판은 45초마다 한 번.
//   - 실패해도 거래는 그대로다. 경로가 없는 서버(아직 안 올린 워커)거나 세 번 내리 못 보내면 10분 쉰다.
//   - 여러 탭이면 보이는 탭 하나만 올린다. 가려진 탭은 올리지도 읽지도 않는다.
//   - 쏠림은 그 종목에 실제로 열린 판이 셋 이상일 때만 보인다. 마을 사람(창구 너구리)의 숫자는 섞지 않는다.
import { create } from 'zustand';
import { marketById } from '../../engine/data';
import type { Position, RunState } from '../../engine/types';
import { crowdOpen, getPresence, postPresence, type PresenceReply } from '../../net/rankingIo';
import { useGame } from '../../store/gameStore';
import { refreshClusters } from './bustNews';
import { pdev } from './config';
import { featureOpen, liteTrades } from './lite/liteUnlock';
import { rankDevOff, rankOffReason } from './ranking';

/** 같은 판을 다시 알리는 간격 */
export const BEAT_MS = 45_000;
/** 판이 빨리 바뀌어도 이 간격으로 합친다(서버 한도: 비밀값 하나 1분에 여섯 번) */
export const MIN_GAP_MS = 10_500;
/** 목록을 보는 동안 다시 읽는 간격 */
export const POLL_MS = 15_000;
/** 경로가 없거나 받지 않는 서버면 쉬는 시간 */
export const OFF_MS = 600_000;
/** 쏠림을 보이는 문턱(그 종목에 열린 판 수) */
export const CROWD_MIN = 3;
/** 든 시간으로 적는 가장 큰 값(서버가 받는 한도, ranking/src/presence.ts maxHeldSec) */
export const HELD_MAX = 7 * 86_400;
/** 이만큼 내리 못 보내면 쉰다 */
export const FAIL_MAX = 3;

// ── 내가 든 판 하나 ─────────────────────────────────────────────────────
export interface Shown { key: string; market: string; dir: 1 | -1; lev: number; heldSec: number }
/** 올릴 판: 길잡이 판을 뺀 것 가운데 가장 최근에 연 판(같은 때면 종목 이름 순). 없으면 null */
export function shownPosition(run: RunState): Shown | null {
  if (run.over) return null;
  let best: Position | null = null;
  for (const p of Object.values(run.positions)) {
    if (p.tut) continue;
    if (!best || p.openTick > best.openTick || (p.openTick === best.openTick && p.market < best.market)) best = p;
  }
  if (!best) return null;
  return { key: `${best.market}:${best.openTick}:${best.openNo ?? ''}:${best.dir}:${best.lev}`, market: best.market, dir: best.dir, lev: best.lev, heldSec: Math.min(HELD_MAX, Math.max(0, Math.floor(run.tick - best.openTick))) };
}

/** 게시용 비밀값: 256비트 무작위를 base64url 로(43자) */
export function makeSecret(): string {
  const b = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ── 올리는 쪽 ──────────────────────────────────────────────────────────
export interface PresenceIo {
  beat(secret: string, body: { seq: number; market: string; dir: 1 | -1; lev: number; held_sec: number }): Promise<PresenceReply>;
  close(secret: string, seq: number, last?: boolean): Promise<{ status: number }>;
}
const netIo: PresenceIo = {
  beat: (secret, body) => postPresence('/presence/beat', secret, body),
  close: (secret, seq, last) => postPresence('/presence/close', secret, { seq }, last),
};

export class Publisher {
  /** 서버가 붙여 준 내 별명(올리는 중에만) */
  alias: string | null = null;
  private secret: string | null = null;
  private seq = 0;
  private sentKey: string | null = null;
  private lastAt = -Infinity;
  /** 이 시각 전에는 보내지 않는다(간격, 서버가 말한 기다림, 끊긴 뒤의 쉼) */
  private nextOk = -Infinity;
  private dueAt = Infinity;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private flying = false;
  private offUntil = 0;
  /** 내리 못 보낸 수(그물이 끊겼거나, 서버가 아프거나, 브라우저가 막았다) */
  private fails = 0;

  constructor(private readonly io: PresenceIo, private readonly read: () => Shown | null, private readonly opt: { onBeat?: () => void } = {}) {}

  /** 지금 쓰는 비밀값(목록에서 내 줄을 빼는 데 쓴다) */
  key(): string | null { return this.secret; }

  /** 게임이 바뀔 때마다 부른다. 올릴 판이 바뀌었을 때만 일이 생긴다 */
  sync(): void {
    const now = Date.now();
    if (now < this.offUntil) return;
    const s = this.read();
    if (!s) { this.drop(); return; }
    if (this.secret && s.key === this.sentKey) return;
    this.plan(Math.max(now, this.nextOk));
  }

  /** 화면을 가리거나 떠날 때: 한 번 내린다 */
  hide(): void { this.drop(true); }

  private plan(at: number): void {
    if (this.timer !== undefined && this.dueAt <= at) return;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.dueAt = at;
    this.timer = setTimeout(() => { this.timer = undefined; this.dueAt = Infinity; void this.send(); }, Math.max(0, at - Date.now()));
  }
  private unplan(): void {
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined; this.dueAt = Infinity;
  }
  /** 한참 쉰다: 지금 줄은 버린다(서버에서는 150초 뒤에 저절로 빠진다) */
  private rest(now: number): void {
    this.secret = null; this.sentKey = null; this.alias = null; this.fails = 0;
    this.unplan();
    this.offUntil = now + OFF_MS;
  }
  private drop(last = false): void {
    this.unplan();
    const secret = this.secret;
    this.secret = null; this.sentKey = null; this.alias = null;
    if (!secret) return;
    this.io.close(secret, ++this.seq, last).catch(() => { /* 끊겼으면 150초 뒤에 저절로 빠진다 */ });
  }
  private async send(): Promise<void> {
    if (this.flying) return;
    const now = Date.now();
    if (now < this.offUntil) return;
    const s = this.read();
    if (!s) { this.drop(); return; }
    if (!this.secret) { this.secret = makeSecret(); this.seq = 0; }
    const secret = this.secret;
    const seq = ++this.seq;
    this.sentKey = s.key; this.lastAt = now; this.nextOk = now + MIN_GAP_MS; this.flying = true;
    let r: PresenceReply | null = null;
    try { r = await this.io.beat(secret, { seq, market: s.market, dir: s.dir, lev: s.lev, held_sec: s.heldSec }); } catch { r = null; }
    this.flying = false;
    if (secret !== this.secret) return; // 보내는 사이에 내렸다
    const why = (r?.body as { why?: string } | null)?.why;
    if (r && r.status < 500) this.fails = 0;
    if (r?.status === 200) {
      const a = (r.body as { alias?: unknown } | null)?.alias;
      if (typeof a === 'string' && a) this.alias = a;
      this.opt.onBeat?.();
      // 보내는 사이에 판이 또 바뀌었으면 간격을 채우고 바로, 아니면 다음 박동
      this.plan(this.read()?.key !== this.sentKey ? this.nextOk : this.lastAt + BEAT_MS);
    } else if (r?.status === 409 && (why === 'gone' || why === 'closed')) {
      // 서버가 줄을 잊었거나 닫았다: 새 비밀값으로 다시 시작한다
      this.secret = null; this.sentKey = null; this.alias = null;
      this.plan(this.nextOk);
    } else if (r?.status === 409) {
      this.seq += 1; this.sentKey = null;
      this.plan(this.nextOk);
    } else if (r?.status === 429) {
      // 한도: 서버는 이 순번을 받지 않았다. 같은 순번으로 다시 보낸다(첫 판이 막혔을 때 없는 줄에 순번 2를 보내지 않게)
      this.seq -= 1; this.sentKey = null;
      this.nextOk = this.lastAt + Math.max(MIN_GAP_MS, (r.retry ?? 15) * 1000);
      this.plan(this.nextOk);
    } else if (r && r.status >= 400 && r.status < 500) {
      // 경로가 없거나(아직 안 올린 워커) 받지 않는다: 한참 쉰다
      this.rest(now);
    } else if (++this.fails >= FAIL_MAX) {
      // 내리 못 보냈다(옛 워커는 이 요청을 브라우저 단계에서 막는다. 그물이 오래 끊겼을 수도 있다): 한참 쉰다
      this.rest(now);
    } else {
      // 그물이 끊겼거나 서버가 아프다: 다음 박동에 든 판을 다시 읽어 보낸다
      this.sentKey = null;
      this.nextOk = this.lastAt + BEAT_MS;
      this.plan(this.nextOk);
    }
  }
}

// ── 읽는 쪽 ────────────────────────────────────────────────────────────
export type Crowd = Record<string, { long: number; short: number }>;
export interface Guest { alias: string; market: string; dir: 1 | -1; lev: number; heldSec: number; /** 이 시각이 지나면 지운다 */ until: number }
interface PresenceUi {
  /** off = 꺼져 있다(아직 안 읽었다), ok = 읽었다, down = 못 읽었다 */
  state: 'off' | 'ok' | 'down';
  rows: Guest[];
  crowd: Crowd;
  at: number;
}
export const usePresence = create<PresenceUi>(() => ({ state: 'off', rows: [], crowd: {}, at: 0 }));

const TTL_MAX = 150_000;
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
function cleanRows(xs: unknown, now: number): Guest[] {
  if (!Array.isArray(xs)) return [];
  const out: Guest[] = [];
  for (const x of xs as Record<string, unknown>[]) {
    if (!x || typeof x !== 'object') continue;
    const alias = typeof x.alias === 'string' ? x.alias.trim() : '';
    if (!alias || [...alias].length > 16 || /[<>\u0000-\u001f]/.test(alias)) continue;
    if (typeof x.market !== 'string' || !marketById[x.market]) continue;
    if (x.dir !== 1 && x.dir !== -1) continue;
    const lev = count(x.lev), held = count(x.heldSec), ttl = count(x.ttlMs);
    if (lev === null || lev < 1 || held === null || ttl === null) continue;
    out.push({ alias, market: x.market, dir: x.dir, lev, heldSec: held, until: now + Math.min(TTL_MAX, ttl) });
    if (out.length >= 20) break;
  }
  return out;
}
function cleanCrowd(c: unknown): Crowd {
  const out: Crowd = {};
  if (!c || typeof c !== 'object') return out;
  for (const [m, v] of Object.entries(c as Record<string, { long?: unknown; short?: unknown }>)) {
    const long = count(v?.long), short = count(v?.short);
    if (marketById[m] && long !== null && short !== null) out[m] = { long, short };
  }
  return out;
}
let reqNo = 0;
/** 목록을 한 번 읽는다. 못 읽으면 옛 줄을 지운다. 새 답이 온 뒤에 도착한 옛 답은 버린다 */
export async function loadGuests(list: (secret: string | null) => Promise<unknown>, secret: string | null): Promise<void> {
  const no = ++reqNo;
  try {
    const j = (await list(secret)) as { rows?: unknown; crowd?: unknown } | null;
    if (no !== reqNo) return;
    const now = Date.now();
    usePresence.setState({ state: 'ok', rows: cleanRows(j?.rows, now), crowd: cleanCrowd(j?.crowd), at: now });
  } catch {
    if (no !== reqNo) return;
    usePresence.setState({ state: 'down', rows: [], crowd: {}, at: Date.now() });
  }
}
/** 아직 유효한 줄만 */
export const liveGuests = (rows: Guest[], now: number): Guest[] => rows.filter((r) => r.until > now);

/** 그 종목의 쏠림(%). 열린 판이 셋이 안 되면 null */
export function crowdShare(crowd: Crowd | null | undefined, market: string): { n: number; longPct: number; shortPct: number } | null {
  const c = crowd?.[market];
  if (!c) return null;
  const n = c.long + c.short;
  if (n < CROWD_MIN) return null;
  const longPct = Math.round((c.long / n) * 100);
  return { n, longPct, shortPct: 100 - longPct };
}
const mName = (id: string): string => marketById[id]?.short ?? marketById[id]?.name ?? id;
/** 손님 한 줄의 글 */
export function guestLine(g: Pick<Guest, 'market' | 'dir' | 'lev' | 'heldSec'>): { pos: string; held: string } {
  const min = Math.floor(g.heldSec / 60);
  return { pos: `${mName(g.market)} ${g.dir === 1 ? '롱' : '숏'} ${g.lev}배`, held: min < 1 ? '방금' : `${min}분째` };
}

// ── 게임에 붙이는 곳 ───────────────────────────────────────────────────
const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const e2e = q.get('e2e') === '1';
/** 화면 확인용(장면 건너뛰기 + &pcrowd=1): 서버에 닿지 않는 시험 줄 */
const devCrowd = !!pdev && q.get('pcrowd') === '1';
/** 이 판에서 단타방의 실제 손님을 쓰는가(개발 판, 치트, 자동 시험은 뺀다) */
export const presenceOn = (): boolean => crowdOpen && !rankDevOff && !e2e;

let pub: Publisher | null = null;
/** 올릴 판: 단타방이 풀렸고, 실제 시세이고, 화면을 보고 있을 때만 */
function shownNow(): Shown | null {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return null;
  if (!featureOpen('rivals', liteTrades())) return null;
  const s = useGame.getState();
  if (rankOffReason(s.net) !== null) return null;
  return shownPosition(s.g.run);
}

const docHidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';
/** 손님 목록을 한 번 읽는다. 가려진 탭은 읽지 않는다(잊힌 탭이 서버의 읽기 한도를 쓰지 않게). 읽었으면 true */
export function pollGuests(list: (secret: string | null) => Promise<unknown> = getPresence, hidden: () => boolean = docHidden): boolean {
  if (hidden()) return false;
  void loadGuests(list, pub?.key() ?? null);
  return true;
}
let viewers = 0;
let pollTimer: ReturnType<typeof setInterval> | undefined;
const poll = (): void => { pollGuests(); };

/** 여러 탭 가운데 하나만 올리게 하는 자물쇠. 보이는 동안만 쥔다: 가려진 탭이 쥐고 있으면 정작 보고 있는 탭이 못 올린다.
 *  show = 탭이 보인다(줄을 선다), hide = 가려졌다(놓는다). onChange(true) 인 동안만 올린다. 자물쇠가 없는 브라우저는 보이는 동안 올린다 */
export function tabGate(locks: Pick<LockManager, 'request'> | undefined, visible: () => boolean, onChange: (own: boolean) => void): { show(): void; hide(): void } {
  let own = false, asking = false;
  let release: (() => void) | null = null;
  const set = (v: boolean): void => { if (own !== v) { own = v; onChange(v); } };
  return {
    show(): void {
      if (!locks?.request) { set(true); return; }
      if (own || asking) return;
      asking = true;
      void locks.request('fof.presence', () => new Promise<void>((done) => {
        asking = false;
        if (!visible()) { done(); return; } // 기다리는 사이 가려졌다: 다음 탭에 넘긴다
        release = done; set(true);
      })).catch(() => { asking = false; });
    },
    hide(): void {
      set(false);
      const r = release; release = null; r?.();
    },
  };
}
/** 손님 목록을 보는 화면이 열리고 닫힐 때(단타방, 종목 소개). 보이는 동안만 15초마다 읽는다 */
export function watchGuests(on: boolean): void {
  viewers = Math.max(0, viewers + (on ? 1 : -1));
  if (!presenceOn()) return;
  if (on && viewers === 1) {
    // 한참 전에 읽은 것은 보이지 않게 치우고 새로 읽는다
    if (Date.now() - usePresence.getState().at > POLL_MS * 2) usePresence.setState({ rows: [], crowd: {} });
    poll(); pollTimer = setInterval(poll, POLL_MS);
  }
  if (viewers === 0 && pollTimer !== undefined) { clearInterval(pollTimer); pollTimer = undefined; }
}

let started = false;
/** 시제품이 켜질 때 한 번 */
export function startPresence(): void {
  if (started || typeof window === 'undefined') return;
  started = true;
  if (devCrowd) {
    const now = Date.now();
    usePresence.setState({ state: 'ok', at: now, crowd: { FLY: { long: 7, short: 2 }, DTC: { long: 1, short: 4 }, BTH: { long: 1, short: 1 } },
      rows: [{ alias: '솔잎다람쥐', market: 'FLY', dir: 1, lev: 20, heldSec: 130, until: now + 3600e3 }, { alias: '이끼고슴도치 27', market: 'DTC', dir: -1, lev: 100, heldSec: 40, until: now + 3600e3 }, { alias: '반딧불수달', market: 'FLY', dir: 1, lev: 200, heldSec: 700, until: now + 3600e3 }] });
    return;
  }
  if (!presenceOn()) return;
  // 같은 저장을 여러 탭에서 열면 보이는 탭 하나만 올린다(tabGate)
  let own = false;
  const p = (pub = new Publisher(netIo, () => (own ? shownNow() : null), { onBeat: () => { void refreshClusters(); } }));
  const gate = tabGate((navigator as Navigator & { locks?: LockManager }).locks, () => !docHidden(), (v) => { own = v; if (v) p.sync(); else p.hide(); });
  useGame.subscribe(() => p.sync());
  document.addEventListener('visibilitychange', () => {
    if (docHidden()) { gate.hide(); return; }
    gate.show();
    if (viewers > 0) poll(); // 목록을 보던 채로 돌아왔다: 바로 새로 읽는다
  });
  window.addEventListener('pagehide', () => gate.hide());
  window.addEventListener('pageshow', () => { if (!docHidden()) gate.show(); });
  if (!docHidden()) gate.show();
}
