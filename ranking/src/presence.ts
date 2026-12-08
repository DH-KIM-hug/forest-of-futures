// 숲 단타방의 「지금 판을 든 손님」(재미 확장 5단계, docs/design/REAL_PLAYERS_2026-11-29.md).
//   - 손님 한 명에 한 줄(가장 최근에 연 판). 거래 이력은 쌓지 않는다. 열린 판이 있다는 것만 나눈다: 체결, 상대 장부, 돈, 채팅은 없다.
//   - 쓰는 권한은 게임이 게시를 시작할 때 만든 비밀값(Authorization: Bearer)뿐이다. 서버는 해시만 둔다. 이름, 기기 번호, IP 는 받지도 적지도 않는다.
//   - 수명은 서버가 받은 시각으로만 잰다(150초). 닫으면 바로 빠지고 공개 칸을 비운다. 남긴 해시와 순번이 늦게 온 요청을 막는다.
//   - 쏠림(crowd): 종목마다 지금 열린 판의 롱, 숏 수. 마을 사람(게임 속 인물)의 숫자는 섞지 않는다.
import { knownMarket, LIMITS } from './verify';

export const PRESENCE = {
  /** 받은 지 이 시간이 안 된 줄만 보인다 */
  ttlMs: 150_000,
  listMax: 20,
  /** 비밀값 하나가 1분에 올릴 수 있는 판 */
  beatsPerMin: 6,
  /** 닫혔거나 끊긴 줄을 지우는 때, 한 번에 지우는 수 */
  pruneAfterMs: 600_000,
  pruneBatch: 50,
  maxHeldSec: 7 * 24 * 3600,
  maxSeq: 1e9,
  /** 전체 한도(시제품 시작값, 1분): 읽기, 새 줄, 닫기. 워커 한 채의 기억으로 센다(여러 채가 뜨면 채마다 센다) */
  getPerMin: 600,
  newPerMin: 120,
  closePerMin: 600,
};

export interface Beat { seq: number; market: string; dir: 1 | -1; lev: number; heldSec: number }
const BEAT_KEYS = ['seq', 'market', 'dir', 'lev', 'held_sec'];
const seqOk = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= PRESENCE.maxSeq;

/** 판 하나의 모양. 정해진 다섯 칸만 받는다(이름 같은 것이 섞이면 거절) */
export function parseBeat(body: unknown): { ok: true; b: Beat } | { ok: false; why: string } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { ok: false, why: 'body' };
  if (Object.keys(b).some((k) => !BEAT_KEYS.includes(k))) return { ok: false, why: 'fields' };
  if (!seqOk(b.seq)) return { ok: false, why: 'seq' };
  if (typeof b.market !== 'string' || !knownMarket(b.market)) return { ok: false, why: 'market' };
  if (b.dir !== 1 && b.dir !== -1) return { ok: false, why: 'dir' };
  if (typeof b.lev !== 'number' || !Number.isInteger(b.lev) || b.lev < 1 || b.lev > LIMITS.maxLev) return { ok: false, why: 'lev' };
  const held = b.held_sec;
  if (typeof held !== 'number' || !Number.isInteger(held) || held < 0 || held > PRESENCE.maxHeldSec) return { ok: false, why: 'held' };
  return { ok: true, b: { seq: b.seq, market: b.market, dir: b.dir, lev: b.lev, heldSec: held } };
}
export function parseClose(body: unknown): { ok: true; seq: number } | { ok: false; why: string } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object' || Array.isArray(b)) return { ok: false, why: 'body' };
  if (Object.keys(b).some((k) => k !== 'seq')) return { ok: false, why: 'fields' };
  return seqOk(b.seq) ? { ok: true, seq: b.seq } : { ok: false, why: 'seq' };
}

/** 요청의 비밀값(없거나 모양이 틀리면 null). 256비트를 base64url(43자)이나 16진수(64자)로 적은 것 */
export function bearer(req: Request): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{43,64})$/.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}
export async function hashSecret(secret: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  return [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

// 별명: 숲 낱말 둘. 돈을 빌려주는 마을 사람들(오소리, 너구리, 족제비, 까마귀, 부엉이)의 이름은 쓰지 않는다
const ALIAS_A = ['솔잎', '이끼', '도토리', '밤송이', '버섯', '옹달샘', '느티', '단풍', '고사리', '개암', '산딸기', '안개', '반딧불', '조약돌', '새벽', '억새'];
const ALIAS_B = ['다람쥐', '청설모', '토끼', '고슴도치', '수달', '두더지', '박새', '딱따구리', '산양', '들쥐', '사슴', '멧새'];
const rnd = (): number => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
/** 별명 하나. tail 이면 겹칠 때 붙이는 두 자리 숫자까지 */
export function makeAlias(rand: () => number = rnd, tail = false): string {
  const pick = (xs: string[]) => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];
  const base = pick(ALIAS_A) + pick(ALIAS_B);
  return tail ? `${base} ${10 + Math.min(89, Math.floor(rand() * 90))}` : base;
}

/** 1분 창의 한도(워커 한 채의 기억). take 가 0 이면 받고, 아니면 기다릴 초 */
export class Throttle {
  private start = -Infinity;
  private n = 0;
  constructor(private readonly perMin: number) {}
  take(now: number): number {
    if (now - this.start >= 60_000) { this.start = now; this.n = 0; }
    if (this.n >= this.perMin) return Math.max(1, Math.ceil((this.start + 60_000 - now) / 1000));
    this.n++;
    return 0;
  }
  reset(): void { this.start = -Infinity; this.n = 0; }
}
export const presenceThrottle = { get: new Throttle(PRESENCE.getPerMin), fresh: new Throttle(PRESENCE.newPerMin), close: new Throttle(PRESENCE.closePerMin) };
export const resetPresenceThrottles = (): void => { for (const t of Object.values(presenceThrottle)) t.reset(); };

export type Crowd = Record<string, { long: number; short: number }>;
export function crowdOf(rows: { market: string; dir: number; n: number }[]): Crowd {
  const out: Crowd = {};
  for (const r of rows) {
    const c = (out[r.market] ??= { long: 0, short: 0 });
    if (r.dir === 1) c.long += r.n; else if (r.dir === -1) c.short += r.n;
  }
  return out;
}

export type PresenceReply = { status: number; body: Record<string, unknown>; retry?: number };
const fresh = (now: number): number => now - PRESENCE.ttlMs;

/** 겹치지 않는 별명: 맨 이름이 쓰이고 있으면 숫자를 붙인 것 가운데 빈 것 */
async function freeAlias(db: D1Database, now: number): Promise<string> {
  const base = makeAlias();
  const cands = [base, ...Array.from({ length: 4 }, () => `${base} ${10 + Math.floor(rnd() * 90)}`)];
  const rs = await db.prepare(`SELECT alias FROM position_presence WHERE closed = 0 AND last_seen_ms > ?1 AND alias IN (?2, ?3, ?4, ?5, ?6)`).bind(fresh(now), ...cands).all<{ alias: string }>();
  const taken = new Set((rs.results ?? []).map((r) => r.alias));
  return cands.find((a) => !taken.has(a)) ?? cands[cands.length - 1];
}

/** 판을 올린다. 줄이 없으면 순번 1만 새 줄을 만들고, 있으면 순번이 클 때만 바꾼다(한 번의 조건부 쓰기) */
export async function presenceBeat(db: D1Database, hash: string, b: Beat, now: number): Promise<PresenceReply> {
  const alias = b.seq === 1 ? await freeAlias(db, now) : '';
  const w = await db.prepare(`INSERT INTO position_presence (owner_hash, alias, market, dir, lev, held_sec, last_seen_ms, seq, closed, win_start_ms, win_n)
    SELECT ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 0, ?7, 1
    WHERE ?8 = 1 OR EXISTS (SELECT 1 FROM position_presence WHERE owner_hash = ?1)
    ON CONFLICT(owner_hash) DO UPDATE SET
      market = excluded.market, dir = excluded.dir, lev = excluded.lev, held_sec = excluded.held_sec,
      last_seen_ms = excluded.last_seen_ms, seq = excluded.seq,
      win_n = CASE WHEN excluded.last_seen_ms - position_presence.win_start_ms >= 60000 THEN 1 ELSE position_presence.win_n + 1 END,
      win_start_ms = CASE WHEN excluded.last_seen_ms - position_presence.win_start_ms >= 60000 THEN excluded.last_seen_ms ELSE position_presence.win_start_ms END
    WHERE position_presence.closed = 0 AND excluded.seq > position_presence.seq
      AND (excluded.last_seen_ms - position_presence.win_start_ms >= 60000 OR position_presence.win_n < ?9)
    RETURNING alias`)
    .bind(hash, alias, b.market, b.dir, b.lev, b.heldSec, now, b.seq, PRESENCE.beatsPerMin).all<{ alias: string }>();
  const hit = w.results?.[0];
  if (hit) return { status: 200, body: { ok: true, alias: hit.alias } };
  // 바뀐 것이 없다: 왜인지 본다
  const row = await db.prepare('SELECT alias, seq, closed, win_start_ms FROM position_presence WHERE owner_hash = ?').bind(hash).first<{ alias: string; seq: number; closed: number; win_start_ms: number }>();
  if (!row) return { status: 409, body: { ok: false, why: 'gone' } };
  if (row.closed) return { status: 409, body: { ok: false, why: 'closed' } };
  if (b.seq === row.seq) return { status: 200, body: { ok: true, alias: row.alias } };
  if (b.seq < row.seq) return { status: 409, body: { ok: false, why: 'stale' } };
  return { status: 429, body: { ok: false, why: 'tooSoon' }, retry: Math.max(1, Math.ceil((row.win_start_ms + 60_000 - now) / 1000)) };
}

/** 판을 내린다. 공개 칸을 비우고 표식만 남긴다. 첫 판보다 먼저 와도 표식을 남기고, 이미 닫힌 줄이면 그대로 성공 */
export async function presenceClose(db: D1Database, hash: string, seq: number, now: number): Promise<PresenceReply> {
  const w = await db.prepare(`INSERT INTO position_presence (owner_hash, alias, market, dir, lev, held_sec, last_seen_ms, seq, closed, win_start_ms, win_n)
    VALUES (?1, '', '', 0, 0, 0, ?2, ?3, 1, ?2, 0)
    ON CONFLICT(owner_hash) DO UPDATE SET alias = '', market = '', dir = 0, lev = 0, held_sec = 0,
      last_seen_ms = excluded.last_seen_ms, seq = excluded.seq, closed = 1
    WHERE position_presence.closed = 0 AND excluded.seq > position_presence.seq`).bind(hash, now, seq).run();
  if (w.meta.changes) return { status: 200, body: { ok: true } };
  const row = await db.prepare('SELECT closed FROM position_presence WHERE owner_hash = ?').bind(hash).first<{ closed: number }>();
  return row && !row.closed ? { status: 409, body: { ok: false, why: 'stale' } } : { status: 200, body: { ok: true } };
}

export interface PresenceRow { alias: string; market: string; dir: 1 | -1; lev: number; heldSec: number; ttlMs: number }
/** 지금 열린 줄(나를 뺀 스무 명까지, 최근에 온 순서)과 쏠림(나를 넣은 전부) */
export async function presenceList(db: D1Database, exceptHash: string | null, now: number): Promise<{ rows: PresenceRow[]; crowd: Crowd }> {
  const [list, groups] = await db.batch<any>([
    db.prepare(`SELECT alias, market, dir, lev, held_sec, last_seen_ms FROM position_presence
      WHERE closed = 0 AND last_seen_ms > ?1 AND owner_hash <> ?2 ORDER BY last_seen_ms DESC, owner_hash ASC LIMIT ?3`).bind(fresh(now), exceptHash ?? '', PRESENCE.listMax),
    db.prepare('SELECT market, dir, COUNT(*) AS n FROM position_presence WHERE closed = 0 AND last_seen_ms > ?1 GROUP BY market, dir').bind(fresh(now)),
  ]);
  const rows = (list.results ?? []).map((r: any) => ({ alias: r.alias, market: r.market, dir: r.dir, lev: r.lev, heldSec: r.held_sec, ttlMs: r.last_seen_ms + PRESENCE.ttlMs - now }));
  return { rows, crowd: crowdOf(groups.results ?? []) };
}

/** 닫혔거나 끊긴 지 오래된 줄을 조금 지운다. 지운 수 */
export async function presencePrune(db: D1Database, now: number): Promise<number> {
  const w = await db.prepare(`DELETE FROM position_presence WHERE owner_hash IN
    (SELECT owner_hash FROM position_presence WHERE last_seen_ms < ?1 LIMIT ?2)`).bind(now - PRESENCE.pruneAfterMs, PRESENCE.pruneBatch).run();
  return w.meta.changes;
}
