// 날다람쥐 길잡이: 주문 뒤(들고 있는 동안)는 차트를 밝혀 두고, 기다리는 걸음에는 차트에 테두리를 둘러 자리를 알린다.
// 눌리는 곳은 그대로다(행동 걸음은 비춘 단추, 들고 있는 동안은 [정리하기]). 말풍선은 차트를 덮지 않는다.
import { describe, expect, it } from 'vitest';
import { FT_STEPS } from '../../src/ui/proto/lite/flyTutSteps';
import { placeBubble, spotsOf } from '../../src/ui/proto/lite/FlyTutorial';

const box = (x: number, y: number, w = 100, h = 50) => ({ x, y, w, h });
const close = box(10, 700);
const chart = box(0, 300, 390, 400);
const stepOf = (id: string) => FT_STEPS.find((s) => s.id === id)!;
/** 걸음의 목표 자리(화면이 찾는 것과 같은 모양): 목표가 닫기 단추면 그 자리, 없으면 목표 없음 */
const layoutFor = (id: string) => {
  const s = stepOf(id);
  const target = s.target === 'close' ? close : s.target ? box(0, 0) : null;
  return { target, close, chart };
};

describe('주문 뒤 차트 밝히기', () => {
  it('들고 있는 동안의 걸음(손익, 청산 자리, 기다림)은 차트를 밝힌다', () => {
    const hold = FT_STEPS.filter((s) => s.phase === 'hold');
    expect(hold.map((s) => s.id)).toEqual(['pnl', 'posLiq', 'wait']);
    for (const s of hold) expect(spotsOf(s, layoutFor(s.id)).lit, s.id).toContainEqual(chart);
  });
  it('주문 전과 결과 뒤에는 차트를 밝히지 않는다', () => {
    for (const s of FT_STEPS.filter((x) => x.phase !== 'hold')) expect(spotsOf(s, layoutFor(s.id)).chart, s.id).toBeNull();
  });
  it('차트는 눌리는 곳이 아니다: 밝혀도 누르면 그 밖이 막힌다', () => {
    for (const s of FT_STEPS.filter((x) => x.phase === 'hold')) expect(spotsOf(s, layoutFor(s.id)).pass, s.id).not.toContainEqual(chart);
  });
  it('기다림 걸음: 차트에 테두리를 두르고, 눌리는 곳은 [정리하기] 하나, 밝힌 곳은 그 둘', () => {
    const sp = spotsOf(stepOf('wait'), layoutFor('wait'));
    expect(sp.watch).toEqual(chart);
    expect(sp.pass).toEqual([close]);
    expect(sp.lit).toEqual([close, chart]);
  });
  it('차트 테두리는 기다림 걸음에만 둔다(손익과 청산 자리 걸음은 목표 자리만 가리킨다)', () => {
    for (const s of FT_STEPS.filter((x) => x.kind !== 'wait')) expect(spotsOf(s, layoutFor(s.id)).watch, s.id).toBeNull();
    const pnl = spotsOf(stepOf('pnl'), layoutFor('pnl'));
    expect(pnl.lit).toContainEqual(chart);
    expect(pnl.pass).toEqual([close]);
  });
  it('행동 걸음은 비춘 단추만 누르게 한다(차트를 밝히는 일은 없다)', () => {
    const order = spotsOf(stepOf('order'), { target: box(0, 600, 390, 80), close, chart: null });
    expect(order.pass).toEqual([box(0, 600, 390, 80)]);
    expect(order.lit).toEqual([box(0, 600, 390, 80)]);
  });
  it('말풍선은 밝힌 차트 위에 얹히지 않는다', () => {
    const top = placeBubble({ W: 390, H: 844, target: null, coins: null, close: null, chart }, 118).top;
    const overlaps = top < chart.y + chart.h + 10 && top + 118 > chart.y - 10;
    expect(overlaps).toBe(false);
  });
});
