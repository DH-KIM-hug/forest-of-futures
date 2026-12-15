// 엔딩 도감 보상의 화면 글. 순수: 엔진 값만 읽는다. 황금 도토코인이라는 말은 라이트 화면에 없다.
import type { GameState } from '../../../engine/types';
import { nextMilestone, liteSeenCount } from '../../../engine/liteFruit';

/** 도감 보상의 짧은 이름(사용자: 「새 생마다…」 같은 긴 말은 별로). 칸 이름과 다음 보상 줄에 쓴다 */
export function milestoneShort(m: { perk?: string; value?: number; name?: string }): string {
  if (m.perk === 'cash') return `+${Math.round((m.value ?? 0) / 10000)}만`;
  if (m.perk === 'rate') return '이자 할인';
  if (m.perk === 'case') return '폰 케이스';
  if (m.perk === 'title') return '칭호';
  if (m.perk === 'complete') return '???';
  return m.name ?? '';
}
/** 다음 도감 보상까지: 「5개 더 보면 +1만」 */
export function nextText(seen: number): string {
  const nx = nextMilestone(seen);
  return nx ? `${nx.left}개 더 보면 ${milestoneShort(nx.m)}` : '보상을 다 받았다';
}

/** 지금 도감 수 */
export const seenOf = (g: GameState): number => liteSeenCount(g.family.liteBook);
