// 숲 단타방의 「지금 판을 든 손님」(재미 확장 5단계, docs/design/REAL_PLAYERS_2026-11-29.md): 모양 검사, 순번, 수명 150초, 닫기, 한도, 쏠림 집계.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { PRESENCE, Throttle, bearer, crowdOf, makeAlias, parseBeat, presencePrune, resetPresenceThrottles } from '../src/presence';
import { FakeD1 } from './fakeD1';

const T0 = Date.parse('2026-12-08T03:00:00Z');
const ORIGIN = 'http://localhost';
let db: FakeD1;
const env = () => ({ DB: db as unknown as D1Database, ALLOWED_ORIGINS: ORIGIN });
const key = (n: number) => 'k'.repeat(40) + String(n).padStart(4, '0');
const call = (path: string, o: { key?: string; body?: unknown; origin?: string | null; method?: string } = {}) => {
  const headers: Record<string, string> = {};
  if (o.origin !== null) headers.origin = o.origin ?? ORIGIN;
  if (o.key) headers.authorization = 'Bearer ' + o.key;
  return worker.fetch(new Request('http://localhost' + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers, body: o.body ? JSON.stringify(o.body) : undefined }), env());
};
const pos = (seq: number, over: Record<string, unknown> = {}) => ({ seq, market: 'FLY', dir: 1, lev: 100, held_sec: 12, ...over });
const beat = async (n: number, seq: number, over: Record<string, unknown> = {}) => { const r = await call('/presence/beat', { key: key(n), body: pos(seq, over) }); return { status: r.status, retry: r.headers.get('retry-after'), ...(await r.json<any>()) }; };
const close = async (n: number, seq: number) => { const r = await call('/presence/close', { key: key(n), body: { seq } }); return { status: r.status, ...(await r.json<any>()) }; };
const list = async (n?: number) => { const r = await call('/presence', { key: n === undefined ? undefined : key(n) }); return { status: r.status, cache: r.headers.get('cache-control'), retry: r.headers.get('retry-after'), ...(await r.json<any>()) }; };
const raw = (n: number) => db.sqlite.prepare('SELECT * FROM position_presence ORDER BY last_seen_ms, owner_hash').all()[n] as any;
const tick = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); db = new FakeD1(); resetPresenceThrottles(); });
afterEach(() => { db.sqlite.close(); vi.useRealTimers(); });

describe('모양', () => {
  it('판 하나: 순번, 종목, 방향, 배율, 든 시간만 받는다', () => {
    expect(parseBeat(pos(1))).toEqual({ ok: true, b: { seq: 1, market: 'FLY', dir: 1, lev: 100, heldSec: 12 } });
    expect(parseBeat(pos(3, { dir: -1, lev: 200, held_sec: 0, market: 'DTC' }))).toMatchObject({ ok: true, b: { seq: 3, dir: -1, lev: 200, heldSec: 0, market: 'DTC' } });
  });
  it('이름이나 다른 칸이 섞이면 거절한다(받지 않는 것은 저장하지도 않는다)', () => {
    expect(parseBeat({ ...pos(1), name: '다람쥐' })).toEqual({ ok: false, why: 'fields' });
    expect(parseBeat({ ...pos(1), deviceId: 'fof_abcdefgh' })).toEqual({ ok: false, why: 'fields' });
  });
  it('이상한 값은 거절: 순번, 종목, 방향, 배율, 든 시간', () => {
    for (const seq of [0, -1, 1.5, '1', 1e10]) expect(parseBeat(pos(1, { seq }))).toEqual({ ok: false, why: 'seq' });
    expect(parseBeat(pos(1, { market: 'XXX' }))).toEqual({ ok: false, why: 'market' });
    for (const dir of [0, 2, '1']) expect(parseBeat(pos(1, { dir }))).toEqual({ ok: false, why: 'dir' });
    for (const lev of [0, 201, 1.5, NaN]) expect(parseBeat(pos(1, { lev }))).toEqual({ ok: false, why: 'lev' });
    for (const held_sec of [-1, 0.5, Infinity, '9', PRESENCE.maxHeldSec + 1]) expect(parseBeat(pos(1, { held_sec }))).toEqual({ ok: false, why: 'held' });
    expect(parseBeat(null)).toEqual({ ok: false, why: 'body' });
  });
  it('비밀값은 Authorization: Bearer 로만, 43~64자', () => {
    const req = (h?: string) => new Request('http://x/', h === undefined ? undefined : { headers: { authorization: h } });
    expect(bearer(req('Bearer ' + key(1)))).toBe(key(1));
    expect(bearer(req('Bearer ' + 'a'.repeat(64)))).toBe('a'.repeat(64));
    for (const h of [undefined, '', 'Bearer short', 'Basic ' + key(1), 'Bearer ' + 'a'.repeat(65), 'Bearer ' + 'a'.repeat(42) + '!']) expect(bearer(req(h))).toBeNull();
  });
  it('별명은 숲 낱말 둘을 붙인 것. 숫자는 겹칠 때만 붙는다', () => {
    const a = makeAlias(() => 0);
    expect(a).toMatch(/^[가-힣]{3,9}$/);
    expect(makeAlias(() => 0.999)).not.toBe(a);
    expect(makeAlias(() => 0, true)).toMatch(/^[가-힣]{3,9} \d{2}$/);
  });
  it('1분 한도: 넘으면 기다릴 초를 돌려주고, 1분이 지나면 다시 받는다', () => {
    const t = new Throttle(3);
    expect([t.take(1000), t.take(2000), t.take(3000)]).toEqual([0, 0, 0]);
    expect(t.take(31_000)).toBe(30);
    expect(t.take(60_999)).toBe(1);
    expect(t.take(61_000)).toBe(0);
  });
  it('쏠림 집계: 종목마다 롱과 숏의 수', () => {
    expect(crowdOf([{ market: 'FLY', dir: 1, n: 4 }, { market: 'FLY', dir: -1, n: 1 }, { market: 'DTC', dir: -1, n: 2 }])).toEqual({ FLY: { long: 4, short: 1 }, DTC: { long: 0, short: 2 } });
  });
});

describe('판을 올리고 읽는다', () => {
  it('첫 판은 순번 1로 한 줄을 만든다. 남에게는 보이고 나에게는 안 보인다. 쏠림에는 나도 센다', async () => {
    const a = await beat(1, 1);
    expect(a).toMatchObject({ status: 200, ok: true });
    expect(a.alias).toMatch(/^[가-힣]{3,9}( \d{2})?$/);
    const seen = await list(2);
    expect(seen.cache).toBe('no-store');
    expect(seen.rows).toEqual([{ alias: a.alias, market: 'FLY', dir: 1, lev: 100, heldSec: 12, ttlMs: PRESENCE.ttlMs }]);
    expect(seen.crowd).toEqual({ FLY: { long: 1, short: 0 } });
    const mine = await list(1);
    expect(mine.rows).toEqual([]);
    expect(mine.crowd).toEqual({ FLY: { long: 1, short: 0 } });
    // 이름표 없이 읽어도 된다(판을 안 든 손님)
    expect((await list()).rows).toHaveLength(1);
  });

  it('비밀값은 저장하지 않는다(해시만). 이름, 기기 번호 칸은 없다', async () => {
    await beat(1, 1);
    const row = raw(0);
    expect(Object.keys(row).sort()).toEqual(['alias', 'closed', 'dir', 'held_sec', 'last_seen_ms', 'lev', 'market', 'owner_hash', 'seq', 'win_n', 'win_start_ms']);
    expect(row.owner_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(key(1));
  });

  it('받은 지 150초가 안 된 줄만 보인다: 149,999ms 는 보이고 150,000ms 는 사라진다', async () => {
    await beat(1, 1);
    tick(PRESENCE.ttlMs - 1);
    const near = await list(2);
    expect(near.rows).toHaveLength(1);
    expect(near.rows[0].ttlMs).toBe(1);
    expect(near.crowd.FLY.long).toBe(1);
    tick(1);
    expect(await list(2)).toMatchObject({ rows: [], crowd: {} });
  });

  it('순번이 커야 바뀐다. 같은 순번은 그대로 성공, 옛 순번은 수명을 늘리지 않는다', async () => {
    const a = await beat(1, 1);
    tick(20_000);
    expect(await beat(1, 2, { market: 'DTC', dir: -1, lev: 50, held_sec: 3 })).toMatchObject({ status: 200, ok: true, alias: a.alias });
    expect((await list(2)).rows[0]).toMatchObject({ alias: a.alias, market: 'DTC', dir: -1, lev: 50, heldSec: 3, ttlMs: PRESENCE.ttlMs });
    tick(20_000);
    // 같은 순번이 다시 왔다(재전송): 성공이라 답하지만 아무것도 안 바뀐다
    expect(await beat(1, 2, { market: 'FLY' })).toMatchObject({ status: 200, ok: true, alias: a.alias });
    expect(await beat(1, 1)).toMatchObject({ status: 409, ok: false, why: 'stale' });
    expect((await list(2)).rows[0]).toMatchObject({ market: 'DTC', ttlMs: PRESENCE.ttlMs - 20_000 });
  });

  it('줄이 없는데 순번이 1이 아니면 받지 않는다(정리된 뒤에는 새로 시작해야 한다)', async () => {
    expect(await beat(1, 5)).toMatchObject({ status: 409, ok: false, why: 'gone' });
    expect((await list()).rows).toEqual([]);
  });

  it('끊겼다가 돌아오면 같은 줄이 다시 살아난다', async () => {
    await beat(1, 1);
    tick(PRESENCE.ttlMs + 30_000);
    expect((await list(2)).rows).toEqual([]);
    expect(await beat(1, 2)).toMatchObject({ status: 200, ok: true });
    expect((await list(2)).rows).toHaveLength(1);
  });

  it('이름표가 없거나 모양이 틀리면 401, 몸이 틀리면 400', async () => {
    expect((await call('/presence/beat', { body: pos(1) })).status).toBe(401);
    expect((await call('/presence/beat', { key: 'short', body: pos(1) })).status).toBe(401);
    expect((await call('/presence/close', { body: { seq: 2 } })).status).toBe(401);
    const bad = await call('/presence/beat', { key: key(1), body: pos(1, { market: 'XXX' }) });
    expect([bad.status, await bad.json()]).toEqual([400, { ok: false, why: 'market' }]);
    expect((await call('/presence/close', { key: key(1), body: { seq: 0 } })).status).toBe(400);
  });

  it('허락한 출처가 아니면 쓰지 못한다. 사전 요청은 authorization 을 허락한다', async () => {
    expect((await call('/presence/beat', { key: key(1), body: pos(1), origin: 'https://evil.example' })).status).toBe(403);
    expect((await call('/presence/beat', { key: key(1), body: pos(1), origin: null })).status).toBe(403);
    expect((await call('/presence/close', { key: key(1), body: { seq: 2 }, origin: 'https://evil.example' })).status).toBe(403);
    expect((await list()).rows).toEqual([]);
    const pre = await call('/presence/beat', { method: 'OPTIONS' });
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-headers')).toMatch(/authorization/);
  });
});

describe('판을 내린다', () => {
  it('닫으면 바로 사라지고 공개 칸이 비워진다. 같은 닫기를 또 보내도 성공', async () => {
    await beat(1, 1);
    expect(await close(1, 2)).toMatchObject({ status: 200, ok: true });
    expect(await list(2)).toMatchObject({ rows: [], crowd: {} });
    expect(raw(0)).toMatchObject({ alias: '', market: '', dir: 0, lev: 0, held_sec: 0, closed: 1, seq: 2 });
    expect(await close(1, 2)).toMatchObject({ status: 200, ok: true });
    expect(await close(1, 9)).toMatchObject({ status: 200, ok: true });
  });

  it('닫은 뒤에 늦게 도착한 판은 줄을 되살리지 못한다', async () => {
    await beat(1, 1);
    await close(1, 3);
    expect(await beat(1, 2)).toMatchObject({ status: 409, ok: false, why: 'closed' });
    expect(await beat(1, 4)).toMatchObject({ status: 409, ok: false, why: 'closed' });
    expect((await list()).rows).toEqual([]);
  });

  it('닫기가 첫 판보다 먼저 와도 표식이 남아, 뒤늦은 첫 판을 막는다', async () => {
    expect(await close(1, 2)).toMatchObject({ status: 200, ok: true });
    expect(await beat(1, 1)).toMatchObject({ status: 409, why: 'closed' });
    expect((await list()).rows).toEqual([]);
  });

  it('옛 순번의 닫기는 열린 줄을 닫지 못한다', async () => {
    await beat(1, 1);
    tick(15_000);
    await beat(1, 5);
    expect(await close(1, 3)).toMatchObject({ status: 409, ok: false, why: 'stale' });
    expect((await list(2)).rows).toHaveLength(1);
  });

  it('남의 비밀값으로는 내 줄을 바꾸지도 닫지도 못한다', async () => {
    const a = await beat(1, 1);
    await close(2, 9);
    expect(await beat(2, 1, { market: 'DTC' })).toMatchObject({ status: 409 });
    expect((await list()).rows).toEqual([expect.objectContaining({ alias: a.alias, market: 'FLY' })]);
  });
});

describe('한도와 정리', () => {
  it('비밀값 하나는 1분에 여섯 번까지. 넘으면 429 와 기다릴 초, 닫기는 막히지 않는다', async () => {
    for (let s = 1; s <= PRESENCE.beatsPerMin; s++) { expect((await beat(1, s)).status).toBe(200); tick(1000); }
    const over = await beat(1, 7, { market: 'DTC' });
    expect(over).toMatchObject({ status: 429, ok: false, why: 'tooSoon' });
    expect(Number(over.retry)).toBe(54);
    expect((await list(2)).rows[0].market).toBe('FLY');
    tick(54_000);
    expect((await beat(1, 7, { market: 'DTC' })).status).toBe(200);
    // 한도에 걸린 채로도 닫을 수 있다
    for (let s = 8; s <= 12; s++) await beat(1, s);
    expect((await beat(1, 13)).status).toBe(429);
    expect(await close(1, 14)).toMatchObject({ status: 200, ok: true });
  });

  it('스무 명까지, 최근에 온 순서로. 쏠림은 전부 센다', async () => {
    for (let n = 0; n < 23; n++) { await beat(n, 1, { dir: n % 4 === 0 ? -1 : 1, lev: n + 1 }); tick(100); }
    const seen = await list();
    expect(seen.rows).toHaveLength(PRESENCE.listMax);
    expect(seen.rows.map((r: any) => r.lev)).toEqual(Array.from({ length: 20 }, (_, i) => 23 - i));
    expect(seen.crowd).toEqual({ FLY: { long: 17, short: 6 } });
    expect(new Set(seen.rows.map((r: any) => r.alias)).size).toBe(20);
  });

  it('닫혔거나 끊긴 지 10분이 넘은 줄은 조금씩 지운다', async () => {
    await beat(1, 1);
    await beat(2, 1);
    await close(2, 2);
    tick(PRESENCE.pruneAfterMs - 1);
    await beat(3, 1);
    expect(await presencePrune(db as unknown as D1Database, Date.now())).toBe(0);
    tick(2);
    expect(await presencePrune(db as unknown as D1Database, Date.now())).toBe(2);
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM position_presence').get()!.n).toBe(1);
    // 정리된 뒤에는 순번 1만 새 줄을 만든다
    expect(await beat(1, 2)).toMatchObject({ status: 409, why: 'gone' });
    expect((await beat(1, 1)).status).toBe(200);
  });

  it('전체 한도: 읽기는 1분에 600번, 새 줄은 120개. 넘으면 D1 에 닿기 전에 429', async () => {
    for (let i = 0; i < PRESENCE.getPerMin; i++) expect((await call('/presence')).status).toBe(200);
    const over = await list();
    expect(over.status).toBe(429);
    expect(Number(over.retry)).toBeGreaterThan(0);
    tick(60_000);
    expect((await list()).status).toBe(200);
    for (let n = 0; n < PRESENCE.newPerMin; n++) expect((await beat(100 + n, 1)).status).toBe(200);
    expect(await beat(999, 1)).toMatchObject({ status: 429, why: 'busy' });
    // 이미 있는 줄의 갱신은 새 줄 한도에 안 걸린다
    tick(1000);
    expect((await beat(100, 2)).status).toBe(200);
  });
});
