// 실적 발표(U-87)의 화면 쪽. 엔진은 시계를 모른다: 그날의 전광판 날짜(한국 시각 아침 8시에 바뀐다, kst.ts kstBoardDate)를 행동 stockDay 로 넣는다.
// 살림이 맞춘 날짜(run.stocks.earnDay)보다 새 날이면 보낸다. 그날 처음 켰을 때, 켜 둔 채 아침 8시를 넘겼을 때다.
// 발표가 났고 이 기기에 증권 탭이 열려 있으면 알림 한 줄을 돌려준다(띄우는 것은 watch.ts). 처음 맞추는 날짜(새 생, 옛 저장)는 조용히 맞춘다.
// 화면이 가려진 동안에는 보내지 않는다: 다시 보일 때 발표와 알림이 같이 온다(가려진 사이에 알림이 떴다 사라지지 않게).
import { kstBoardDate } from '../../engine/kst';
import { stockEarnLine } from '../../engine/stocks';
import { useGame } from '../../store/gameStore';
import { stockOpen } from './stockUnlock';

/** 지금 시각으로 실적 날짜를 맞춘다. 새 발표의 알림 한 줄, 없으면 null. visible = 화면이 보이는가 */
export function stockDaySync(nowMs: number, visible = true): string | null {
  if (!visible) return null;
  const { g, act } = useGame.getState();
  const s = g.run.stocks;
  if (!s || g.run.over) return null;
  const date = kstBoardDate(nowMs);
  if (s.earnDay !== undefined && s.earnDay >= date) return null;
  const r = act({ type: 'stockDay', date });
  if (!r.ok || r.code !== 'earn' || !stockOpen()) return null;
  return stockEarnLine(useGame.getState().g);
}
