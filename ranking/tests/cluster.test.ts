// 합동 청산 호외(재미 확장 5단계): 파산이 아닌 큰 청산 한 건(single_liq)과, 90초 안에 같은 종목 같은 쪽으로 터진 손님들의 묶음.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { CLUSTER, EVENT_LIMITS, SINGLE_LIQ, eventSlot, parseEvent, singleThrottle } from '../src/events';
import { LIMITS } from '../src/verify';
import { FakeD1 } from './fakeD1';

const T0 = Date.parse('2026-12-08T03:00:00Z');
let db: FakeD1;
const ORIGIN = 'http://localhost';
const request = (path: string, body?: unknown, origin: string | null = ORIGIN) => worker.fetch(new Request('http://localhost' + path,
  body ? { method: 'POST', body: JSON.stringify(body), headers: origin ? { origin } : {} } : undefined),
  { DB: db as unknown as D1Database, ALLOWED_ORIGINS: ORIGIN });
const dev = (n: number) => 'fof_device_' + String(n).padStart(4, '0');
const single = (n: number, over: Record<string, unknown> = {}) => ({ deviceId: dev(n), name: '다람쥐 #' + String(n).padStart(4, '0'), cause: 'single_liq', coin: 'FLY', dir: 1, lev: 100, loss: 30_000, lite: true, ...over });
const bust = (n: number, over: Record<string, unknown> = {}) => ({ deviceId: dev(n), name: '몰빵다람쥐 #' + String(n).padStart(4, '0'), cause: 'liq', coin: 'FLY', dir: 1, lev: 200, loss: 84_000, peak: 120_000, ending: '딱 맞는 드럼통', lite: true, ...over });
const post = async (body: unknown, origin: string | null = ORIGIN) => { const r = await request('/event', body, origin); return { status: r.status, ...(await r.json<any>()) }; };
const recent = async () => (await request('/recent')).json<any>();
const tick = (ms: number) => vi.setSystemTime(Date.now() + ms);

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(T0); db = new FakeD1(); singleThrottle.reset(); });
afterEach(() => { db.sqlite.close(); vi.useRealTimers(); });

describe('큰 청산 한 건의 모양', () => {
  it('50배 이상, 잃은 증거금 2만 이상, 종목과 쪽이 있어야 한다', () => {
    const p = parseEvent(single(1));
    expect(p).toEqual({ ok: true, e: { deviceId: dev(1), name: '다람쥐 #0001', cause: 'single_liq', coin: 'FLY', dir: 1, lev: 100, loss: 30_000, peak: 0, ending: null, lite: true } });
    expect(parseEvent(single(1, { lev: SINGLE_LIQ.minLev, loss: SINGLE_LIQ.minLoss })).ok).toBe(true);
    expect(parseEvent(single(1, { lev: 25 }))).toEqual({ ok: false, why: 'single' });
    expect(parseEvent(single(1, { loss: 19_999 }))).toEqual({ ok: false, why: 'single' });
    expect(parseEvent(single(1, { coin: null }))).toEqual({ ok: false, why: 'single' });
    expect(parseEvent(single(1, { dir: null }))).toEqual({ ok: false, why: 'single' });
    expect(parseEvent(single(1, { lev: null }))).toEqual({ ok: false, why: 'single' });
  });
  it('잃은 돈은 증거금 상한까지만 센다(한 판에 그보다 많이 잃을 수 없다)', () => {
    const p = parseEvent(single(1, { loss: 3e9 }));
    expect(p.ok && p.e.loss).toBe(LIMITS.maxMargin);
    // 파산 소식의 손실은 전과 같다(여러 판의 합일 수 있다)
    const b = parseEvent({ ...single(1, { loss: 3e9 }), cause: 'liq' });
    expect(b.ok && b.e.loss).toBe(3e9);
  });
  it('엔딩 제목과 최고 자산은 받지 않는다(파산이 아니다)', () => {
    const p = parseEvent(single(1, { ending: '딱 맞는 드럼통', peak: 999_999 }));
    expect(p.ok && p.e.ending === null && p.e.peak === 0).toBe(true);
  });
  it('간격은 파산 소식과 따로 잰다: 큰 청산은 30초, 파산은 1분', () => {
    expect(eventSlot({ deviceId: dev(1), cause: 'single_liq' })).toEqual({ key: 's:' + dev(1), gapMs: 30_000 });
    expect(eventSlot({ deviceId: dev(1), cause: 'liq' })).toEqual({ key: dev(1), gapMs: EVENT_LIMITS.minIntervalMs });
    expect(eventSlot({ deviceId: dev(1), cause: 'interest' })).toEqual({ key: dev(1), gapMs: 60_000 });
  });
});

describe('POST /event 와 GET /recent', () => {
  it('큰 청산은 「오늘 망한 자들」에 안 실린다', async () => {
    expect(await post(single(1))).toMatchObject({ status: 200, ok: true });
    expect(await post(bust(2, { cause: 'interest', coin: null, dir: null, lev: null }))).toMatchObject({ status: 200, ok: true });
    const j = await recent();
    expect(j.rows.map((r: any) => r.cause)).toEqual(['interest']);
    expect(j.clusters).toEqual([]);
  });

  it('90초 안에 같은 종목 같은 쪽으로 둘 이상 터지면 묶인다', async () => {
    await post(single(1, { loss: 30_000, lev: 50 }));
    tick(20_000);
    await post(single(2, { loss: 50_000, lev: 200 }));
    tick(20_000);
    await post(single(3, { loss: 40_000, lev: 100 }));
    const j = await recent();
    expect(j.clusters).toEqual([{ coin: 'FLY', dir: 1, count: 3, totalLoss: 120_000, maxLev: 200, latestAt: T0 + 40_000 }]);
    expect(j.rows).toEqual([]);
  });

  it('혼자 터진 것, 다른 쪽, 다른 종목은 묶이지 않는다', async () => {
    await post(single(1));
    await post(single(2, { dir: -1 }));
    await post(single(3, { coin: 'DTC' }));
    expect((await recent()).clusters).toEqual([]);
    await post(single(4, { coin: 'DTC', loss: 20_000 }));
    expect((await recent()).clusters).toEqual([{ coin: 'DTC', dir: 1, count: 2, totalLoss: 50_000, maxLev: 100, latestAt: T0 }]);
  });

  it('청산으로 파산한 손님도 같이 센다. 같은 기기가 두 번 보내도 한 마리, 큰 쪽 손실로', async () => {
    await post(single(1, { loss: 30_000 }));
    await post(bust(1, { loss: 84_000 }));
    expect((await recent()).clusters).toEqual([]);
    tick(5_000);
    await post(bust(2, { loss: 20_000, lev: 100 }));
    const j = await recent();
    expect(j.clusters).toEqual([{ coin: 'FLY', dir: 1, count: 2, totalLoss: 104_000, maxLev: 200, latestAt: T0 + 5_000 }]);
    // 파산 소식은 전처럼 실린다
    expect(j.rows.map((r: any) => r.name)).toEqual(['몰빵다람쥐 #0002', '몰빵다람쥐 #0001']);
  });

  it('이자 미납으로 망한 줄은 묶음에 세지 않는다', async () => {
    await post(single(1));
    await post(bust(2, { cause: 'overdue' }));
    expect((await recent()).clusters).toEqual([]);
  });

  it('90초가 지난 청산은 빠진다: 89,999ms 는 묶이고 90,000ms 는 풀린다', async () => {
    await post(single(1));
    tick(CLUSTER.windowMs - 1);
    await post(single(2));
    expect((await recent()).clusters).toHaveLength(1);
    tick(1);
    expect((await recent()).clusters).toEqual([]);
  });

  it('여러 묶음은 최근 것부터', async () => {
    await post(single(1, { coin: 'DTC' }));
    await post(single(2, { coin: 'DTC' }));
    tick(10_000);
    await post(single(3, { dir: -1 }));
    await post(single(4, { dir: -1 }));
    expect((await recent()).clusters.map((c: any) => [c.coin, c.dir])).toEqual([['FLY', -1], ['DTC', 1]]);
  });

  it('한 기기의 큰 청산은 30초에 하나. 바로 이어진 파산 소식은 막지 않는다', async () => {
    expect((await post(single(1))).status).toBe(200);
    tick(29_999);
    expect(await post(single(1))).toMatchObject({ status: 429, ok: false, why: 'tooSoon' });
    expect((await post(bust(1))).status).toBe(200);
    tick(1);
    expect((await post(single(1))).status).toBe(200);
    // 파산 소식은 전처럼 1분에 하나
    tick(30_000);
    expect(await post(bust(1))).toMatchObject({ status: 429, why: 'tooSoon' });
    tick(30_000);
    expect((await post(bust(1))).status).toBe(200);
  });

  it('모양이 틀린 큰 청산은 저장하지 않는다', async () => {
    expect(await post(single(1, { lev: 10 }))).toMatchObject({ status: 400, ok: false, why: 'single' });
    expect(db.sqlite.prepare('SELECT COUNT(*) AS n FROM events').get()!.n).toBe(0);
  });
});

describe('묶음을 꾸며 내기 어렵게', () => {
  it('큰 청산 한 건은 허락한 출처에서 온 것만 받는다. 파산 소식은 전과 같다', async () => {
    expect(await post(single(1), 'https://evil.example')).toMatchObject({ status: 403, ok: false, why: 'origin' });
    expect(await post(single(1), null)).toMatchObject({ status: 403, why: 'origin' });
    expect((await recent()).clusters).toEqual([]);
    expect((await post(bust(1), null)).status).toBe(200);
    expect((await post(single(1))).status).toBe(200);
  });
  it('묶음의 손실은 기기마다 증거금 상한까지만 더한다(파산 소식의 큰 숫자로 부풀릴 수 없다)', async () => {
    await post(bust(1, { loss: 3e9 }));
    await post(bust(2, { loss: 3e9 }));
    expect((await recent()).clusters).toEqual([{ coin: 'FLY', dir: 1, count: 2, totalLoss: 2 * LIMITS.maxMargin, maxLev: 200, latestAt: T0 }]);
  });
  it('큰 청산은 전체로 1분에 정한 수까지만 받는다(넘으면 잠깐 기다리라고 한다)', async () => {
    for (let i = 0; i < SINGLE_LIQ.perMin; i++) expect((await post(single(i + 1))).status).toBe(200);
    const r = await request('/event', single(9000));
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ ok: false, why: 'busy' });
    expect(Number(r.headers.get('retry-after'))).toBeGreaterThan(0);
    // 파산 소식은 이 한도와 상관없다
    expect((await post(bust(9001))).status).toBe(200);
    tick(60_000);
    expect((await post(single(9000))).status).toBe(200);
  });
  it('서버의 지금 시각을 같이 준다(게임의 시계가 틀려도 묶음이 얼마나 지났는지 알 수 있게)', async () => {
    await post(single(1));
    await post(single(2));
    tick(20_000);
    const j = await recent();
    expect(j.now).toBe(T0 + 20_000);
    expect(j.now - j.clusters[0].latestAt).toBe(20_000);
  });
  it('기다릴 초를 브라우저가 읽을 수 있게 내보낸다', async () => {
    const r = await request('/recent');
    expect(r.headers.get('access-control-expose-headers')).toBe('retry-after');
  });
});
