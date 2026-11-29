// 증권 탭 열림(사용자 결정 2026-11-29): 원금을 다 갚고(빚 0) 순자산이 100만 원을 넘으면 열린다. 한 번 열리면 계속 열려 있다.
import { describe, expect, it } from 'vitest';
import { stockCheck, stockOpen, STOCK_NET_MIN, STOCK_UNLOCK_KEY } from '../../src/ui/proto/stockUnlock';

describe('증권 탭 열림', () => {
  it('처음에는 닫혀 있고, 문턱은 순자산 100만 원이다', () => {
    expect(stockOpen()).toBe(false);
    expect(STOCK_NET_MIN).toBe(1_000_000);
    expect(STOCK_UNLOCK_KEY).toBe('fof.stock.unlock.v1');
  });
  it('빚이 남아 있으면 순자산이 아무리 많아도 열리지 않는다', () => {
    stockCheck(1, 5_000_000);
    expect(stockOpen()).toBe(false);
  });
  it('빚이 0이라도 순자산이 100만 원 아래면 열리지 않는다', () => {
    stockCheck(0, 999_999);
    expect(stockOpen()).toBe(false);
  });
  it('빚이 0이고 순자산이 100만 원을 넘으면 열린다', () => {
    stockCheck(0, 1_000_000);
    expect(stockOpen()).toBe(true);
  });
  it('한 번 열리면 빚이 다시 생겨도, 순자산이 줄어도 닫히지 않는다', () => {
    stockCheck(300_000, 0);
    expect(stockOpen()).toBe(true);
  });
});
