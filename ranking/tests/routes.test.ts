import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import worker from '../src/index';
import { FakeD1 } from './fakeD1';

const monday = Date.parse('2026-12-06T15:00:00Z');
let db: FakeD1;
const request = (path: string, body?: unknown) => worker.fetch(new Request('http://localhost' + path,
  body ? { method: 'POST', body: JSON.stringify(body) } : undefined),
  { DB: db as unknown as D1Database, ALLOWED_ORIGINS: 'http://localhost' });
const read = async (path: string) => (await request(path)).json<any>();
const trade = (deviceId: string, value: number, exitTs = Date.now()) => ({
  board: 'pnl', deviceId, name: deviceId, value, detail: { market: 'FLY', dir: 1, lev: 100,
    margin: value * 100, entryTs: exitTs - 60_000, exitTs, roe: 1, pnl: value },
});
const send = async (device: string, value: number, exit?: number) => (await request('/submit', trade(device, value, exit))).json<any>();
const me = (device: string) => read('/week/me?deviceId=' + device);
const device = 'forest_a';
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(monday); db = new FakeD1(); });
afterEach(() => { db.sqlite.close(); vi.useRealTimers(); });

describe('주간 전광판 경로', () => {
  it('검증한 한 판을 두 판에 적고, 낮거나 같은 값은 기록 시각도 보존한다', async () => {
    expect(await send(device, 500)).toMatchObject({ rank: 1, week: { rank: 1, prevRank: null, kept: false, best: 500 } });
    const rows = (await read('/week')).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0].detail).toEqual(trade(device, 500).detail);
    for (const value of [450, 500]) {
      vi.setSystemTime(Date.now() + 10_000);
      expect(await send(device, value)).toMatchObject({ kept: true, week: { kept: true, best: 500, prevRank: 1 } });
      expect((await read('/week')).rows).toEqual(rows);
    }
    expect((await read('/top?board=pnl')).rows).toEqual(rows);
  });

  it('전체 기록보다 낮은 새 주의 첫 승리도 남는다', async () => {
    vi.setSystemTime(monday - 10_000);
    await send(device, 900);
    vi.setSystemTime(monday);
    expect(await send(device, 300)).toMatchObject({ kept: true, best: 900, week: { key: '2026-12-07', best: 300, kept: false } });
    expect((await read('/week?week=2026-11-30')).rows[0].value).toBe(900);
  });

  it('동시에 같은 판을 내도 주간 줄과 첫 등수 변화는 하나', async () => {
    const replies = await Promise.all([send(device, 120), send(device, 120)]);
    expect(replies.filter(r => r.week && !r.week.kept)).toHaveLength(1);
    expect(replies).toContainEqual({ ok: false, why: 'tooSoon' });
    expect((await read('/week')).rows).toHaveLength(1);
    expect((await me(device)).me).toMatchObject({ rank: 1, value: 120 });
  });

  it('동점은 공동 등수, 윗줄은 바로 앞선 금액, 처음 온 손님에게는 맨 아랫줄', async () => {
    expect(await me(device)).toMatchObject({ me: null, above: null, bottom: null });
    for (const [id, value] of [['forest_c', 500], ['forest_b', 500], [device, 300], ['forest_d', 800]] as const) {
      vi.setSystemTime(Date.now() + 1000);
      await send(id, value);
    }
    expect((await read('/week')).rows.map((r: any) => [r.rank, r.name])).toEqual([[1, 'forest_d'], [2, 'forest_c'], [2, 'forest_b'], [4, device]]);
    expect(await me(device)).toMatchObject({ me: { rank: 4 }, above: { rank: 2, value: 500, name: 'forest_b' } });
    expect(await me('forest_b')).toMatchObject({ above: { rank: 1, value: 800 } });
    expect((await me('forest_d')).above).toBeNull();
    expect(await me('newcomer')).toMatchObject({ me: null, above: null, bottom: { rank: 4, value: 300 } });
    vi.setSystemTime(Date.now() + 10_000);
    expect(await send(device, 501)).toMatchObject({ week: { rank: 2, prevRank: 4 } });
    expect((await read('/week?limit=1')).rows).toHaveLength(1);
  });

  it('유예가 끝나면 지난주 목록은 확정되고 늦은 판은 전체 기록에만 남는다', async () => {
    vi.setSystemTime(monday + 299_999);
    expect(await send(device, 200, monday - 1)).toMatchObject({ week: { key: '2026-11-30' } });
    const path = '/week?week=2026-11-30';
    const pending = await read(path);
    expect(pending.final).toBe(false);
    vi.setSystemTime(monday + 300_000);
    expect(await send('forest_b', 600, monday - 5)).toMatchObject({ rank: 1, week: null });
    expect(await read(path)).toEqual({ ...pending, final: true });
    expect((await read('/week')).rows).toHaveLength(0);
  });

  it('거절된 거래는 들어가지 않으며, 개인 조회는 캐시하지 않는다', async () => {
    const bad = trade(device, 500);
    bad.detail.roe = 5000;
    expect((await request('/submit', bad)).status).toBe(422);
    expect((await read('/week')).rows).toHaveLength(0);
    expect((await request('/week')).headers.get('cache-control')).toContain('max-age=15');
    expect((await request('/week/me?deviceId=' + device)).headers.get('cache-control')).toBe('no-store');
    expect((await request('/week/me')).status).toBe(400);
    for (const key of ['2026-12-08', '2026-02-30', 'x']) expect((await request('/week?week=' + key)).status).toBe(400);
  });
});

describe('오늘 전광판', () => {
  const a = 'forest_a', b = 'forest_b', c = 'forest_c';
  const round = (deviceId: string, roundId: string, pnl: number, margin: number, exitTs = Date.now()) => {
    const body = trade(deviceId, pnl, exitTs);
    return { ...body, roundId, detail: { ...body.detail, margin, roe: pnl / margin * 100 } };
  };
  const post = async (body: ReturnType<typeof round>) => (await request('/submit', body)).json<any>();
  const tick = () => vi.setSystemTime(Date.now() + 10_000);

  const opensAt = monday + 8 * 3_600_000;
  const closesAt = monday + 22 * 3_600_000;
  const mine = (id: string) => read('/day/me?deviceId=' + id);
  beforeEach(() => vi.setSystemTime(opensAt + 60_000));

  it('손실과 본전, 최고보다 낮은 승리까지 순손익과 판 수에 더한다', async () => {
    await post(round(a, 'one', 900, 50_000));
    await post(round(b, 'one', 600, 12_000));
    tick();
    expect(await post(round(a, 'two', -400, 2000))).toMatchObject({
      week: null, day: { prevRank: 1, rank: 2 },
    });
    expect(await mine(a)).toMatchObject({ me: { rank: 2 }, above: { name: b, rank: 1 } });
    tick();
    await post(round(a, 'three', 0, 4000));
    tick();
    expect(await post(round(a, 'four', 200, 4000))).toMatchObject({ kept: true, week: { kept: true } });
    expect((await read('/day')).rows).toEqual([
      { rank: 1, name: a, pnl: 700, rounds: 4 }, { rank: 2, name: b, pnl: 600, rounds: 1 },
    ]);
    expect((await read('/week')).rows[0].value).toBe(900);
    expect((await read('/top?board=pnl')).rows[0].value).toBe(900);
  });

  it('공동 1위 다음은 3위, 내 윗줄은 동점이어도 목록의 바로 앞줄', async () => {
    for (const id of [b, a, c]) await post(round(id, 'one', id === c ? -5 : 10, 1000));
    expect((await read('/day')).rows.map((r: any) => [r.rank, r.name])).toEqual([[1, a], [1, b], [3, c]]);
    expect(await mine(a)).toMatchObject({ above: null });
    expect(await mine(b)).toMatchObject({ me: { rank: 1 }, above: { rank: 1, name: a } });
    expect(await mine(c)).toMatchObject({ me: { rank: 3 }, above: { rank: 1, name: b } });
    expect(await mine('new_device')).toMatchObject({ me: null, above: null });
    expect((await read('/week')).rows).toHaveLength(2);
  });

  it('동시 제출, 다른 판의 수익률 제출, 재시도와 개명은 한 번만 센다', async () => {
    const body = round(a, 'one', 100, 1000);
    await Promise.all([post(body), post(body)]);
    tick();
    expect(await post({ ...body, name: '밤나무' })).toMatchObject({ ok: true, day: null });
    tick();
    expect((await request('/submit', { ...body, board: 'roe', value: body.detail.roe })).status).toBe(200);
    expect((await read('/day')).rows[0]).toMatchObject({ name: '밤나무', rounds: 1, pnl: 100 });
  });

  it('판 번호가 없는 예전 앱도 같은 기록을 두 번 더하지 않는다', async () => {
    const legacy = trade(a, 10);
    await request('/submit', legacy);
    tick();
    await request('/submit', legacy);
    expect((await read('/day')).rows[0]).toMatchObject({ rounds: 1, pnl: 10 });
  });

  it('08시 정각 진입은 포함하고 1ms 전이나 전날 진입한 판은 빼며 주간은 따로 센다', async () => {
    const body = round(a, 'at-open', 100, 2000, opensAt + 60_000);
    expect(await post(body)).toMatchObject({ day: { date: '2026-12-07', rank: 1, prevRank: null } });
    for (const [deviceId, entryTs] of [[b, opensAt - 1], [c, opensAt - 86_400_000]] as const) {
      const excluded = { ...body, deviceId, detail: { ...body.detail, entryTs } };
      expect(await post(excluded)).toMatchObject({ ok: true, week: { best: 100 }, day: null });
    }
    expect((await read('/day')).rows).toHaveLength(1);
  });

  it('22시부터 최종판을 보이고 22시 전 정리한 판만 22시 05분 직전까지 받는다', async () => {
    vi.setSystemTime(closesAt - 1);
    expect((await read('/day')).final).toBe(false);
    vi.setSystemTime(closesAt);
    expect((await read('/day')).final).toBe(true);
    for (const [id, ms] of [[a, 0], [b, 1]] as const) {
      vi.setSystemTime(closesAt + ms);
      expect(await post(round(id, 'outside', 400, 4000, closesAt + ms))).toMatchObject({ ok: true, day: null });
    }
    vi.setSystemTime(closesAt + 299_999);
    expect(await post(round(a, 'late', -5, 1000, closesAt - 1))).toMatchObject({ day: { date: '2026-12-07', rank: 1 } });
    vi.setSystemTime(closesAt + 300_000);
    expect(await post(round(b, 'too-late', 40, 1000, closesAt - 1))).toMatchObject({ ok: true, day: null });
    const finalBoard = await read('/day');
    expect(finalBoard).toMatchObject({ date: '2026-12-07', final: true, rows: [{ pnl: -5 }] });
    for (const at of [monday + 86_400_000, opensAt + 86_400_000 - 1]) {
      vi.setSystemTime(at);
      expect(await read('/day')).toEqual(finalBoard);
      expect(await mine(a)).toMatchObject({ date: '2026-12-07', final: true, me: { rank: 1, pnl: -5 } });
    }
    vi.setSystemTime(opensAt + 86_400_000);
    expect(await read('/day')).toMatchObject({ date: '2026-12-08', final: false, rows: [] });
    expect(await mine(a)).toMatchObject({ date: '2026-12-08', me: null, above: null });
    expect(await read('/day?date=yesterday')).toEqual(finalBoard);
  });

  it('유예 안에 접수하면 봉 검사가 마감 뒤 끝나도 집계한다', async () => {
    const received = closesAt + 299_999;
    vi.setSystemTime(received);
    const body = round(a, 'slow', 100, 2000, closesAt - 1);
    body.detail.market = 'DTC';
    const market = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      vi.setSystemTime(received + 2000);
      return Response.json([{ t: closesAt - 60_000, h: '101', l: '100' }]);
    });
    try {
      expect(await post(body)).toMatchObject({ day: { rank: 1 } });
    } finally { market.mockRestore(); }
  });

  it('미래 진입, 역전된 시각, 보유 시간 상한을 넘긴 판은 거절한다', async () => {
    const now = Date.now();
    for (const [id, entryTs, exitTs, why] of [
      [a, now + 1, now + 2, 'time'], [b, now, now, 'time'], [c, now - 7 * 86_400_000 - 1, now, 'hold'],
    ] as const) {
      const body = round(id, 'invalid', 10, 2000, exitTs);
      body.detail.entryTs = entryTs;
      const response = await request('/submit', body);
      expect(response.status).toBe(422);
      expect(await response.json()).toEqual({ ok: false, why });
    }
    expect((await read('/day')).rows).toEqual([]);
  });

  it('거래 모양과 봉 검사에 실패하면 집계하지 않는다', async () => {
    const bad = round(a, 'bad', 100_000, 1000);
    expect((await request('/submit', bad)).status).toBe(422);
    tick();
    expect((await request('/submit', round(a, 'bad-loss', -100_000, 1000))).status).toBe(422);
    tick();
    expect((await request('/submit', { ...bad, roundId: {} })).status).toBe(400);
    expect((await read('/day')).rows).toEqual([]);
    for (const path of ['/day?sort=roe', '/day?date=2026-02-30', '/day/me', '/day/me?sort=other&deviceId=forest_a']) {
      expect((await request(path)).status).toBe(400);
    }
  });
});
