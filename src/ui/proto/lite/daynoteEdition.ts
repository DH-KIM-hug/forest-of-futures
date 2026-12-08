// 라이트 도토리일보. 편집 시각에 이미 끝난 분봉으로만 한 판을 찍는다.
import type { MinBar } from '../../dayHistory';
import { CLUSTER_MS, clusterHead, clusterLoss, type BustRow, type SeenCluster } from '../bustNews';
import type { NetInfo } from '../../../store/gameStore';

const MIN = 60_000;
// 칩 이름은 호출 쪽의 marketDefs를 쓴다. 같은 장세에서도 숲 기자의 관찰은 종목마다 다르다.
const DESKS = {
  DTC: { up: '껑충', down: '뚝', column: '족제비가 귓등에 꽂았던 분필을 다시 꺼냈다.' },
  BTH: { up: '오름세', down: '내림세', column: '오소리가 장부에 밤색 책갈피를 끼웠다.' },
  MDT: { up: '뜀박질', down: '뒷걸음', column: '시세판 앞 강아지의 귀가 쫑긋 섰다.' },
};
type CoinId = keyof typeof DESKS;
function isCoin(id: string): id is CoinId { return Object.hasOwn(DESKS, id); }
export const hasNewsFeed = (net: NetInfo): boolean =>
  (net.source === 'server' || net.source === 'hl') && net.everConnected && !net.fallback && net.conn === 'open' && !net.stale && net.market === 'open';

export interface Article {
  id: string;
  section: '시세' | '날다람쥐 소식' | '숲 전광판' | '마을 광고' | '호외';
  title: string;
  body: string;
}
interface Move { end: number; pct: number; span: '한 시간' | '십오 분' | '연속' }
const change = (start: number, end: number) => (end - start) / start * 100;

function latestMove(bars: readonly MinBar[], now: number): Move | undefined {
  let move: Move | undefined;
  let length = 0;
  let last = -Infinity;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    const end = b.t + MIN;
    if (end > now) break;
    if (end < now - 7 * 60 * MIN || ![b.o, b.c].every((p) => Number.isFinite(p) && p > 0)) {
      length = 0;
      continue;
    }
    length = b.t === last + MIN ? length + 1 : 1;
    last = b.t;
    if (end < now - 6 * 60 * MIN) continue;
    const hour = length >= 60 ? change(bars[i - 59].o, b.c) : 0;
    const quarter = length >= 15 ? change(bars[i - 14].o, b.c) : 0;
    if (Math.abs(hour) >= 1) move = { end, pct: hour, span: '한 시간' };
    else if (Math.abs(quarter) >= 0.5) move = { end, pct: quarter, span: '십오 분' };
    else if (length >= 4) {
      const first = bars[i - 3].c, second = bars[i - 2].c, third = bars[i - 1].c;
      const pct = change(first, b.c);
      if (pct >= 0.25 && first < second && second < third && third < b.c) move = { end, pct, span: '연속' };
    }
  }
  return now - (last + MIN) < 2 * MIN ? move : undefined;
}

function printMove(id: CoinId, name: string, move: Move, now: number): Article {
  const { end, pct, span } = move;
  const up = pct > 0;
  const when = new Date(end);
  const day = when.toDateString() === new Date(now).toDateString() ? '오늘' : '어제';
  const clock = day + ' ' + when.getHours() + '시 ' + String(when.getMinutes()).padStart(2, '0') + '분';
  const amount = Math.abs(pct).toFixed(2) + '%';
  const streak = span === '연속';
  const title = streak ? `${name}, 분봉 종가 세 번 연속 상승` : `${name}, ${span} 새 ${up ? DESKS[id].up : DESKS[id].down}`;
  const fact = `${clock}까지 ${streak ? '삼 분' : span} 동안 ${amount} ${up ? '올랐다' : '내렸다'}.`;
  return { id, section: '시세', title, body: fact + ' ' + DESKS[id].column };
}

/** 최신 움직임부터 종목당 한 꼭지. 동시라면 변동 폭, 그마저 같으면 칩 순서. */
export function coinArticles(markets: readonly { id: string; name: string }[], bars: Record<string, MinBar[]>, now: number): Article[] {
  return markets.flatMap(({ id, name }) => {
    if (!isCoin(id)) return [];
    const move = latestMove(bars[id] ?? [], now);
    return move ? [{ move, article: printMove(id, name, move, now) }] : [];
  }).sort((a, b) => b.move.end - a.move.end || Math.abs(b.move.pct) - Math.abs(a.move.pct)).map((x) => x.article);
}

const FLY_NOTICE: Article = {
  id: 'fly-festival', section: '날다람쥐 소식', title: '도토리 축제에 초대합니다',
  body: '날다람쥐코인 거래를 마친 다로미 앞으로 초대장이 왔다. “내 옆자리는 네 몫이야!”',
};
const ADS: Article[] = [
  { id: 'wallet', section: '마을 광고', title: '빨간 실로 기운 지갑을 찾습니다', body: '도토리는 가지셔도 됩니다. 안에 든 가족 그림만 우체통에 넣어 주세요.' },
  { id: 'ink', section: '마을 광고', title: '빈 잉크병 삽니다', body: '뚜껑은 없어도 됩니다. 반딧불이네 등불 가게로 가져오세요.' },
  { id: 'scarf', section: '마을 광고', title: '목도리 끝 풀린 분', body: '느티나무 아래로 오세요. 뜨개질하는 고슴도치가 코를 주워 드립니다.' },
];

/** 실린 시세와 공고가 적은 날에는 마을 줄광고를 배치한다. */
export function composeEdition(coins: Article[], fly: boolean, bust: Pick<BustRow, 'name' | 'cause'> | undefined, date: Date, cluster?: SeenCluster | null, now = date.getTime()): Article[] {
  const articles = [...coins];
  // 합동 청산 호외: 10분 안에 같은 종목 같은 쪽으로 여럿이 터졌으면 맨 위에 싣는다
  if (cluster && now - cluster.seenAt < CLUSTER_MS.paper) {
    const age = Math.max(0, now - cluster.seenAt);
    const when = age < 120_000 ? '방금' : `${Math.floor(age / 60_000)}분 전`;
    articles.unshift({ id: 'cluster', section: '호외', title: clusterHead(cluster), body: `${when} 한꺼번에 ${clusterLoss(cluster)} 도토리가 사라졌다.${cluster.mine ? ' 다로미도 그 안에 있었다.' : ''}` });
  }
  if (fly) articles.splice(Math.min(1, articles.length), 0, FLY_NOTICE);
  if (bust) {
    const alias = bust.name.replace(/\s*#\d{4}$/, '').trim();
    const byline = alias && !/[\d\u00b7]/u.test(alias) ? alias : '숲 손님';
    const cause = { liq: '마지막 거래가 청산됐다.', interest: '이자를 내지 못했다.', overdue: '연체 한도에 닿았다.', noLender: '더 빌릴 곳이 없어졌다.' };
    articles.push({ id: 'bust', section: '숲 전광판', title: `${byline}, 파산 소식`, body: cause[bust.cause] ?? '전광판에 파산 기록이 들어왔다.' });
  }
  const start = date.getDate() % ADS.length;
  for (let i = 0; articles.length < 3; i++) articles.push(ADS[(start + i) % ADS.length]);
  return articles;
}
