// 파산 소식(U-59, 「오늘 망한 자들」): 시세로 검증하지 않는 재미용 기록. 모양과 범위만 본다.
import { Throttle } from './presence';
import { cleanName, knownMarket, LIMITS } from './verify';

// 합동 청산 호외(재미 확장 5단계): 파산이 아니어도 큰 청산 한 건(single_liq)을 받는다. 신문의 「오늘 망한 자들」에는 싣지 않고,
//   90초 안에 같은 종목 같은 쪽으로 터진 손님이 둘 이상이면 묶어서 수만 알린다(이름은 내보내지 않는다).
export const CAUSES = ['liq', 'interest', 'overdue', 'noLender', 'single_liq'] as const;
export type Cause = (typeof CAUSES)[number];
export interface BustEvent {
  deviceId: string; name: string; cause: Cause;
  coin: string | null; dir: 1 | -1 | null; lev: number | null;
  loss: number; peak: number; ending: string | null; lite: boolean;
}
export const EVENT_LIMITS = {
  /** 한 기기에서 소식 사이(파산은 아무리 빨라도 몇 분에 한 번) */
  minIntervalMs: 60_000,
  maxLoss: 3e9,
  minPeak: -1e9,
  maxPeak: 3e9,
  endingMax: 24,
  recentMax: 50,
  /** 이보다 오래된 소식은 신문에 안 싣는다 */
  keepMs: 3 * 24 * 3600e3,
};

const clampNum = (v: unknown, lo: number, hi: number): number | null => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(lo, Math.min(hi, n)));
};

export function parseEvent(body: unknown): { ok: true; e: BustEvent } | { ok: false; why: string } {
  const b = body as Record<string, unknown> | null;
  if (!b || typeof b !== 'object') return { ok: false, why: 'body' };
  const deviceId = typeof b.deviceId === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(b.deviceId) ? b.deviceId : null;
  if (!deviceId) return { ok: false, why: 'deviceId' };
  const name = cleanName(b.name);
  if (!name) return { ok: false, why: 'name' };
  const cause = b.cause as Cause;
  if (!CAUSES.includes(cause)) return { ok: false, why: 'cause' };
  let coin: string | null = null;
  if (b.coin !== null && b.coin !== undefined) { if (typeof b.coin !== 'string' || !knownMarket(b.coin)) return { ok: false, why: 'coin' }; coin = b.coin; }
  let dir: 1 | -1 | null = null;
  if (b.dir !== null && b.dir !== undefined) { if (b.dir !== 1 && b.dir !== -1) return { ok: false, why: 'dir' }; dir = b.dir; }
  let lev: number | null = null;
  if (b.lev !== null && b.lev !== undefined) { const l = Number(b.lev); if (!(l >= 1 && l <= LIMITS.maxLev)) return { ok: false, why: 'lev' }; lev = Math.round(l); }
  const loss = clampNum(b.loss ?? 0, 0, EVENT_LIMITS.maxLoss);
  if (loss === null) return { ok: false, why: 'loss' };
  const peak = clampNum(b.peak ?? 0, EVENT_LIMITS.minPeak, EVENT_LIMITS.maxPeak);
  if (peak === null) return { ok: false, why: 'peak' };
  let ending: string | null = null;
  if (b.ending !== null && b.ending !== undefined) {
    if (typeof b.ending !== 'string') return { ok: false, why: 'ending' };
    const t = b.ending.normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
    ending = t ? [...t].slice(0, EVENT_LIMITS.endingMax).join('') : null;
  }
  if (cause === 'single_liq') {
    // 파산이 아닌 청산 한 건: 종목, 쪽, 50배 이상, 잃은 증거금 2만 이상. 엔딩과 최고 자산은 받지 않는다
    if (coin === null || dir === null || lev === null || lev < SINGLE_LIQ.minLev || loss < SINGLE_LIQ.minLoss) return { ok: false, why: 'single' };
    // 한 판에서 잃는 돈은 증거금을 넘지 못한다: 증거금 상한까지만 센다
    return { ok: true, e: { deviceId, name, cause, coin, dir, lev, loss: Math.min(loss, LIMITS.maxMargin), peak: 0, ending: null, lite: b.lite === true } };
  }
  return { ok: true, e: { deviceId, name, cause, coin, dir, lev, loss, peak, ending, lite: b.lite === true } };
}

/** 큰 청산 한 건으로 받는 문턱과 간격 */
export const SINGLE_LIQ = { minLev: 50, minLoss: 20_000, minIntervalMs: 30_000, /** 묶음에만 쓰는 줄이라 금방 지운다 */ keepMs: 3600e3, /** 전체로 1분에 받는 수(워커 한 채의 기억으로 센다) */ perMin: 120 };
export const singleThrottle = new Throttle(SINGLE_LIQ.perMin);
/** 묶음: 이 시간 안에, 서로 다른 기기가 이만큼 이상 */
export const CLUSTER = { windowMs: 90_000, minCount: 2, max: 5 };
export interface LiqCluster { coin: string; dir: 1 | -1; count: number; totalLoss: number; maxLev: number; latestAt: number }

/** 간격을 재는 자리: 큰 청산은 파산 소식과 따로 잰다(큰 청산 바로 뒤의 파산 소식을 막지 않게). 기기 번호에는 ':' 가 없어 자리가 겹치지 않는다 */
export const eventSlot = (e: Pick<BustEvent, 'deviceId' | 'cause'>): { key: string; gapMs: number } =>
  e.cause === 'single_liq' ? { key: 's:' + e.deviceId, gapMs: SINGLE_LIQ.minIntervalMs } : { key: e.deviceId, gapMs: EVENT_LIMITS.minIntervalMs };

/** 최근 묶음(새것부터). 같은 기기가 여러 번 보냈으면 한 마리로, 가장 큰 손실로 센다(기기마다 증거금 상한까지만) */
export async function liqClusters(db: D1Database, now: number): Promise<LiqCluster[]> {
  const rs = await db.prepare(`SELECT coin, dir, COUNT(*) AS n, SUM(loss) AS total, MAX(lev) AS lev, MAX(at) AS latest FROM (
      SELECT coin, dir, device, MIN(MAX(loss), ?4) AS loss, MAX(lev) AS lev, MAX(created_at) AS at FROM events
      WHERE created_at > ?1 AND cause IN ('liq', 'single_liq') AND coin IS NOT NULL AND dir IS NOT NULL
      GROUP BY coin, dir, device)
    GROUP BY coin, dir HAVING COUNT(*) >= ?2 ORDER BY latest DESC, coin ASC, dir DESC LIMIT ?3`).bind(now - CLUSTER.windowMs, CLUSTER.minCount, CLUSTER.max, LIMITS.maxMargin).all<any>();
  return (rs.results ?? []).map((r) => ({ coin: r.coin, dir: r.dir, count: r.n, totalLoss: Math.round(r.total), maxLev: r.lev ?? 0, latestAt: r.latest }));
}
