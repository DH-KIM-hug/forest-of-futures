// 포지션을 들고 있는 동안의 긴장(U-39 ①)과 자리를 비운 사이 보고서(U-39 ④). 순수 함수 시험.
import { describe, expect, it } from 'vitest';
import { burstTier, dotsOfSec, heroMood, holdBeat, orderOdds, reachOf, reachSecOf, recentRange, stepsOf, tensionOf, typicalRange, type HoldSnap } from '../../src/ui/proto/tension';
import { awayCard, awayDur } from '../../src/ui/proto/away';
import type { AwayReport } from '../../src/engine/types';

/** 값 base 주위를 ±ampPct% 로 오가는 n초 기록 */
const wave = (base: number, ampPct: number, n = 60): number[] => Array.from({ length: n }, (_, i) => base * (1 + (ampPct / 100) * 0.5 * Math.sin(i / 3)));

describe('지난 1분 폭', () => {
  it('최고 − 최저를 지금 값에 견준 %', () => {
    const r = recentRange(wave(1000, 0.1))!;
    expect(r).toBeGreaterThan(0.09);
    expect(r).toBeLessThan(0.11);
  });
  it('기록이 10개보다 적으면 모른다', () => {
    expect(recentRange([1, 2, 3])).toBeNull();
    expect(stepsOf(1, null)).toBeNull();
    expect(tensionOf(1, [1, 2]).text).toBe('시세를 모으는 중');
  });
  it('폭이 0이어도 배수가 터지지 않는다', () => {
    const flat = Array.from({ length: 60 }, () => 100);
    expect(Number.isFinite(stepsOf(0.4, recentRange(flat))!)).toBe(true);
  });
});

describe('청산까지 = 지난 1분 폭의 몇 배', () => {
  it('실제로 잰 값(회차 2): 1분 폭 0.04% 인 장에서 10배는 한참 멀고 200배는 보이는 거리', () => {
    const h = wave(68000, 0.04);
    const t10 = tensionOf(9.9, h), t200 = tensionOf(0.4, h);
    expect(t10.reach).toBe('far');
    expect(t10.dots).toBe(0);
    expect(t200.steps!).toBeGreaterThan(8);
    expect(tensionOf(0.25, h).reach).toBe('seen');
    expect(tensionOf(0.1, h).reach).toBe('tight');
    expect(tensionOf(0.03, h).reach).toBe('edge');
  });
  it('가까울수록 점이 찬다', () => {
    const h = wave(100, 0.1);
    const dots = [5, 1.5, 0.5, 0.25, 0.15, 0.05].map((d) => tensionOf(d, h).dots);
    expect(dots).toEqual([...dots].sort((a, b) => a - b));
    expect(dots[dots.length - 1]).toBe(5);
  });
  it('한 줄에 폭과 배수와 닿을 법한 때가 다 있다', () => {
    expect(tensionOf(0.4, wave(100, 0.1)).text).toMatch(/평소 1분 폭\(0\.10%\)의 \d\.\d배, 한동안은 버틴다/);
  });
  it('단계 경계', () => {
    expect([0.5, 1, 2.9, 3, 7.9, 8].map(reachOf)).toEqual(['edge', 'tight', 'tight', 'seen', 'seen', 'far']);
  });
});

describe('들어가기 전의 셈: 목표 돈까지', () => {
  const base = { claim: 15500, feeRate: 0.0004, maintenanceRate: 0.001, hist: wave(68000, 0.04) };
  it('10배 · 2만 8천: 이자보다 청산이 가깝지는 않지만 시세가 5% 넘게 가야 한다', () => {
    const o = orderOdds({ ...base, margin: 28000, lev: 10 })!;
    expect(o.needPct).toBeCloseTo((15500 / 280000) * 100 + 0.08, 5);
    expect(o.needPct).toBeGreaterThan(5);
    expect(o.liqPct).toBeCloseTo(9.9, 5);
    expect(o.liqFirst).toBe(false);
    expect(o.needSteps!).toBeGreaterThan(100);
    expect(o.text).toMatch(/\+15,500 벌려면 유리한 쪽으로 5\.\d%.*청산까지 9\.9%/);
  });
  it('200배 · 10만: 0.2%도 안 가면 이자 한 번 치, 청산은 0.4%', () => {
    const o = orderOdds({ ...base, margin: 100000, lev: 200 })!;
    expect(o.needPct).toBeLessThan(0.2);
    expect(o.liqPct).toBeCloseTo(0.4, 5);
    expect(o.liqFirst).toBe(false);
  });
  it('너무 작은 판은 청산이 먼저다: 못 번다고 그대로 말한다', () => {
    const o = orderOdds({ ...base, margin: 1000, lev: 10 })!;
    expect(o.liqFirst).toBe(true);
    expect(o.text).toMatch(/반대쪽 .*%에 청산/);
  });
  it('걸 돈이 없으면 셈이 없다', () => {
    expect(orderOdds({ ...base, margin: 0, lev: 10 })).toBeNull();
  });
});

describe('주인공의 몸', () => {
  const o = { hasPos: true, roe: 0, pnl: 0, reach: 'far' as const, nearLiq: false };
  it('포지션이 없으면 그대로, 있으면 폰만 본다', () => {
    expect(heroMood({ ...o, hasPos: false })).toBe('idle');
    expect(heroMood(o)).toBe('phone');
  });
  it('크게 잃는 중이면 서성이고, 크게 따는 중이면 들썩인다', () => {
    expect(heroMood({ ...o, roe: -30, pnl: -8000 })).toBe('pace');
    expect(heroMood({ ...o, roe: 30, pnl: 8000 })).toBe('hop');
    expect(heroMood({ ...o, roe: 3, pnl: 5000 })).toBe('phone'); // 크기는 넣은 돈에 견준다: 3%는 큰 판이 아니다(정산 청구액에 견주지 않는다)
    expect(heroMood({ ...o, roe: 25, pnl: 1000 })).toBe('hop');
  });
  it('청산이 흔들리는 폭 안이면 굳는다', () => {
    expect(heroMood({ ...o, reach: 'edge', roe: 80, pnl: 9000 })).toBe('frozen');
    expect(heroMood({ ...o, nearLiq: true })).toBe('frozen');
  });
});

describe('들고 있는 동안의 속마음', () => {
  const s: HoldSnap = { pnl: 0, roe: 0, heldSec: 10, claim: 15500, reach: 'far', peakPnl: 0, peakRoe: 0, lowRoe: 0, settles: 0 };
  it('아무 일도 없으면 말이 없다', () => {
    expect(holdBeat(s, {})).toBeNull();
  });
  it('크게 벌고 있으면(넣은 돈의 +50% 넘게) 그 숫자를 말한다(U-67: 이자 단위 없이)', () => {
    expect(holdBeat({ ...s, pnl: 16000, roe: 64, peakPnl: 16000, peakRoe: 64 }, {})).toEqual({ key: 'big', text: '지금 청산하면 16,000. 손가락만 떼면 내 거다.' });
    // 정산 청구액(15,500)보다 많아도 넣은 돈에 견줘 작으면 말하지 않는다
    expect(holdBeat({ ...s, pnl: 16000, roe: 16, peakPnl: 16000, peakRoe: 16 }, {})).toBeNull();
  });
  it('같은 말은 포지션마다 한 번', () => {
    expect(holdBeat({ ...s, pnl: 16000, roe: 64, peakPnl: 16000, peakRoe: 64 }, { big: true })).toBeNull();
  });
  it('벌었다가 토해 내면(+25% 넘게 떴다가 3할 아래로): 아까 닫을 걸', () => {
    expect(holdBeat({ ...s, pnl: 2000, roe: 8, peakPnl: 9000, peakRoe: 36 }, {})?.key).toBe('gaveBack');
    expect(holdBeat({ ...s, pnl: 2000, roe: 8, peakPnl: 9000, peakRoe: 20 }, {})).toBeNull();
  });
  it('절반이 녹으면, 물렸다가 본전이 되면', () => {
    expect(holdBeat({ ...s, pnl: -14000, roe: -52, lowRoe: -52 }, {})?.key).toBe('half');
    expect(holdBeat({ ...s, pnl: 120, roe: 0.4, lowRoe: -30 }, {})?.key).toBe('even');
  });
  it('75초 동안 안 움직이면: 수수료만 냈다', () => {
    expect(holdBeat({ ...s, heldSec: 80, pnl: -150, roe: -0.6, lowRoe: -0.7 }, {})?.key).toBe('flat');
    expect(holdBeat({ ...s, heldSec: 80, pnl: -150, roe: -0.6, lowRoe: -20 }, {})).toBeNull(); // 크게 흔들렸다 돌아온 것은 "안 움직인다"가 아니다
  });
  it('정산을 넘겨 들고 있으면, 그리고 청산이 코앞이면 그것이 먼저', () => {
    expect(holdBeat({ ...s, settles: 1 }, {})?.key).toBe('settled');
    expect(holdBeat({ ...s, settles: 1, reach: 'edge', pnl: -9000, roe: -70 }, {})?.key).toBe('edge');
    expect(holdBeat({ ...s, reach: 'tight', pnl: -4000, roe: -40 }, {})?.key).toBe('tight');
  });
});

describe('자리를 비운 사이', () => {
  const rep = (over: Partial<AwayReport> = {}): AwayReport => ({
    awayHours: 0.2, awaySec: 720, fromTick: 1000, toTick: 1720, economySettlements: 2, bankrupt: false,
    openAtLeave: [{ market: 'MDT', dir: 1, lev: 50, margin: 52000 }], settlementSummary: { mined: 26000, power: 0, interest: 29000 },
    entries: [
      { tick: 1000, kind: 'away', text: '자리를 비움' },
      { tick: 1134, kind: 'liq', text: '멍도토 롱 50배 강제 청산', amount: -52000 },
      { tick: 1360, kind: 'quit:hamster', text: '알바 햄스터가 일당을 못 받고 나갔다', amount: 1800 },
      { tick: 1720, kind: 'back', text: '돌아옴' },
    ], ...over,
  });
  const o = { names: { MDT: '멍도토' }, openNow: 0, interval: 180 };
  it('시간 표기', () => {
    expect([40, 720, 3700, 90000].map(awayDur)).toEqual(['40초', '12분', '1시간 1분', '1일 1시간']);
  });
  it('U-58 포지션에 일어난 일만 줄로, 나간 지 얼마 만인지와 함께(정산 쪽 기록은 적지 않는다)', () => {
    const c = awayCard(rep(), { cash: 60000, debt: 500000 }, { cash: 4000, debt: 500000 }, o);
    expect(c.title).toBe('자리를 비운 12분');
    expect(c.rows.map((r) => r.text)).toEqual(['멍도토 롱 50배 강제 청산']);
    expect(c.rows[0]).toMatchObject({ amount: -52000, tone: 'loss', after: '나간 지 2분' });
    expect(c.left).toEqual(['멍도토 롱 50배']);
    expect(c.cashDelta).toBe(-56000);
    expect(c.debtDelta).toBe(0);
  });
  it('U-58 추심원 쪽지: 문 앞에서 기다렸고 이자는 안 붙었다. 정산 한 번 길이도 안 비웠으면 쪽지 없음', () => {
    const note = (awaySec: number) => awayCard(rep({ awaySec, economySettlements: 0 }), { cash: 0, debt: 0 }, { cash: 0, debt: 0 }, o).note;
    expect(note(720)).toBe('문 앞에서 기다렸어요. 안 계시면 안 받아요. 이자도 안 붙였어요.');
    expect(note(3 * 3600)).toBe('문 앞에 쭈그려 앉아 기다렸어요. 다리 저려요. 이자는 안 붙였어요.');
    expect(note(2 * 86400)).toBe('문 앞에서 밤을 샜어요. 이자는 안 붙였어요. 대신 이제 놓치지 않아요.');
    expect(note(90)).toBeNull();
    for (const s of [720, 3 * 3600, 2 * 86400]) expect(note(s)).not.toContain('·');
  });
  it('익절은 이익으로 적힌다', () => {
    const c = awayCard(rep({ entries: [{ tick: 1100, kind: 'tp', text: '멍도토 롱 50배 익절', amount: 26000 }] }), { cash: 0, debt: 0 }, { cash: 78000, debt: 0 }, o);
    expect(c.rows[0]).toMatchObject({ tone: 'gain', amount: 26000 });
  });
});

describe('배율과 종목에 맞춘 게이지(U-49)', () => {
  it('200배 날다람쥐(청산 0.4%, 평소 1분 폭 0.6%)도 늘 꽉 차지 않는다: 멀어지면 줄고 다가오면 찬다', () => {
    const h = wave(100, 0.6, 600);
    const at = [0.9, 0.6, 0.4, 0.25, 0.15].map((d) => tensionOf(d, h).dots);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect(at[0]).toBeLessThan(5);
    expect(at[at.length - 1]).toBe(5);
    expect(new Set(at).size).toBeGreaterThanOrEqual(3);
  });
  it('평소 폭은 1분씩 끊어 잰 폭의 가운데 값: 방금 한 번 튄 급등락에 끌려가지 않는다', () => {
    const calm = wave(100, 0.1, 540);
    const spike = Array.from({ length: 60 }, (_, i) => 100 * (1 + 0.05 * Math.sin(i / 5)));
    const r = typicalRange([...calm, ...spike])!;
    expect(r).toBeLessThan(0.2);
  });
  it('닿을 법한 때는 폭의 제곱으로 는다', () => {
    expect(reachSecOf(1)).toBe(60);
    expect(reachSecOf(2)).toBe(240);
    expect(dotsOfSec(5)).toBe(5);
    expect(dotsOfSec(3600)).toBe(0);
  });
  it('들어가기 전: 청산이 평소 1분 폭 안이면 경고 한 줄', () => {
    const o = orderOdds({ claim: 5130, feeRate: 0.0001, maintenanceRate: 0.001, hist: wave(100, 0.6, 600), margin: 25000, lev: 200 })!;
    expect(o.tight).toMatch(/청산 0\.40%가 평소 1분 폭\(0\.\d+%\) 안이다/);
    const o10 = orderOdds({ claim: 5130, feeRate: 0.0001, maintenanceRate: 0.001, hist: wave(100, 0.6, 600), margin: 25000, lev: 10 })!;
    expect(o10.tight).toBeNull();
  });
  it('이긴 판의 등급: ROE 등급뿐(U-67: 「이자 벌었다」는 뺐다)', () => {
    expect(burstTier(-5, 100)).toBeNull();
    expect(burstTier(3, 100)).toBeNull();
    expect(burstTier(12, 1000)).toBeNull();
    expect(burstTier(120, 100)!.lv).toBe(3);
  });
});
