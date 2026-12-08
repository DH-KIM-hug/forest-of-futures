// @vitest-environment happy-dom
// 재미 확장 5단계(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 5번): 숲 단타방의 실제 손님 쏠림과 합동 청산 호외.
//   - 내가 든 판 하나를 올리고(가장 최근에 연 판), 닫으면 내린다. 이름, 기기 번호는 보내지 않는다.
//   - 쏠림은 그 종목에 실제로 열린 판이 셋 이상일 때만 보인다. 마을 사람의 숫자는 섞지 않는다.
//   - 큰 청산(50배 이상, 2만 이상) 한 건을 올리고, 90초 안에 같은 쪽으로 여럿이 터지면 알림 줄에 한 줄.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clone } from '../../src/engine/game';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';
import { useGame, type NetInfo } from '../../src/store/gameStore';
import { ForestBoard } from '../../src/ui/proto/ForestBoard';
import { __resetClustersForTest, bigLiqEvent, clusterLine, mineIn, noteClusters, postBigLiq, useBust, type LiqCluster } from '../../src/ui/proto/bustNews';
import { CrowdBar } from '../../src/ui/proto/lite/Crowd';
import { composeEdition } from '../../src/ui/proto/lite/daynoteEdition';
import { useLiteUnlock } from '../../src/ui/proto/lite/liteUnlock';
import { BEAT_MS, HELD_MAX, MIN_GAP_MS, OFF_MS, Publisher, crowdShare, guestLine, liveGuests, loadGuests, makeSecret, pollGuests, shownPosition, tabGate, usePresence, type PresenceIo, type Shown } from '../../src/ui/proto/presence';
import { useProto } from '../../src/ui/proto/protoStore';
import { __resetRankingForTest, __setBigLiqSenderForTest, observe } from '../../src/ui/proto/ranking';
import { A, openFutures, tickN } from '../engine/helpers';
import client from '../../ranking/client.json';

const T0 = 1_760_000_000_000;
const live: NetInfo = { source: 'hl', conn: 'open', market: 'open', stale: false, everConnected: true, away: null };
const base = (): GameState => { const g = createLiteGame({ seed: 7, prices: { DTC: 100, BTH: 100, SMS: 100, MDT: 100, JQQ: 100, FLY: 100 } }); liteAfterLoan(g); return g; };
const open = (g: GameState, market: string, dir: 1 | -1, lev: number, marginPct = 10) => expect(A(g, { type: 'open', market, dir, lev, marginPct, sl: null, tp: null }).ok).toBe(true);

let root: Root | null = null;
let host: HTMLDivElement | null = null;
function mount(node: React.ReactNode): HTMLDivElement {
  host = document.createElement('div');
  host.className = 'pr lite';
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => { root!.render(node); });
  return host;
}
/** 시험이 부른 바깥 주소. 시험은 밖으로 나가지 않는다: 적기만 하고 끊긴 것처럼 던진다 */
const netCalls: string[] = [];
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  // 단타방과 호외를 켠 뒤로(U-85) 단타방을 열거나 큰 청산을 올리면 운영 워커를 부른다. 시험 결과가 운영 자료에 기대지 않게 막는다
  netCalls.length = 0;
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    netCalls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    throw new TypeError('시험은 밖으로 나가지 않는다');
  }));
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  usePresence.setState({ state: 'off', rows: [], crowd: {}, at: 0 });
  useBust.setState({ rows: [], at: 0, cluster: null });
  useProto.setState({ toast: null, forest: null });
  __resetClustersForTest();
});
afterEach(() => {
  act(() => { root?.unmount(); });
  host?.remove();
  root = null; host = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('내가 든 판 하나', () => {
  it('판이 없으면 없다. 길잡이 판은 올리지 않는다', () => {
    const g = base();
    expect(shownPosition(g.run)).toBeNull();
    open(g, 'DTC', 1, 25);
    g.run.positions.DTC.tut = true;
    expect(shownPosition(g.run)).toBeNull();
  });
  it('여러 판이면 가장 최근에 연 판. 같은 때 열었으면 종목 이름 순', () => {
    const g = base();
    open(g, 'DTC', 1, 25);
    open(g, 'BTH', -1, 50);
    expect(shownPosition(g.run)).toMatchObject({ market: 'BTH', dir: -1, lev: 50, heldSec: 0 });
    g.run.positions.DTC.openTick = g.run.tick + 5;
    g.run.tick += 65;
    expect(shownPosition(g.run)).toMatchObject({ market: 'DTC', dir: 1, lev: 25, heldSec: 60 });
  });
  it('값이 움직이거나 반만 익절해도 같은 판이다. 쪽이나 배율이 바뀌면 다른 판', () => {
    const g = base();
    open(g, 'DTC', 1, 25);
    const k = shownPosition(g.run)!.key;
    g.run.prices.DTC = 101; g.run.tick += 30; g.run.positions.DTC.margin /= 2;
    expect(shownPosition(g.run)!.key).toBe(k);
    g.run.positions.DTC.dir = -1;
    expect(shownPosition(g.run)!.key).not.toBe(k);
  });
  it('든 시간은 이레까지만 적는다(서버가 받는 한도. 넘겨 보내면 줄이 통째로 거절된다)', () => {
    const g = base();
    open(g, 'DTC', 1, 25);
    g.run.tick += 900_000;
    expect(shownPosition(g.run)!.heldSec).toBe(HELD_MAX);
    expect(HELD_MAX).toBe(7 * 86_400);
  });
  it('끝난 생은 올리지 않는다', () => {
    const g = base();
    open(g, 'DTC', 1, 25);
    g.run.over = true;
    expect(shownPosition(g.run)).toBeNull();
  });
});

describe('판을 올리는 쪽', () => {
  const calls: any[] = [];
  let shown: Shown | null = null;
  let reply: (c: any) => { status: number; body?: any; retry?: number } = () => ({ status: 200, body: { ok: true, alias: '솔잎다람쥐' } });
  const io: PresenceIo = {
    beat: async (secret, body) => { const c = { kind: 'beat', secret, body }; calls.push(c); const r = reply(c); return { status: r.status, body: r.body ?? null, retry: r.retry }; },
    close: async (secret, seq, last) => { calls.push({ kind: 'close', secret, seq, last: !!last }); return { status: 200, body: { ok: true } }; },
  };
  const P = { market: 'FLY', dir: 1 as const, lev: 100, heldSec: 3, key: 'FLY:10::1:100' };
  const flush = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
  const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
  let pub: Publisher;
  beforeEach(() => { calls.length = 0; shown = null; reply = () => ({ status: 200, body: { ok: true, alias: '솔잎다람쥐' } }); pub = new Publisher(io, () => shown); });

  it('비밀값은 43자, 만들 때마다 다르다', () => {
    const a = makeSecret();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(makeSecret()).not.toBe(a);
  });

  it('판을 열면 순번 1로 바로 올린다. 보내는 것은 다섯 칸뿐이다', async () => {
    shown = P;
    pub.sync();
    await flush();
    expect(calls).toHaveLength(1);
    expect(calls[0].secret).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(calls[0].body).toEqual({ seq: 1, market: 'FLY', dir: 1, lev: 100, held_sec: 3 });
    expect(pub.alias).toBe('솔잎다람쥐');
  });

  it('같은 판은 값이 움직여도 다시 보내지 않고, 45초마다 한 번만 든 시간을 고쳐 보낸다', async () => {
    shown = P;
    pub.sync();
    await flush();
    for (let i = 0; i < 40; i++) { shown = { ...P, heldSec: 3 + i }; pub.sync(); await wait(1000); }
    expect(calls).toHaveLength(1);
    shown = { ...P, heldSec: 48 };
    await wait(BEAT_MS - 40_000);
    expect(calls).toHaveLength(2);
    expect(calls[1].body).toEqual({ seq: 2, market: 'FLY', dir: 1, lev: 100, held_sec: 48 });
    expect(calls[1].secret).toBe(calls[0].secret);
  });

  it('판이 바뀌면 바로 알린다. 너무 빨리 바뀌면 마지막 것 하나로 합친다', async () => {
    shown = P;
    pub.sync();
    await flush();
    await wait(MIN_GAP_MS);
    shown = { ...P, market: 'DTC', key: 'DTC:40::1:100' };
    pub.sync();
    await flush();
    expect(calls.map((c) => c.body.market)).toEqual(['FLY', 'DTC']);
    // 곧바로 두 번 더 바뀐다: 간격이 찰 때까지 기다렸다가 마지막 것만
    shown = { ...P, market: 'BTH', key: 'BTH:41::1:100' };
    pub.sync();
    shown = { ...P, market: 'MDT', dir: -1, key: 'MDT:42::-1:100' };
    pub.sync();
    await wait(MIN_GAP_MS - 1);
    expect(calls).toHaveLength(2);
    await wait(1);
    expect(calls).toHaveLength(3);
    expect(calls[2].body).toMatchObject({ seq: 3, market: 'MDT', dir: -1 });
  });

  it('마지막 판이 닫히면 내린다. 다음 판은 새 비밀값, 순번 1부터', async () => {
    shown = P;
    pub.sync();
    await flush();
    shown = null;
    pub.sync();
    await flush();
    expect(calls[1]).toMatchObject({ kind: 'close', secret: calls[0].secret, seq: 2 });
    expect(pub.alias).toBeNull();
    await wait(BEAT_MS * 2);
    expect(calls).toHaveLength(2);
    shown = { ...P, key: 'FLY:99::1:100' };
    pub.sync();
    await flush();
    expect(calls[2].body.seq).toBe(1);
    expect(calls[2].secret).not.toBe(calls[0].secret);
  });

  it('화면을 가리면 한 번 내리고(끝까지 보내게), 돌아오면 든 판을 다시 올린다', async () => {
    shown = P;
    pub.sync();
    await flush();
    pub.hide();
    await flush();
    expect(calls[1]).toMatchObject({ kind: 'close', last: true });
    // 가렸다 켰다를 되풀이해도 간격은 지킨다
    pub.sync();
    await wait(MIN_GAP_MS - 1);
    expect(calls).toHaveLength(2);
    await wait(1);
    expect(calls).toHaveLength(3);
    expect(calls[2].body.seq).toBe(1);
  });

  it('경로가 없으면(아직 안 올린 워커) 10분 쉰다. 거래는 막지 않는다', async () => {
    reply = () => ({ status: 404, body: { error: 'not found' } });
    shown = P;
    pub.sync();
    await flush();
    for (let i = 0; i < 5; i++) { pub.sync(); await wait(60_000); }
    expect(calls).toHaveLength(1);
    reply = () => ({ status: 200, body: { ok: true, alias: '이끼토끼' } });
    await wait(OFF_MS);
    pub.sync();
    await flush();
    expect(calls).toHaveLength(2);
    expect(calls[1].body.seq).toBe(1);
  });

  it('서버가 줄을 잊었으면(정리됐다) 새로 시작한다', async () => {
    shown = P;
    pub.sync();
    await flush();
    reply = () => ({ status: 409, body: { ok: false, why: 'gone' } });
    await wait(BEAT_MS);
    expect(calls).toHaveLength(2);
    reply = () => ({ status: 200, body: { ok: true, alias: '안개수달' } });
    await wait(MIN_GAP_MS);
    expect(calls).toHaveLength(3);
    expect(calls[2].body.seq).toBe(1);
    expect(calls[2].secret).not.toBe(calls[0].secret);
    expect(pub.alias).toBe('안개수달');
  });

  it('한도에 걸리면 서버가 말한 만큼 기다린다. 그물이 끊기면 다음 박동에 다시', async () => {
    shown = P;
    pub.sync();
    await flush();
    reply = () => ({ status: 429, body: { ok: false, why: 'tooSoon' }, retry: 30 });
    await wait(BEAT_MS);
    expect(calls).toHaveLength(2);
    reply = () => ({ status: 200, body: { ok: true } });
    await wait(29_999);
    expect(calls).toHaveLength(2);
    await wait(1);
    expect(calls).toHaveLength(3);
    reply = () => { throw new Error('offline'); };
    await wait(BEAT_MS);
    expect(calls).toHaveLength(4);
    reply = () => ({ status: 200, body: { ok: true } });
    await wait(BEAT_MS);
    expect(calls).toHaveLength(5);
    // 한도에 걸린 순번(2)은 서버가 받지 않았으니 다시 쓴다. 끊긴 것(3)은 받았는지 몰라 건너뛴다
    expect(calls.map((c) => c.body.seq)).toEqual([1, 2, 2, 3, 4]);
  });

  it('첫 판이 한도에 걸렸으면 같은 순번으로 다시 보낸다(없는 줄에 순번 2를 보내지 않는다)', async () => {
    reply = () => ({ status: 429, body: { ok: false, why: 'busy' }, retry: 5 });
    shown = P;
    pub.sync();
    await flush();
    reply = () => ({ status: 200, body: { ok: true, alias: '솔잎다람쥐' } });
    await wait(MIN_GAP_MS);
    expect(calls).toHaveLength(2);
    expect(calls[1].body.seq).toBe(1);
    expect(calls[1].secret).toBe(calls[0].secret);
    expect(pub.alias).toBe('솔잎다람쥐');
  });

  it('세 번 내리 못 보내면(받지 않는 서버, 끊긴 그물) 10분 쉰다', async () => {
    reply = () => { throw new Error('blocked'); };
    shown = P;
    pub.sync();
    await flush();
    await wait(BEAT_MS);
    await wait(BEAT_MS);
    expect(calls).toHaveLength(3);
    for (let i = 0; i < 8; i++) { pub.sync(); await wait(60_000); }
    expect(calls).toHaveLength(3);
    reply = () => ({ status: 200, body: { ok: true, alias: '이끼토끼' } });
    await wait(OFF_MS);
    pub.sync();
    await flush();
    expect(calls).toHaveLength(4);
    expect(calls[3].body.seq).toBe(1);
    expect(calls[3].secret).not.toBe(calls[0].secret);
  });

  it('한 번 성공하면 못 보낸 수를 다시 센다', async () => {
    shown = P;
    const fail = () => { throw new Error('offline'); };
    const ok = () => ({ status: 200, body: { ok: true } });
    for (const r of [fail, fail, ok, fail, fail, ok]) { reply = r; if (!calls.length) { pub.sync(); await flush(); } else await wait(BEAT_MS); }
    expect(calls).toHaveLength(6);
    reply = ok;
    await wait(BEAT_MS);
    expect(calls).toHaveLength(7);
  });

  it('박동이 성공할 때마다 알려 준다(합동 청산 소식을 같이 본다)', async () => {
    let beats = 0;
    pub = new Publisher(io, () => shown, { onBeat: () => { beats++; } });
    shown = P;
    pub.sync();
    await flush();
    await wait(BEAT_MS);
    expect(beats).toBe(2);
  });
});

describe('여러 탭: 보이는 탭 하나만 올린다', () => {
  /** 브라우저의 자물쇠 흉내: 한 번에 하나, 온 차례대로 */
  const fakeLocks = () => {
    let held = false;
    const q: (() => void)[] = [];
    const run = (cb: () => unknown): Promise<unknown> => { held = true; return Promise.resolve(cb()).then((v) => { held = false; q.shift()?.(); return v; }); };
    return { request: ((_n: string, cb: () => unknown) => (held ? new Promise((res) => { q.push(() => res(run(cb))); }) : run(cb))) as unknown as LockManager['request'] };
  };
  const tab = (locks: ReturnType<typeof fakeLocks> | undefined) => {
    const t = { visible: true, own: false, gate: null as unknown as ReturnType<typeof tabGate> };
    t.gate = tabGate(locks, () => t.visible, (v) => { t.own = v; });
    return t;
  };
  const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

  it('먼저 보인 탭이 올린다. 그 탭을 가리면 보이는 다른 탭으로 넘어간다', async () => {
    const locks = fakeLocks();
    const a = tab(locks), b = tab(locks);
    a.gate.show(); b.gate.show();
    await settle();
    expect([a.own, b.own]).toEqual([true, false]);
    a.visible = false; a.gate.hide();
    await settle();
    expect([a.own, b.own]).toEqual([false, true]);
    // 가려진 탭이 자물쇠를 쥐고 있지 않으니, 돌아와도 지금 올리는 탭을 밀어내지 않는다
    a.visible = true; a.gate.show();
    await settle();
    expect([a.own, b.own]).toEqual([false, true]);
    b.visible = false; b.gate.hide();
    await settle();
    expect([a.own, b.own]).toEqual([true, false]);
  });
  it('기다리는 사이 가려진 탭은 차례가 와도 넘긴다. 다시 보이면 줄을 선다', async () => {
    const locks = fakeLocks();
    const a = tab(locks), b = tab(locks), c = tab(locks);
    a.gate.show(); b.gate.show(); c.gate.show();
    await settle();
    b.visible = false; b.gate.hide();
    a.visible = false; a.gate.hide();
    await settle();
    expect([a.own, b.own, c.own]).toEqual([false, false, true]);
    b.visible = true; b.gate.show();
    c.visible = false; c.gate.hide();
    await settle();
    expect([a.own, b.own, c.own]).toEqual([false, true, false]);
  });
  it('자물쇠가 없는 브라우저에서는 보이는 동안 올린다', () => {
    const a = tab(undefined);
    a.gate.show();
    expect(a.own).toBe(true);
    a.gate.hide();
    expect(a.own).toBe(false);
  });
  it('가려진 탭은 손님 목록을 읽지 않는다', async () => {
    const list = vi.fn(async () => ({ rows: [], crowd: {} }));
    expect(pollGuests(list, () => true)).toBe(false);
    expect(list).not.toHaveBeenCalled();
    expect(pollGuests(list, () => false)).toBe(true);
    await settle();
    expect(list).toHaveBeenCalledTimes(1);
    expect(usePresence.getState().state).toBe('ok');
  });
});

describe('손님 목록을 읽는 쪽', () => {
  const rows = [
    { alias: '솔잎다람쥐', market: 'FLY', dir: 1, lev: 20, heldSec: 130, ttlMs: 150_000 },
    { alias: '이끼토끼', market: 'DTC', dir: -1, lev: 100, heldSec: 20, ttlMs: 40_000 },
  ];
  it('받은 줄과 쏠림을 둔다. 줄마다 남은 시간이 지나면 사라진다', async () => {
    await loadGuests(async () => ({ rows, crowd: { FLY: { long: 4, short: 1 } } }), null);
    const s = usePresence.getState();
    expect(s.state).toBe('ok');
    expect(s.crowd).toEqual({ FLY: { long: 4, short: 1 } });
    expect(liveGuests(s.rows, T0).map((r) => r.alias)).toEqual(['솔잎다람쥐', '이끼토끼']);
    expect(liveGuests(s.rows, T0 + 40_000).map((r) => r.alias)).toEqual(['솔잎다람쥐']);
    expect(liveGuests(s.rows, T0 + 150_000)).toEqual([]);
  });
  it('못 읽으면 옛 줄을 지우고 끊겼다고 적는다', async () => {
    await loadGuests(async () => ({ rows, crowd: { FLY: { long: 4, short: 1 } } }), null);
    await loadGuests(async () => { throw new Error('timeout'); }, null);
    expect(usePresence.getState()).toMatchObject({ state: 'down', rows: [], crowd: {} });
  });
  it('새 답이 온 뒤에 도착한 옛 답은 버린다', async () => {
    let slow!: (v: unknown) => void;
    const first = loadGuests(() => new Promise((r) => { slow = r; }), null);
    await loadGuests(async () => ({ rows: [rows[1]], crowd: {} }), null);
    slow({ rows, crowd: { FLY: { long: 9, short: 9 } } });
    await first;
    expect(usePresence.getState().rows.map((r) => r.alias)).toEqual(['이끼토끼']);
    expect(usePresence.getState().crowd).toEqual({});
  });
  it('모양이 이상한 줄은 버린다(모르는 종목, 긴 이름, 꺾쇠)', async () => {
    await loadGuests(async () => ({ rows: [rows[0], { ...rows[0], market: 'XXX' }, { ...rows[0], alias: 'x'.repeat(40) }, { ...rows[0], alias: '<b>' }, { ...rows[0], dir: 0 }, null], crowd: { XXX: { long: 5, short: 5 }, FLY: { long: 'a', short: 1 } } }), null);
    expect(usePresence.getState().rows).toHaveLength(1);
    expect(usePresence.getState().crowd).toEqual({});
  });
  it('한 줄: 종목, 쪽, 배율, 든 시간(1분이 안 되면 방금)', () => {
    expect(guestLine({ market: 'FLY', dir: 1, lev: 20, heldSec: 130 })).toEqual({ pos: '날다람쥐 롱 20배', held: '2분째' });
    expect(guestLine({ market: 'DTC', dir: -1, lev: 100, heldSec: 59 })).toMatchObject({ held: '방금' });
  });
});

describe('쏠림', () => {
  it('열린 판이 셋이 안 되면 없다(숨긴다)', () => {
    expect(crowdShare({ FLY: { long: 2, short: 0 } }, 'FLY')).toBeNull();
    expect(crowdShare({ FLY: { long: 1, short: 1 } }, 'FLY')).toBeNull();
    expect(crowdShare({}, 'FLY')).toBeNull();
    expect(crowdShare(undefined, 'FLY')).toBeNull();
  });
  it('셋부터 보인다. 롱과 숏을 더하면 100', () => {
    expect(crowdShare({ FLY: { long: 2, short: 1 } }, 'FLY')).toEqual({ n: 3, longPct: 67, shortPct: 33 });
    expect(crowdShare({ FLY: { long: 7, short: 2 } }, 'FLY')).toEqual({ n: 9, longPct: 78, shortPct: 22 });
    expect(crowdShare({ FLY: { long: 0, short: 5 } }, 'FLY')).toEqual({ n: 5, longPct: 0, shortPct: 100 });
  });
  it('막대는 셋 이상일 때만 그려진다', () => {
    usePresence.setState({ state: 'ok', crowd: { FLY: { long: 7, short: 2 }, DTC: { long: 1, short: 1 } } });
    const el = mount(<><CrowdBar market="FLY" /><CrowdBar market="DTC" /></>);
    expect(el.querySelectorAll('[data-crowd]')).toHaveLength(1);
    expect(el.querySelector('[data-crowd="FLY"]')!.textContent).toContain('롱 78%');
    expect(el.querySelector('[data-crowd="FLY"]')!.textContent).toContain('숏 22%');
  });
});

describe('숲 단타방', () => {
  const show = (g = base()) => {
    useLiteUnlock.setState({ trades: 9 });
    act(() => { useGame.getState().setGame(g); useProto.setState({ forest: 'rival', rivals: null }); });
    return mount(<ForestBoard />);
  };
  it('맨 위에 쏠린 종목의 줄다리기, 그 아래에 실제 손님이 한 줄씩', () => {
    usePresence.setState({ state: 'ok', at: T0, crowd: { FLY: { long: 4, short: 1 }, DTC: { long: 1, short: 0 } },
      rows: [{ alias: '솔잎다람쥐', market: 'FLY', dir: 1, lev: 20, heldSec: 130, until: T0 + 150_000 }, { alias: '이끼토끼', market: 'DTC', dir: -1, lev: 100, heldSec: 20, until: T0 + 90_000 }] });
    const el = show();
    expect([...el.querySelectorAll('[data-crowd-sum] [data-crowd]')].map((x) => x.getAttribute('data-crowd'))).toEqual(['FLY']);
    expect(el.querySelector('[data-crowd-sum]')!.textContent).toContain('롱 80%');
    const guests = [...el.querySelectorAll('[data-guest]')].map((x) => x.textContent);
    expect(guests).toHaveLength(2);
    expect(guests[0]).toContain('솔잎다람쥐');
    expect(guests[0]).toContain('날다람쥐 롱 20배');
    expect(guests[0]).toContain('2분째');
    expect(el.textContent).not.toContain('다들 관망 중이다.');
  });
  it('닫혀 있다가 열어도 그려진다(게시판은 늘 붙어 있다가 열린다)', () => {
    usePresence.setState({ state: 'ok', at: T0, crowd: { FLY: { long: 4, short: 1 } }, rows: [] });
    useLiteUnlock.setState({ trades: 9 });
    act(() => { useGame.getState().setGame(base()); useProto.setState({ forest: null, rivals: null }); });
    const el = mount(<ForestBoard />);
    expect(el.querySelector('[data-forest]')).toBeNull();
    act(() => { useProto.setState({ forest: 'rival' }); });
    expect(el.querySelector('[data-crowd-sum] [data-crowd="FLY"]')).not.toBeNull();
    act(() => { useProto.setState({ forest: null }); });
    expect(el.querySelector('[data-forest]')).toBeNull();
  });
  it('손님이 없고 쏠림도 없으면 전과 같다', () => {
    usePresence.setState({ state: 'ok', at: T0, crowd: {}, rows: [] });
    const el = show();
    expect(el.querySelector('[data-crowd-sum]')).toBeNull();
    expect(el.querySelectorAll('[data-guest]')).toHaveLength(0);
    expect(el.textContent).toContain('다들 관망 중이다.');
  });
  it('소식이 끊기면 한 줄로 알린다. 꺼져 있으면 아무 말도 없다', () => {
    usePresence.setState({ state: 'down', at: T0, crowd: {}, rows: [] });
    expect(show().querySelector('[data-guest-down]')!.textContent).toBe('숲 소식이 잠시 끊겼다.');
    act(() => { usePresence.setState({ state: 'off' }); });
    expect(host!.querySelector('[data-guest-down]')).toBeNull();
  });
  it('켜져 있으면(U-85) 단타방을 열 때 정해진 워커에서 손님 목록을 읽는다. 닫으면 더 읽지 않는다', () => {
    usePresence.setState({ state: 'ok', at: T0, crowd: {}, rows: [] });
    show();
    expect(netCalls).toEqual([`${client.url.replace(/\/+$/, '')}/presence`]);
    act(() => { useProto.setState({ forest: null }); });
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(netCalls).toHaveLength(1);
  });
});

describe('합동 청산 호외', () => {
  const C: LiqCluster = { coin: 'FLY', dir: 1, count: 5, totalLoss: 424_000, maxLev: 200, latestAt: T0 - 5_000 };
  // 알림 줄은 앱에 하나다: 띄운 것이 다 지나가게 해서 다음 시험에 남지 않게 한다
  afterEach(() => { act(() => { vi.advanceTimersByTime(30_000); }); expect(useProto.getState().toast).toBeNull(); });
  it('글: 남들만 터졌을 때와 나도 낀 때', () => {
    expect(clusterLine(C, false)).toBe('[합동 청산] 방금 날다람쥐 롱 5마리 동시 드럼통행 (−42만 도토리)');
    expect(clusterLine(C, true)).toBe('[합동 청산] 나 포함 날다람쥐 롱 5마리 동시 드럼통행');
    expect(clusterLine({ ...C, coin: 'DTC', dir: -1, count: 2, totalLoss: 9_500 }, false)).toBe('[합동 청산] 방금 도토코인 숏 2마리 동시 드럼통행 (−9,500 도토리)');
    expect(clusterLine({ ...C, count: 2, totalLoss: 400_000_000 }, false)).toBe('[합동 청산] 방금 날다람쥐 롱 2마리 동시 드럼통행 (−4억 도토리)');
    expect(clusterLine({ ...C, count: 3, totalLoss: 125_430_000 }, false)).toBe('[합동 청산] 방금 날다람쥐 롱 3마리 동시 드럼통행 (−1억 2,543만 도토리)');
  });
  it('말이 안 되는 숫자는 상한까지만 적는다(한 마리가 잃는 돈은 증거금 상한 2억까지)', () => {
    noteClusters([{ ...C, count: 5_000_000, totalLoss: 9e15 }], T0, true);
    const c = useBust.getState().cluster!;
    expect(c.count).toBe(999);
    expect(c.totalLoss).toBe(999 * 200_000_000);
    noteClusters([{ ...C, count: 2, totalLoss: 6e9, latestAt: T0 }], T0 + 1000, true);
    expect(useBust.getState().cluster).toMatchObject({ count: 2, totalLoss: 400_000_000 });
  });
  it('묶음이 얼마나 지났는지는 서버의 시계로 잰다(내 시계가 앞서거나 늦어도 온다)', () => {
    const S = T0 - 3_600_000; // 서버의 시계는 내 것보다 한 시간 늦다
    noteClusters([{ ...C, latestAt: S - 5_000 }], T0, false, S);
    act(() => { vi.advanceTimersByTime(200); });
    expect(useProto.getState().toast).toBe('[합동 청산] 방금 날다람쥐 롱 5마리 동시 드럼통행 (−42만 도토리)');
    // 신문에 적을 「몇 분 전」은 내 시계로 옮겨 둔다
    expect(useBust.getState().cluster!.seenAt).toBe(T0 - 5_000);
  });
  it('서버가 시각을 안 주면(옛 서버) 방금 것으로 본다', () => {
    noteClusters([{ ...C, latestAt: T0 - 400_000 }], T0);
    act(() => { vi.advanceTimersByTime(200); });
    expect(useProto.getState().toast).not.toBeNull();
    expect(useBust.getState().cluster!.seenAt).toBe(T0);
  });
  it('내 큰 청산은 서버가 받았을 때만 「나 포함」으로 센다', async () => {
    const ev = bigLiqEvent({ market: 'FLY', dir: 1, lev: 100, pnl: -30_400, liq: true }, '다람쥐 #0417', 'fof_abcdefgh', T0)!;
    postBigLiq(ev, async () => ({ status: 429 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    noteClusters([C], T0 + 1_000, true);
    expect(useBust.getState().cluster!.mine).toBe(false);
    postBigLiq(ev, async () => { throw new Error('offline'); });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    noteClusters([{ ...C, latestAt: T0 + 100_000 }], T0 + 2_000, true);
    expect(useBust.getState().cluster!.mine).toBe(false);
    postBigLiq(ev, async () => ({ status: 200 }));
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    noteClusters([{ ...C, latestAt: T0 + 200_000 }], T0 + 3_000, true);
    expect(useBust.getState().cluster!.mine).toBe(true);
  });
  it('나도 낀 묶음: 내 마지막 큰 청산이 60초 안이고 종목과 쪽이 같다', () => {
    expect(mineIn(C, { market: 'FLY', dir: 1, at: T0 - 59_000 }, T0)).toBe(true);
    expect(mineIn(C, { market: 'FLY', dir: 1, at: T0 - 60_001 }, T0)).toBe(false);
    expect(mineIn(C, { market: 'FLY', dir: -1, at: T0 }, T0)).toBe(false);
    expect(mineIn(C, { market: 'DTC', dir: 1, at: T0 }, T0)).toBe(false);
    expect(mineIn(C, null, T0)).toBe(false);
  });
  it('올리는 큰 청산 한 건: 50배 이상이고 2만 이상 잃었을 때만', () => {
    const last = { market: 'FLY', dir: 1 as const, lev: 100, pnl: -30_400, liq: true };
    expect(bigLiqEvent(last, '다람쥐 #0417', 'fof_abcdefgh', T0)).toEqual({ deviceId: 'fof_abcdefgh', name: '다람쥐 #0417', cause: 'single_liq', coin: 'FLY', dir: 1, lev: 100, loss: 30_400, peak: 0, ending: null, lite: true, ts: T0 });
    expect(bigLiqEvent({ ...last, lev: 25 }, 'n', 'fof_abcdefgh')).toBeNull();
    expect(bigLiqEvent({ ...last, pnl: -19_999 }, 'n', 'fof_abcdefgh')).toBeNull();
    expect(bigLiqEvent({ ...last, liq: false }, 'n', 'fof_abcdefgh')).toBeNull();
  });
  it('새 묶음은 알림 줄에 한 번만 온다. 같은 묶음이 다시 와도 조용하다', () => {
    noteClusters([C], T0);
    act(() => { vi.advanceTimersByTime(200); });
    expect(useProto.getState().toast).toBe('[합동 청산] 방금 날다람쥐 롱 5마리 동시 드럼통행 (−42만 도토리)');
    expect(useBust.getState().cluster).toMatchObject({ coin: 'FLY', count: 5, mine: false });
    act(() => { vi.advanceTimersByTime(12_000); });
    noteClusters([{ ...C, count: 6, latestAt: T0 + 10_000 }], T0 + 12_000);
    act(() => { vi.advanceTimersByTime(200); });
    expect(useProto.getState().toast).toBeNull();
    // 신문에 실을 것은 가장 새 것으로 바뀐다
    expect(useBust.getState().cluster).toMatchObject({ count: 6 });
  });
  it('오래된 묶음(90초 넘음)은 알리지 않는다', () => {
    noteClusters([{ ...C, latestAt: T0 - 91_000 }], T0, false, T0);
    act(() => { vi.advanceTimersByTime(200); });
    expect(useProto.getState().toast).toBeNull();
  });
  it('신문 맨 위에 호외로 실린다(10분 안의 것만)', () => {
    const date = new Date(T0);
    const a = composeEdition([], false, undefined, date, { ...C, mine: false, seenAt: T0 - 5_000 }, T0);
    expect(a[0]).toMatchObject({ id: 'cluster', section: '호외', title: '날다람쥐 롱 5마리 동시 드럼통행', body: '방금 한꺼번에 42만 도토리가 사라졌다.' });
    expect(composeEdition([], false, undefined, date, { ...C, mine: true, seenAt: T0 - 5_000 }, T0 + 200_000)[0].body).toBe('3분 전 한꺼번에 42만 도토리가 사라졌다. 다로미도 그 안에 있었다.');
    expect(composeEdition([], false, undefined, date, { ...C, mine: false, seenAt: T0 - 5_000 }, T0 + 700_000).some((x) => x.id === 'cluster')).toBe(false);
    // 서버의 시계(latestAt)가 내 것과 달라도 내 시계로 옮겨 둔 시각으로 적는다
    expect(composeEdition([], false, undefined, date, { ...C, latestAt: T0 - 9_000_000, mine: false, seenAt: T0 - 5_000 }, T0)[0].body).toBe('방금 한꺼번에 42만 도토리가 사라졌다.');
    expect(composeEdition([], false, undefined, date).some((x) => x.id === 'cluster')).toBe(false);
  });
});

describe('큰 청산을 올린다(ranking.ts 지켜보기)', () => {
  const posted: any[] = [];
  const store = new Map<string, string>();
  /** 지켜보는 쪽을 새 생으로(같은 판 번호는 한 생에 한 번만 닫힌 것으로 치니, 판마다 새로 시작해야 저마다 따로 재진다) */
  const fresh = () => {
    __resetRankingForTest(async () => ({ status: 200, body: { ok: true } }), false);
    __setBigLiqSenderForTest(async (b) => { posted.push(b); return { status: 200 }; });
  };
  beforeEach(() => {
    posted.length = 0; store.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); } });
    fresh();
  });
  /** 그 배율로 열고 청산가를 지나게 한다 */
  const liq = (lev: number, marginPct: number, o: { tut?: boolean; net?: NetInfo; ticks?: number } = {}) => {
    fresh();
    const g0 = base();
    g0.run.cash = 1_000_000;
    openFutures(g0, 200);
    const g1 = clone(g0);
    open(g1, 'DTC', 1, lev, marginPct);
    if (o.tut) g1.run.positions.DTC.tut = true;
    observe(g0, g1, o.net ?? live, T0);
    const g2 = clone(g1);
    tickN(g2, o.ticks ?? 1, { DTC: 100 * (1 - 2 / lev) });
    expect(g2.run.positions.DTC).toBeUndefined();
    expect(g2.run.lastClose?.liq).toBe(true);
    observe(g1, g2, o.net ?? live, T0 + 30_000);
    return g2;
  };
  it('50배 이상으로 2만 이상 잃은 청산은 올린다. 이름을 안 적었어도, 전광판이 잠겨 있어도', () => {
    liq(100, 10);
    expect(posted).toHaveLength(1);
    expect(posted[0]).toMatchObject({ cause: 'single_liq', coin: 'DTC', dir: 1, lev: 100, lite: true });
    expect(posted[0].loss).toBeGreaterThanOrEqual(20_000);
    expect(posted[0].name).toMatch(/^다람쥐 #\d{4}$/);
  });
  it('자리를 비운 사이에 터진 판은 올리지 않는다(돌아와서 한꺼번에 따라잡은 것은 「방금」이 아니다)', () => {
    liq(100, 10, { ticks: 30 });
    expect(posted).toHaveLength(0);
    liq(100, 10, { ticks: 2 });
    expect(posted).toHaveLength(1);
  });
  it('작은 판, 낮은 배율, 길잡이 판, 연습 시세의 청산은 올리지 않는다', () => {
    for (const [name, go] of [
      ['작은 판', () => liq(100, 1)], ['낮은 배율', () => liq(25, 10)], ['길잡이 판', () => liq(100, 10, { tut: true })], ['연습 시세', () => liq(100, 10, { net: { ...live, source: 'sim' } })],
    ] as const) { go(); expect(posted, name).toHaveLength(0); }
    // 같은 길로 조건만 맞추면 올라간다(위의 넷이 다른 까닭으로 조용했던 것이 아니다)
    liq(100, 10);
    expect(posted).toHaveLength(1);
  });
});
