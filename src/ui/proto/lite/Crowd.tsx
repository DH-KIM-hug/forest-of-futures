// 숲 단타방의 쏠림(재미 확장 5단계): 그 종목에 지금 실제로 열린 판의 롱, 숏 줄다리기.
// 열린 판이 셋이 안 되면 아무것도 그리지 않는다. 마을 사람의 숫자는 섞지 않는다(presence.ts).
import { useEffect } from 'react';
import { crowdShare, usePresence, watchGuests } from '../presence';
import { CrowdTugBar } from './ExpansionCards';
import './crowd.css';

/** 손님 목록을 보는 화면이 열려 있는 동안만 서버를 읽는다 */
export function useGuestWatch(): void {
  useEffect(() => { watchGuests(true); return () => watchGuests(false); }, []);
}
/** 그 종목의 쏠림(없으면 null) */
export const useCrowd = (market: string) => crowdShare(usePresence((s) => s.crowd), market);

export function CrowdBar({ market }: { market: string }) {
  const sh = useCrowd(market);
  if (!sh) return null;
  return <div className="cw-bar" data-crowd={market}><CrowdTugBar longPct={sh.longPct} /></div>;
}
