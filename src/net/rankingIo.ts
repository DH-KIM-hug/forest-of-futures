// 전광판(랭킹 Worker, U-45)과 말하는 유일한 곳: 기록 올리기 POST 하나, 읽기 GET 둘. 주소는 ranking/client.json(앱 소스 밖)에서 읽는다.
// &rankapi=<주소> 로 바꿀 수 있다(시험용 Worker). 시험에서는 보내는 함수를 가짜로 갈아 끼운다.
import client from '../../ranking/client.json';

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const RANK_API: string = (q.get('rankapi') || client.url).replace(/\/+$/, '');

/** 로컬 워커를 지정했는지(대기열을 주소별로 나눈다). */
export const localRankingApi = /^https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(RANK_API);
/** 주간 판과 오늘 전광판을 여는지. 2026-12-07 운영 워커에 열었다. */
export const rankBoardsOpen = true;
export const localWeekApi = rankBoardsOpen;
/**
 * 숲 단타방의 실제 손님 쏠림과 합동 청산 호외(재미 확장 5단계)를 여는지.
 * 운영 워커에는 아직 새 경로와 표(ranking/migrations/0006_presence.sql)가 없다. 올린 뒤에 true 로 바꾼다(올리는 것은 사용자 승인이 필요하다).
 * 그 전에는 &rankapi 로 내 컴퓨터의 워커(localhost)를 가리킬 때만 돈다.
 */
export const crowdOpen = localRankingApi;
/** 단타방이 말하는 곳: 정해진 워커 한 곳. 주소 덮어쓰기(&rankapi)는 로컬 워커일 때만 따른다(게시용 비밀값을 다른 곳에 보내지 않는다) */
export const PRESENCE_API: string = localRankingApi ? RANK_API : client.url.replace(/\/+$/, '');

export async function getLocalRank<T = any>(path: string): Promise<T> {
  if (!rankBoardsOpen || globalThis.navigator?.onLine === false) throw new Error('rank offline');
  const r = await fetch(RANK_API + path, { cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`rank ${r.status}`);
  return r.json();
}

export const getWeekRank = getLocalRank;

export interface RankReply { status: number; body: any }
/** POST /submit. 그물이 끊기면 던진다(부르는 쪽이 다시 보낸다). */
export async function postRank(body: unknown, base = RANK_API): Promise<RankReply> {
  const r = await fetch(`${base}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let j: unknown = null;
  try { j = await r.json(); } catch { /* 빈 몸 */ }
  return { status: r.status, body: j };
}
/** POST /event: 파산 소식 한 건(U-59). 그물이 끊기면 던진다 */
export async function postEvent(body: unknown, base = RANK_API): Promise<RankReply> {
  const r = await fetch(`${base}/event`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  let j: unknown = null;
  try { j = await r.json(); } catch { /* 빈 몸 */ }
  return { status: r.status, body: j };
}
/** GET /top · /me · /recent */
export async function getRank(path: string, base = RANK_API): Promise<any> {
  const r = await fetch(`${base}${path}`);
  if (!r.ok) throw new Error(`rank ${r.status}`);
  return r.json();
}

// ── 숲 단타방: 지금 든 판을 올리고 내린다, 손님 목록을 읽는다(ranking/src/presence.ts) ──
export interface PresenceReply extends RankReply { /** 429 일 때 기다릴 초 */ retry?: number }
/** POST /presence/beat · /presence/close. 비밀값은 머리(Authorization)로만 보낸다. last = 화면을 떠나는 길의 마지막 요청(끝까지 보낸다) */
export async function postPresence(path: '/presence/beat' | '/presence/close', secret: string, body: unknown, last = false): Promise<PresenceReply> {
  const r = await fetch(PRESENCE_API + path, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + secret }, body: JSON.stringify(body),
    cache: 'no-store', redirect: 'error', ...(last ? { keepalive: true } : { signal: AbortSignal.timeout(10_000) }),
  });
  let j: unknown = null;
  try { j = await r.json(); } catch { /* 빈 몸 */ }
  const retry = Number(r.headers.get('retry-after'));
  return { status: r.status, body: j, ...(retry > 0 ? { retry } : {}) };
}
/** GET /presence: 지금 판을 든 손님과 종목별 쏠림. 판을 올리는 중이면 비밀값을 같이 보내 내 줄을 뺀다. 못 읽으면 던진다 */
export async function getPresence(secret: string | null): Promise<any> {
  const r = await fetch(PRESENCE_API + '/presence', { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8_000), ...(secret ? { headers: { authorization: 'Bearer ' + secret } } : {}) });
  if (!r.ok) throw new Error(`presence ${r.status}`);
  return r.json();
}
/** GET /recent 를 지금 것으로(브라우저에 남은 30초짜리 답을 쓰지 않는다): 합동 청산 묶음은 90초짜리 소식이다 */
export async function getRecentNow(base = RANK_API): Promise<any> {
  const r = await fetch(`${base}/recent?limit=20`, { cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!r.ok) throw new Error(`rank ${r.status}`);
  return r.json();
}
