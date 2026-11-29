// 증권 탭 열림(사용자 결정 2026-11-29): 원금을 다 갚고(빚 0) 순자산이 100만 원 넘으면 열린다. 한 번 열리면 계속 열려 있다(빚이 다시 생겨도, 생이 바뀌어도).
//   - 탭은 라이트에서 처음부터 자리가 보이고, 열리기 전에는 자물쇠다(StockTab.tsx 의 STOCK_LOCK_HINT).
//   - 기록은 이 기기 전체에 남는다: localStorage 'fof.stock.unlock.v1' (&new=1 이면 fof.* 와 함께 지워진다)
//   - 장면 건너뛰기(&pdev)와 치트(&cheat)는 저장을 읽지도 쓰지도 않는다(메모리에서만)
// 이 파일은 게임 상태를 모른다: watch.ts 가 빚과 순자산을 넘긴다(stockCheck).
import { create } from 'zustand';

export const STOCK_UNLOCK_KEY = 'fof.stock.unlock.v1';
/** 열리는 순자산 문턱(도토리) */
export const STOCK_NET_MIN = 1_000_000;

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

/** 빚이 0이고 순자산이 문턱을 넘으면 연다. 이미 열렸으면 아무 일도 없다. 빚이 다시 생겨도 닫히지 않는다 */
export function stockCheck(debt: number, net: number): void {
  if (stockOpen()) return;
  if (debt !== 0 || net < STOCK_NET_MIN) return;
  useStockUnlock.setState({ open: true });
  if (memOnly || typeof window === 'undefined') return;
  try { window.localStorage.setItem(STOCK_UNLOCK_KEY, JSON.stringify({ open: true })); } catch { /* 저장이 막혀도 이번 판은 열린다 */ }
}
