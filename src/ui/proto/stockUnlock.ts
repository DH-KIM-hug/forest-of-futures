// 증권 탭 열림(사용자 결정 2026-11-29): 빚을 한 번이라도 다 갚으면 증권 탭이 생긴다. 한 번 열리면 계속 열려 있다(빚이 다시 생겨도, 생이 바뀌어도).
//   - 기록은 이 기기 전체에 남는다: localStorage 'fof.stock.unlock.v1' (&new=1 이면 fof.* 와 함께 지워진다)
//   - 장면 건너뛰기(&pdev)와 치트(&cheat)는 저장을 읽지도 쓰지도 않는다(메모리에서만)
// 이 파일은 게임 상태를 모른다: watch.ts 가 완납을 알려 준다(stockOpenOnRepay).
import { create } from 'zustand';

export const STOCK_UNLOCK_KEY = 'fof.stock.unlock.v1';

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
const memOnly = !!q.get('pdev') || q.get('cheat') === '1';

function readOpen(): boolean {
  if (memOnly) return q.get('pstock') === '1';
  if (typeof window === 'undefined') return false;
  try {
    const s = window.localStorage.getItem(STOCK_UNLOCK_KEY);
    return !!s && JSON.parse(s)?.open === true;
  } catch { return false; }
}

interface StockUi { open: boolean }
export const useStockUnlock = create<StockUi>(() => ({ open: readOpen() }));

/** 증권 탭이 열렸나 */
export const stockOpen = (): boolean => useStockUnlock.getState().open;

/** 빚을 다 갚았다(watch.ts 가 처음 다 갚은 순간 부른다). 이미 열렸으면 아무 일도 없다 */
export function stockOpenOnRepay(): void {
  if (stockOpen()) return;
  useStockUnlock.setState({ open: true });
  if (memOnly || typeof window === 'undefined') return;
  try { window.localStorage.setItem(STOCK_UNLOCK_KEY, JSON.stringify({ open: true })); } catch { /* 저장이 막혀도 이번 판은 열린다 */ }
}
