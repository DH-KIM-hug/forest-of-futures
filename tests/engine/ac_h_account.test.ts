import { describe, it, expect } from 'vitest';
import { A, bare } from './helpers';
import { levCapNow, waiverAvailable } from '../../src/engine/futures';

/** 오소리 대부에서 한 번 빌린 판: 계좌를 열 수 있다(progression.ts openAccount) */
function ready() {
  const g = bare();
  expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
  return g;
}

describe('B. 선물 계좌 개설과 배율 상한 (M2)', () => {
  it('AC-v2-21(U-47) 개설 직후 50배까지 되고 100배는 잠김, 확인서에 발도장을 찍는 순간 200배(waiver). 끝난 거래 수는 보지 않는다', () => {
    const g = ready();
    expect(A(g, { type: 'openAccount' }).ok).toBe(true);
    expect(levCapNow(g.run)).toBe(50);
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 100, margin: 1000 }).code).toBe('cap');
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 50, margin: 1000 }).ok).toBe(true);
    A(g, { type: 'close', market: 'DTC' });
    expect(g.run.futures.closedTrades).toBe(1);
    expect(levCapNow(g.run)).toBe(50); // 거래를 쌓아도 저절로 오르지 않는다
    g.run.futures.closedTrades = 0; // 거래가 하나도 없어도 확인서는 받을 수 있다
    expect(waiverAvailable(g.run)).toBe(true);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
    expect(levCapNow(g.run)).toBe(200);
    expect(waiverAvailable(g.run)).toBe(false);
    expect(A(g, { type: 'signWaiver' }).ok).toBe(false); // 생마다 한 번
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 1000 }).ok).toBe(true);
    expect(g.run.eventLog.some((e) => e.kind === 'waiver')).toBe(true);
  });
});
