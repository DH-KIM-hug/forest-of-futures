// 선물의 숲 랭킹 Worker(Cloudflare Workers + D1).
// GET  /top?board=networth|roe|pnl&limit=50  → [{rank,name,value,detail,at}]
// GET  /me?board=…&deviceId=…                 → 내 기록과 순위
// POST /submit {deviceId,name,board,value,detail} → 검사 뒤 기기당 최고 기록만 남긴다
// POST /event  {deviceId,name,cause,coin,dir,lev,loss,peak,ending,lite} → 파산 소식(U-59, 모양만 본다, 기기당 1분에 하나)
// GET  /recent?limit=20                       → 최근 파산 소식(사흘 안, 새것부터) + 합동 청산 묶음(clusters, 90초 안) + 서버 시각(now)
// POST /presence/beat  {seq,market,dir,lev,held_sec} + Authorization: Bearer <비밀값> → 지금 든 판을 올린다(숲 단타방, presence.ts)
// POST /presence/close {seq}                         + Authorization                  → 판을 내린다
// GET  /presence                                     (+ Authorization 이면 내 줄은 뺀다) → {rows, crowd}: 지금 판을 든 손님과 종목별 롱, 숏 수
import { dayForTrade, dayMe, dayPeriod, dayTop, dayWrites, queryDate } from './day';
import { kstWeekClose } from '../../src/engine/kst';
import { parseWeek, pruneWeeks, WEEK, weekForTrade, weeklyWrites, weekMe, weekTop } from './weekly';
import { flyCandlesVerified } from './flyVersions';
import { EVENT_LIMITS, SINGLE_LIQ, eventSlot, liqClusters, parseEvent, singleThrottle } from './events';
import { bearer, hashSecret, parseBeat, parseClose, presenceBeat, presenceClose, presenceList, presencePrune, presenceThrottle, type PresenceReply } from './presence';
import { BOARDS, LIMITS, REAL, SYNTH, checkLifeAgainstCandles, checkLifeShape, checkTradeAgainstCandles, checkTradeShape, parseSubmit, type Board, type Candle, type LifeDetail, type TradeDetail } from './verify';

export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
}

const HL_INFO = 'https://api.hyperliquid.xyz/info';

function cors(env: Env, req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim());
  return {
    'access-control-allow-origin': allowed.includes(origin) ? origin : allowed[0],
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': 'content-type,authorization',
    'access-control-max-age': '86400',
    'access-control-expose-headers': 'retry-after',
    vary: 'origin',
  };
}
const json = (data: unknown, status: number, h: Record<string, string>) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...h } });
/** 허락한 출처에서 온 요청인가(단타방 쓰기와 큰 청산 한 건에만 본다. 출처 머리는 브라우저가 붙이는 것이라 사람을 가리는 것은 아니다) */
const fromAllowed = (env: Env, req: Request): boolean => env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).includes(req.headers.get('origin') ?? '');
const busy = (sec: number, h: Record<string, string>) => json({ ok: false, why: 'busy' }, 429, { ...h, 'retry-after': String(sec), 'cache-control': 'no-store' });

/** 게임 종목의 1분 봉(from · to 는 ms). 날다람쥐코인(FLY)은 시각의 함수로 셈하고(바꾼 시각 앞은 1판, flyVersions.ts), 나머지는 실제 시세(Hyperliquid)에서 받는다 */
async function marketCandles(market: string, from: number, to: number): Promise<Candle[]> {
  if (SYNTH[market]) return flyCandlesVerified(Math.floor(from / 1000), Math.floor(to / 1000)).filter((c) => c.t <= to);
  return candles(REAL[market], from, to);
}

async function candles(coin: string, from: number, to: number): Promise<Candle[]> {
  const start = Math.floor(from / 60000) * 60000;
  const r = await fetch(HL_INFO, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'candleSnapshot', req: { coin, interval: '1m', startTime: start, endTime: to } }),
  });
  if (!r.ok) return [];
  const arr = (await r.json()) as { t: number; h: string; l: string }[];
  return arr.map((c) => ({ t: c.t, h: Number(c.h), l: Number(c.l) })).filter((c) => c.t <= to);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const h = cors(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/top') {
      const board = url.searchParams.get('board') as Board;
      if (!BOARDS.includes(board)) return json({ error: 'board' }, 400, h);
      const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? 50)));
      const rs = await env.DB.prepare('SELECT name, value, detail, created_at FROM scores WHERE board = ? ORDER BY value DESC, created_at ASC LIMIT ?').bind(board, limit).all();
      const rows = (rs.results ?? []).map((r: any, i: number) => ({ rank: i + 1, name: r.name, value: r.value, detail: JSON.parse(r.detail), at: r.created_at }));
      return json({ board, rows }, 200, { ...h, 'cache-control': 'public, max-age=15' });
    }

    if (req.method === 'GET' && url.pathname === '/me') {
      const board = url.searchParams.get('board') as Board;
      const device = url.searchParams.get('deviceId') ?? '';
      if (!BOARDS.includes(board) || !device) return json({ error: 'args' }, 400, h);
      const mine = await env.DB.prepare('SELECT name, value, detail, created_at FROM scores WHERE board = ? AND device = ?').bind(board, device).first<any>();
      if (!mine) return json({ board, me: null }, 200, h);
      const above = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND value > ?').bind(board, mine.value).first<{ n: number }>();
      return json({ board, me: { rank: (above?.n ?? 0) + 1, name: mine.name, value: mine.value, detail: JSON.parse(mine.detail) } }, 200, h);
    }

    if (req.method === 'GET' && (url.pathname === '/day' || url.pathname === '/day/me')) {
      const now = Date.now();
      const date = queryDate(url.searchParams.get('date'), now);
      if (!date || (url.searchParams.get('sort') ?? 'pnl') !== 'pnl') return json({ error: 'args' }, 400, h);
      const period = dayPeriod(date, now);
      const headers = { ...h, 'cache-control': 'no-store' };
      if (url.pathname === '/day/me') {
        const device = url.searchParams.get('deviceId');
        if (!device) return json({ error: 'deviceId' }, 400, h);
        return json({ ...period, ...await dayMe(env.DB, date, device) }, 200, headers);
      }
      const limit = Math.min(100, Math.max(1, Math.trunc(Number(url.searchParams.get('limit') ?? 50)) || 1));
      return json({ ...period, rows: await dayTop(env.DB, date, limit) }, 200, headers);
    }

    if (req.method === 'GET' && (url.pathname === '/week' || url.pathname === '/week/me')) {
      const now = Date.now();
      const week = parseWeek(url.searchParams.get('week'), now);
      if (!week) return json({ error: 'week' }, 400, h);
      if (url.pathname === '/week/me') {
        const device = url.searchParams.get('deviceId');
        if (!device) return json({ error: 'deviceId' }, 400, h);
        return json(await weekMe(env.DB, week, device), 200, { ...h, 'cache-control': 'no-store' });
      }
      const limit = Math.min(WEEK.topMax, Math.max(1, Math.trunc(Number(url.searchParams.get('limit') ?? 50)) || 1));
      return json(await weekTop(env.DB, week, limit, now), 200, { ...h, 'cache-control': 'public, max-age=15' });
    }

    if (req.method === 'GET' && url.pathname === '/recent') {
      const limit = Math.min(EVENT_LIMITS.recentMax, Math.max(1, Number(url.searchParams.get('limit') ?? 20) || 20));
      const now = Date.now();
      // 큰 청산 한 건(single_liq)은 파산이 아니라 목록에 안 싣는다. 묶음으로만 센다
      const rs = await env.DB.prepare(`SELECT name, cause, coin, dir, lev, loss, peak, ending, lite, created_at FROM events WHERE created_at > ? AND cause <> 'single_liq' ORDER BY created_at DESC LIMIT ?`).bind(now - EVENT_LIMITS.keepMs, limit).all();
      const rows = (rs.results ?? []).map((r: any) => ({ name: r.name, cause: r.cause, coin: r.coin, dir: r.dir, lev: r.lev, loss: r.loss, peak: r.peak, ending: r.ending, lite: !!r.lite, at: r.created_at }));
      // now = 이 답을 만든 서버 시각(묶음이 얼마나 지났는지는 게임의 시계가 아니라 이것으로 잰다)
      return json({ rows, clusters: await liqClusters(env.DB, now), now }, 200, { ...h, 'cache-control': 'public, max-age=30' });
    }

    // ── 숲 단타방: 지금 판을 든 손님(presence.ts) ──
    if (req.method === 'GET' && url.pathname === '/presence') {
      const now = Date.now();
      const wait = presenceThrottle.get.take(now);
      if (wait) return busy(wait, h);
      const key = bearer(req);
      return json(await presenceList(env.DB, key ? await hashSecret(key) : null, now), 200, { ...h, 'cache-control': 'no-store' });
    }
    if (req.method === 'POST' && (url.pathname === '/presence/beat' || url.pathname === '/presence/close')) {
      const beat = url.pathname === '/presence/beat';
      const hh = { ...h, 'cache-control': 'no-store' };
      if (!fromAllowed(env, req)) return json({ ok: false, why: 'origin' }, 403, hh);
      const key = bearer(req);
      if (!key) return json({ ok: false, why: 'auth' }, 401, hh);
      let body: unknown;
      try { body = await req.json(); } catch { return json({ ok: false, why: 'json' }, 400, hh); }
      const now = Date.now();
      let out: PresenceReply;
      if (beat) {
        const p = parseBeat(body);
        if (!p.ok) return json({ ok: false, why: p.why }, 400, hh);
        // 새 줄은 전체 한도를 먼저 본다(D1 에 닿기 전에)
        const wait = p.b.seq === 1 ? presenceThrottle.fresh.take(now) : 0;
        if (wait) return busy(wait, h);
        out = await presenceBeat(env.DB, await hashSecret(key), p.b, now);
        if (p.b.seq === 1 && Math.random() < 0.1) await presencePrune(env.DB, now);
      } else {
        const p = parseClose(body);
        if (!p.ok) return json({ ok: false, why: p.why }, 400, hh);
        const wait = presenceThrottle.close.take(now);
        if (wait) return busy(wait, h);
        out = await presenceClose(env.DB, await hashSecret(key), p.seq, now);
      }
      return json(out.body, out.status, out.retry ? { ...hh, 'retry-after': String(out.retry) } : hh);
    }

    if (req.method === 'POST' && url.pathname === '/event') {
      let body: unknown;
      try { body = await req.json(); } catch { return json({ ok: false, why: 'json' }, 400, h); }
      const p = parseEvent(body);
      if (!p.ok) return json({ ok: false, why: p.why }, 400, h);
      const e = p.e;
      const now = Date.now();
      if (e.cause === 'single_liq') {
        // 큰 청산 한 건은 새 게임만 보낸다: 허락한 출처에서 온 것만, 전체로 1분에 정한 수까지만(D1 에 닿기 전에 막는다)
        if (!fromAllowed(env, req)) return json({ ok: false, why: 'origin' }, 403, h);
        const wait = singleThrottle.take(now);
        if (wait) return busy(wait, h);
      }
      // 간격: 자리를 한 번의 조건부 쓰기로 잡는다. 큰 청산 한 건은 파산 소식과 다른 자리, 다른 간격이다(events.ts eventSlot)
      const slot = eventSlot(e);
      const took = await env.DB.prepare(`INSERT INTO event_submits (device, last_at) VALUES (?, ?)
        ON CONFLICT(device) DO UPDATE SET last_at = excluded.last_at WHERE excluded.last_at - event_submits.last_at >= ?`).bind(slot.key, now, slot.gapMs).run();
      if (!took.meta.changes) return json({ ok: false, why: 'tooSoon' }, 429, h);
      await env.DB.prepare('INSERT INTO events (device, name, cause, coin, dir, lev, loss, peak, ending, lite, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(e.deviceId, e.name, e.cause, e.coin, e.dir, e.lev, e.loss, e.peak, e.ending, e.lite ? 1 : 0, now).run();
      // 오래된 소식은 가끔 지운다
      if (Math.random() < 0.05) await env.DB.prepare(`DELETE FROM events WHERE created_at < ?1 OR (cause = 'single_liq' AND created_at < ?2)`).bind(now - EVENT_LIMITS.keepMs * 3, now - SINGLE_LIQ.keepMs).run();
      return json({ ok: true }, 200, h);
    }

    if (req.method === 'POST' && url.pathname === '/submit') {
      const now = Date.now();
      let body: unknown;
      try { body = await req.json(); } catch { return json({ ok: false, why: 'json' }, 400, h); }
      const p = parseSubmit(body);
      if (!p.ok) return json({ ok: false, why: p.why }, 400, h);
      const s = p.s;

      const slot = await env.DB.prepare(`INSERT INTO submits (device, last_at) VALUES (?, ?)
        ON CONFLICT(device) DO UPDATE SET last_at = excluded.last_at
        WHERE excluded.last_at - submits.last_at >= ?`).bind(s.deviceId, now, LIMITS.minIntervalMs).run();
      if (!slot.meta.changes) return json({ ok: false, why: 'tooSoon' }, 429, h);

      let why: string | null;
      if (s.board === 'networth') {
        const d = s.detail as LifeDetail;
        why = checkLifeShape(d, s.value, now);
        if (!why) {
          // 종목마다 봉을 한 번에 받는다(그 생의 첫 진입 ~ 마지막 정리, 최대 5,000봉 ≈ 3.5일). 그보다 오래된 거래는 봉이 없어 고비 보상 몫이 0 이다
          const byMarket = new Map<string, Candle[]>();
          // U-51: 진 거래의 봉도 받는다(고비 보상은 진 판에서도 받으니 상한에 그 몫을 셈한다)
          for (const m of new Set(d.trades.map((t) => t.market))) {
            const ts = d.trades.filter((t) => t.market === m);
            const from = Math.max(Math.min(...ts.map((t) => t.entryTs)), Math.max(...ts.map((t) => t.exitTs)) - 5000 * 60000);
            byMarket.set(m, await marketCandles(m, from, Math.max(...ts.map((t) => t.exitTs))));
          }
          why = checkLifeAgainstCandles(d, s.value, (t) => (byMarket.get(t.market) ?? []).filter((c) => c.t >= Math.floor(t.entryTs / 60000) * 60000 && c.t <= t.exitTs));
        }
      } else {
        const d = s.detail as TradeDetail;
        why = checkTradeShape(d, s.board, s.value, now);
        if (!why) why = checkTradeAgainstCandles(d, await marketCandles(d.market, d.entryTs, d.exitTs));
      }
      if (why) return json({ ok: false, why }, 422, h);

      const trade = s.board === 'pnl' ? s.detail as TradeDetail : null;
      const validatedAt = Date.now();
      const week = trade && trade.pnl > 0 ? weekForTrade(trade.exitTs, validatedAt) : null;
      const date = trade ? dayForTrade(trade, now) : null;
      const recordsBest = !trade || trade.pnl > 0;
      const updateName = env.DB.prepare('UPDATE scores SET name = ?1 WHERE board = ?2 AND device = ?3 AND name <> ?1').bind(s.name, s.board, s.deviceId);
      const statements = recordsBest ? [
        env.DB.prepare(`INSERT INTO scores (board, device, name, value, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)
          ON CONFLICT(board, device) DO UPDATE SET name = excluded.name, value = excluded.value,
          detail = excluded.detail, created_at = excluded.created_at WHERE excluded.value > scores.value`)
          .bind(s.board, s.deviceId, s.name, s.value, JSON.stringify(s.detail), now),
        updateName,
        env.DB.prepare(`SELECT value, 1 + (SELECT COUNT(*) FROM scores WHERE board = ?1 AND value > s.value) AS rank
          FROM scores s WHERE board = ?1 AND device = ?2`).bind(s.board, s.deviceId),
      ] : [updateName];
      const weekStart = statements.length;
      if (week) statements.push(...weeklyWrites(env.DB, week, s, now));
      const dayStart = statements.length;
      if (date && trade) {
        // 이전 앱의 재전송도 같은 판 번호로 묶는다.
        const roundId = s.roundId ?? `legacy/${trade.market}/${trade.entryTs}/${trade.exitTs}`;
        statements.push(...dayWrites(env.DB, date, s.deviceId, s.name, roundId, trade.pnl));
      }
      if (week && Math.random() < 0.02) statements.push(pruneWeeks(env.DB, now));
      const batch = await env.DB.batch<{ rank: number; value: number }>(statements);
      const best = recordsBest ? batch[2].results[0] : null;
      const result = best && (batch[0].meta.changes ? { rank: best.rank } : { kept: true, best: best.value });
      const [weekBefore, weekWrite, weekAfter] = batch.slice(weekStart, dayStart);
      const weekly = week && { key: week, rank: weekAfter.results[0].rank,
        prevRank: weekBefore.results[0]?.rank ?? null, best: weekAfter.results[0].value,
        kept: weekWrite.meta.changes === 0, closesAt: kstWeekClose(week) };
      let day = null;
      const [dayBefore, dayWrite, , dayAfter] = batch.slice(dayStart);
      if (date && dayWrite.meta.changes) {
        const before = dayBefore.results[0];
        const after = dayAfter.results[0];
        day = { date, rank: after.rank, prevRank: before?.rank ?? null };
      }
      return json({ ok: true, ...result, ...(trade && { week: weekly, day }) }, 200, h);
    }

    return json({ error: 'not found' }, 404, h);
  },
};
