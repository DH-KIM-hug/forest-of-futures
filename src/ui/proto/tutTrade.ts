// 튜토리얼 판 표시(RunState.tutTrade): 길잡이 판을 여는 동안 켠다. 여기서 연 판은 거래 기록에 tut 가 붙고 거래액과 승급 셈에서 빠진다(frxRank.ts).
import { useGame } from '../../store/gameStore';
import { clone } from '../../engine/game';
import { useUI } from '../uiStore';

/** 튜토리얼 판 표시를 켜거나 끈다. 이미 그 값이면 아무것도 하지 않는다 */
export function setTutTrade(on: boolean): void {
  const st = useGame.getState();
  if (!!st.g.run.tutTrade === on) return;
  const g = clone(st.g);
  if (on) g.run.tutTrade = true;
  else delete g.run.tutTrade;
  st.setGame(g);
}

/** 길잡이에서 건 출구(익절과 손절, 넣은 돈의 몇 배든 %든)를 지운다. 길잡이 뒤 첫 실전 주문에 그대로 넘어가지 않게 */
export const clearTutorialStops = (): void => useUI.getState().setTrade({ tp: null, sl: null, tpK: null, slK: null });
