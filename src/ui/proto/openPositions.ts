// 열린 포지션(화면이 읽는 모양).
import { useGame } from '../../store/gameStore';
import { positionView, type PositionView } from '../vm/trade';
import { tradeNet } from './watch';

/** 열린 포지션 + 이 거래로 지금까지 늘거나 준 돈(net: 들어갈 때·나올 때 수수료 포함)과 그 비율(netRoe, 넣은 돈 대비 %).
 *  화면의 큰 숫자는 전부 이 값을 쓴다 — 시세만 본 손익(pnl·roe)은 수수료가 빠져 있어 200배에서는 "+1.3%"인데 닫으면 −15%였다(회차 2 에서 본 것). */
export type OpenPos = PositionView & { net: number; netRoe: number };
export function useOpenPositions(): OpenPos[] {
  const g = useGame((s) => s.g);
  return Object.keys(g.run.positions).map((m) => {
    const v = positionView(g, m);
    const raw = g.run.positions[m];
    if (!v || !raw) return null;
    const net = tradeNet(raw, v.back);
    return { ...v, net, netRoe: (net / Math.max(1, raw.margin0)) * 100 };
  }).filter((x): x is OpenPos => !!x);
}
