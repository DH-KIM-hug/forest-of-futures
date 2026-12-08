// 내 주식의 소식(숲속 증권, engine/stocks.ts)을 있던 알림 줄에 한 줄로 낸다. 거래 탭에 새 칸을 두지 않는다(계획서 공통 원칙 3).
// 오는 것: 대주주 취임(그 기관의 인사), 들고 있던 종목의 상장폐지, 정산의 급매, 가진 종목의 급등과 폭락.
// 안 가진 종목의 소식은 주식 탭의 소식 줄에만 있다. 청산이 코앞인 동안에는 기다렸다가 온다(watch.ts sayCalm).
import { useEffect } from 'react';
import { STOCK_NEWS, stockById, stockNewsLines } from '../../engine/stocks';
import type { GameState } from '../../engine/types';
import { useGame } from '../../store/gameStore';
import { sayCalm } from './watch';

/** after 번 뒤에 생긴 내 소식(오래된 것부터). n = 소식의 차례 번호 */
export function stockAlerts(g: GameState, after: number): { n: number; text: string }[] {
  return stockNewsLines(g).filter((l) => l.mine && l.n > after).reverse().map((l) => {
    const d = stockById[l.id];
    if (l.kind === 'seat' && d?.seat?.toast) return { n: l.n, text: d.seat.toast };
    if (l.kind === 'delist' && STOCK_NEWS.delistMine) return { n: l.n, text: STOCK_NEWS.delistMine.replace('{name}', d?.name ?? l.id) };
    return { n: l.n, text: l.text };
  });
}

const lifeKey = (g: GameState): string => `${g.run.seed}:${g.family.generation}`;

/** 화면 없는 지킴이: 판이 바뀔 때마다 새 소식을 본다. 다른 생이나 불러온 저장의 옛 소식은 다시 말하지 않는다 */
export function StockWatch(): null {
  useEffect(() => {
    const g0 = useGame.getState().g;
    let key = lifeKey(g0), seen = g0.run.stocks?.newsSeq ?? 0;
    return useGame.subscribe((s) => {
      const g = s.g, seq = g.run.stocks?.newsSeq ?? 0;
      if (lifeKey(g) !== key) { key = lifeKey(g); seen = seq; return; }
      if (seq <= seen) { seen = seq; return; }
      const fresh = stockAlerts(g, seen);
      seen = seq;
      if (g.run.over) return;
      for (const a of fresh.slice(-2)) sayCalm(a.text, 4500);
    });
  }, []);
  return null;
}
