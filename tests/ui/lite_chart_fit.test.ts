// 라이트 차트: 가격 꼬리표는 늘 한 열, 세로 배율은 포지션 자리가 납작해지지 않게 스스로 맞춘다(2026-12-08 사용자 지시)
import { describe, expect, it } from 'vitest';
import { FOCUS_MIN, LITE_TAG_HEIGHT, LITE_TAG_PITCH, RANGE_PAD, liteChartRange, placeLiteChartTags } from '../../src/ui/proto/lite/chartFit';

const tag = (key: string, price: number, edge?: 'up' | 'down') => ({ key, cls: key, label: key, price, edge });
/** 차트와 같은 셈: 여백을 붙인 범위에서 가격 → 높이(px) */
const projector = (r: { lo: number; hi: number }, h: number) => {
  const pad = (r.hi - r.lo) * RANGE_PAD;
  const lo = r.lo - pad, hi = r.hi + pad;
  return (p: number) => ((hi - p) / (hi - lo)) * h;
};
/** 한 열에서 두 꼬리표 가운데 사이의 최소 거리: 꼬리표 높이 + 틈 2px */
const T = LITE_TAG_PITCH;

describe('라이트 차트 세로 배율', () => {
  it('시세 폭이 좁으면 예전처럼 시세와 진입가, 청산가를 모두 담는다', () => {
    expect(liteChartRange(99.9, 100.1, 100, { entry: 100, liq: 99.5 })).toEqual({ lo: 99.5, hi: 100.1 });
  });

  it('옛 시세가 멀리 있으면 포지션 자리가 차트 높이의 일정 몫이 되도록 먼 쪽을 자른다', () => {
    // 2026-12-08 화면: 135.04 까지 올랐다가 133.28 로 내려온 2분, 200배 롱 진입 133.53, 청산 132.99
    const r = liteChartRange(133.2, 135.04, 133.28, { entry: 133.53, liq: 132.99 });
    expect(r.lo).toBeCloseTo(132.99, 6);
    expect(r.hi).toBeLessThan(135.04);
    const padded = (r.hi - r.lo) * (1 + RANGE_PAD * 2);
    expect((133.53 - 132.99) / padded).toBeCloseTo(FOCUS_MIN, 6);
  });

  it('그 배율이면 진입, 지금, 청산 꼬리표가 한 열에 제 높이로 선다', () => {
    const r = liteChartRange(133.2, 135.04, 133.28, { entry: 133.53, liq: 132.99 });
    const project = projector(r, 180);
    const placed = placeLiteChartTags([tag('now', 133.28), tag('entry', 133.53), tag('liq', 132.99)], project, 180);
    expect(placed).toHaveLength(3);
    for (const t of placed) expect(Math.abs(t.y - t.at)).toBeLessThan(0.5);
    const ys = placed.map((t) => t.y).sort((a, b) => a - b);
    expect(ys[1] - ys[0]).toBeGreaterThanOrEqual(T);
    expect(ys[2] - ys[1]).toBeGreaterThanOrEqual(T);
  });

  it('이익 중이면 지금 값까지가 포지션 자리다: 멀리 달아난 만큼 넓게 본다', () => {
    // 진입 100, 청산 99.5, 지금 101.5. 자리는 2, 한도는 2 / 0.3 / 1.2 = 5.56 이라 시세 폭 2.1 은 그대로 담긴다
    expect(liteChartRange(99.8, 101.6, 101.5, { entry: 100, liq: 99.5 })).toEqual({ lo: 99.5, hi: 101.6 });
  });

  it('숏도 같다: 청산가는 위에 남고 아래쪽 옛 시세가 잘린다', () => {
    const r = liteChartRange(98, 100.3, 100.2, { entry: 100, liq: 100.5 });
    expect(r.hi).toBeCloseTo(100.5, 6);
    expect(r.lo).toBeGreaterThan(98);
    expect(0.5 / ((r.hi - r.lo) * (1 + RANGE_PAD * 2))).toBeCloseTo(FOCUS_MIN, 6);
  });

  it('위아래로 다 넘치면 넘친 만큼 비례해서 나눠 자른다', () => {
    const r = liteChartRange(97, 104, 99.5, { entry: 100, liq: 99 });
    const cap = 1 / FOCUS_MIN / (1 + RANGE_PAD * 2);
    expect(r.hi - r.lo).toBeCloseTo(cap, 6);
    // 위로 4, 아래로 2 넘쳤다: 남는 폭을 2 대 1 로
    expect((r.hi - 100) / (99 - r.lo)).toBeCloseTo(2, 6);
  });
});

describe('라이트 차트 가격 꼬리표: 한 열', () => {
  const flat = (p: number) => p; // 가격 = 높이(px)

  it('서로 떨어져 있으면 모두 제 가격 높이에 선다', () => {
    const placed = placeLiteChartTags([tag('now', 80), tag('entry', 30), tag('liq', 150)], flat, 180);
    expect(placed.map((t) => [t.key, t.y])).toEqual([['entry', 30], ['now', 80], ['liq', 150]]);
    expect(placed.every((t) => t.y === t.at)).toBe(true);
  });

  it('겹치면 옆 열을 쓰지 않고 위아래로 비킨다: 청산은 제자리, 지금 값이 그다음, 진입이 가장 많이 비킨다', () => {
    // 옛 배율의 그 화면: 진입 129, 지금 146, 청산 165 (차트 높이 180)
    const placed = placeLiteChartTags([tag('now', 146), tag('entry', 129), tag('liq', 165)], flat, 180);
    const by = Object.fromEntries(placed.map((t) => [t.key, t]));
    expect(Math.abs(by.liq.y - 165)).toBeLessThan(0.5);
    // 맞붙지 않게 꼬리표 높이에 틈 2px 을 더해 쌓는다
    expect(by.liq.y - by.now.y).toBeCloseTo(LITE_TAG_HEIGHT + 2, 2);
    expect(by.now.y - by.entry.y).toBeCloseTo(LITE_TAG_HEIGHT + 2, 2);
    expect(Math.abs(by.now.y - 146)).toBeLessThan(Math.abs(by.entry.y - 129));
    expect(placed.every((t) => !('lane' in t))).toBe(true);
  });

  it('진입 직후(지금 값 = 진입가)에는 지금 값이 제자리에 있고 진입이 청산 반대쪽으로 비킨다', () => {
    const long = Object.fromEntries(placeLiteChartTags([tag('now', 60), tag('entry', 60), tag('liq', 150)], flat, 180).map((t) => [t.key, t]));
    expect(Math.abs(long.now.y - 60)).toBeLessThan(1);
    expect(long.entry.y).toBeLessThan(long.now.y - T + 1e-6);
    const short = Object.fromEntries(placeLiteChartTags([tag('now', 120), tag('entry', 120), tag('liq', 30)], flat, 180).map((t) => [t.key, t]));
    expect(Math.abs(short.now.y - 120)).toBeLessThan(1);
    expect(short.entry.y).toBeGreaterThan(short.now.y + T - 1e-6);
  });

  it('진입가를 살짝 넘나드는 동안에는 진입 꼬리표가 위아래로 튀지 않는다', () => {
    const side = (now: number) => {
      const by = Object.fromEntries(placeLiteChartTags([tag('now', now), tag('entry', 60), tag('liq', 150)], flat, 180).map((t) => [t.key, t]));
      return Math.sign(by.entry.y - by.now.y);
    };
    expect([63, 61, 60, 59, 57].map(side)).toEqual([-1, -1, -1, -1, -1]);
    // 확실히 넘어가면(이익 쪽으로 4px 넘게) 그때 자리를 바꾼다
    expect(side(50)).toBe(1);
  });

  it('차트 밖으로 밀려나지 않는다: 위 끝에서 겹치면 아래로 쌓인다', () => {
    const placed = placeLiteChartTags([tag('now', 5), tag('entry', 3), tag('liq', 150)], flat, 180);
    const by = Object.fromEntries(placed.map((t) => [t.key, t]));
    expect(by.entry.y).toBeGreaterThanOrEqual(0);
    expect(by.now.y - by.entry.y).toBeGreaterThanOrEqual(T - 1e-6);
  });

  it('범위 밖 가격은 화살표 자리(위아래 끝)에 선다', () => {
    const placed = placeLiteChartTags([tag('tp', -40, 'up'), tag('now', 90), tag('liq', 150)], flat, 180);
    expect(placed.find((t) => t.key === 'tp')).toMatchObject({ edge: 'up', y: LITE_TAG_HEIGHT / 2 });
  });

  it('다섯 개가 한 가격에 몰려도 한 열에 순서대로 쌓이고 청산이 제자리를 지킨다', () => {
    const placed = placeLiteChartTags(['now', 'entry', 'sl', 'tp', 'liq'].map((k) => tag(k, 120)), flat, 180);
    expect(placed.map((t) => t.key)).toEqual(['tp', 'entry', 'now', 'sl', 'liq']);
    expect(Math.abs(placed[4].y - 120)).toBeLessThan(0.5);
    for (let i = 1; i < placed.length; i++) expect(placed[i].y - placed[i - 1].y).toBeGreaterThanOrEqual(T - 1e-6);
  });

  it('차트가 아주 낮아 다 못 서면 덜 급한 것부터 뺀다: 청산과 지금 값이 끝까지 남는다', () => {
    const placed = placeLiteChartTags(['now', 'entry', 'sl', 'tp', 'liq'].map((k, i) => tag(k, 5 + i * 6)), flat, 34);
    expect(placed.map((t) => t.key).sort()).toEqual(['liq', 'now']);
    for (const t of placed) { expect(t.y).toBeGreaterThanOrEqual(0); expect(t.y).toBeLessThanOrEqual(34); }
  });
});
