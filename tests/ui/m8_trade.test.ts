// M8 화면(거래 탭·선물 계좌 개설·시간표)의 읽기 모델 시험.
import { describe, expect, it } from 'vitest';
import { A, bare, openFutures, settleOnce } from '../engine/helpers';
import { chartModel, awayDuration, levRuler, orderPreview, positionView, fmtPrice } from '../../src/ui/vm/trade';
import { onBackground } from '../../src/engine/offline';

describe('AC-v2-145 차트 세로축', () => {
  it('68,000 ~ 68,040 이면 그 범위(여백 포함)에 맞추고 "화면 전체 0.06%"', () => {
    const prices = Array.from({ length: 120 }, (_, i) => 68000 + (i % 2 === 0 ? 0 : 40));
    const m = chartModel(prices);
    expect(m.dataLo).toBe(68000);
    expect(m.dataHi).toBe(68040);
    expect(m.lo).toBeLessThan(68000);
    expect(m.hi).toBeGreaterThan(68040);
    expect(m.hi - m.lo).toBeLessThan(60); // 범위에 맞춘다(전체 가격대가 아님)
    expect(m.label).toBe('차트 세로 폭 0.06%');
  });
  it('최근 120초만 본다, 평평해도 최소 폭이 있다', () => {
    const m = chartModel([1, 1, 1, ...Array.from({ length: 120 }, () => 100)]);
    expect(m.dataLo).toBeLessThan(m.dataHi);
    expect(m.n).toBe(120);
  });
});

describe('배율 눈금자와 주문 미리보기', () => {
  it('처음부터 50배, 그 위는 발도장 한 번(U-47): 거래 수와 무관하게 확인서 한 장이 남은 칸', () => {
    const g = bare();
    openFutures(g, 10);
    g.run.futures.closedTrades = 0;
    const r = levRuler(g);
    expect(r.map((n) => n.lev)).toEqual([1, 2, 5, 10, 25, 50, 100, 200]);
    expect(r.filter((n) => n.locked).map((n) => n.lev)).toEqual([100, 200]);
    expect(r.filter((n) => n.seal).map((n) => n.lev)).toEqual([100, 200]);
    expect(r.find((n) => n.lev === 200)!.lockText).toContain('발도장');
    expect(r.find((n) => n.lev === 100)!.hot).toBe(true);
    g.run.futures.waiver = true;
    expect(levRuler(g).filter((n) => n.locked)).toEqual([]);
  });
  it('안내 한 줄: 증거금, 수수료(첫 10거래는 0, 그 뒤 0.01%), 청산가(%)', () => {
    const g = bare();
    openFutures(g, 50);
    g.run.cash = 100_000;
    const p = orderPreview(g, 'DTC', 1, 25, 25);
    expect(p.margin).toBe(25_000);
    expect(p.fee).toBe(0); // 오픈 기념: 생마다 처음 10거래는 수수료가 없다(balance.json trading.openingEvent)
    expect(p.info).toBe('증거금 25,000 · 수수료 0 · 청산가 65,348(−3.9%)'.replace('65,348', fmtPrice('DTC', p.liq)));
    expect(p.info).toMatch(/청산가 65,3\d\d\(−3\.9%\)/);
    expect(p.reason).toBeNull();
    g.run.stats.freeTradesUsed = 10; // 무료 거래를 다 쓴 뒤: afterFeeRate 0.01%, 명목 625,000 이면 62.5 를 올려 63
    const q = orderPreview(g, 'DTC', 1, 25, 25);
    expect(q.margin).toBe(25_000);
    expect(q.fee).toBe(63);
    expect(q.liq).toBe(p.liq);
  });
  it('지연·정지·현금 부족이면 이유가 나온다', () => {
    const g = bare();
    openFutures(g, 50);
    g.run.marketStatus = 'delayed';
    expect(orderPreview(g, 'DTC', 1, 10, 25).reason).toContain('지연');
    g.run.marketStatus = 'halted';
    expect(orderPreview(g, 'DTC', 1, 10, 25).reason).toContain('정지');
    g.run.marketStatus = 'open';
    g.run.cash = 500;
    expect(orderPreview(g, 'DTC', 1, 10, 25).reason).toBeTruthy();
  });
});

describe('포지션 줄', () => {
  it('ROE와 꼬리표(빌린 돈)', () => {
    const g = bare();
    openFutures(g, 50);
    g.run.cash = 100_000;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 25, marginPct: 25 }).ok).toBe(true);
    const p = g.run.positions.DTC;
    p.fundedBy = 'capital';
    const v = positionView(g, 'DTC')!;
    expect(v.dirText).toBe('롱');
    expect(v.lev).toBe(25);
    expect(v.tags).toEqual(['캐피탈에서 빌린 돈']);
    expect(v.liq).toBeLessThan(v.entry);
    expect(positionView(g, 'BTH')).toBeNull();
  });
});

describe('자리를 비운 사이 시간표', () => {
  it('시간 표기', () => {
    expect(awayDuration(45 * 60)).toBe('45분');
    expect(awayDuration(26 * 3600)).toBe('1일 2시간');
  });
});
