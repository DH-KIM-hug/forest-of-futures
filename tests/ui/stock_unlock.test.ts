// 증권 탭 열림(사용자 결정 2026-11-29): 빚을 한 번 다 갚으면 열리고, 한 번 열리면 계속 열려 있다.
import { describe, expect, it } from 'vitest';
import { stockOpen, stockOpenOnRepay, STOCK_UNLOCK_KEY } from '../../src/ui/proto/stockUnlock';

describe('증권 탭 열림', () => {
  it('처음에는 닫혀 있다(저장이 없다)', () => {
    expect(stockOpen()).toBe(false);
    expect(STOCK_UNLOCK_KEY).toBe('fof.stock.unlock.v1');
  });
  it('빚을 다 갚으면 열리고, 다시 불러도 열려 있다', () => {
    stockOpenOnRepay();
    expect(stockOpen()).toBe(true);
    stockOpenOnRepay(); // 두 번째는 아무 일도 없다
    expect(stockOpen()).toBe(true);
  });
});
