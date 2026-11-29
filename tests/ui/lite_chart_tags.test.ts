import { describe, expect, it } from 'vitest';
import { placeLiteChartTags } from '../../src/ui/proto/Trade';

const tag = (key: string, price: number, edge?: 'up' | 'down') => ({ key, cls: key, label: key, price, edge });
const project = (price: number) => 100 - price;

describe('라이트 차트 가격 꼬리표', () => {
  it('현재가와 선이 모두 겹쳐도 청산을 첫 열에 두고 다섯 높이를 보존한다', () => {
    const tags = ['now', 'entry', 'sl', 'tp', 'liq'].map((key) => tag(key, 60.25));
    const placed = placeLiteChartTags(tags, project, 100);
    expect(placed.find((t) => t.key === 'liq')?.lane).toBe(0);
    expect(placed.map((t) => t.y)).toEqual(Array(5).fill(39.75));
    expect(new Set(placed.map((t) => t.lane)).size).toBe(5);
  });

  it('22px 간격이면 같은 열을 다시 쓰고 그보다 가까우면 옆 열을 쓴다', () => {
    const placed = placeLiteChartTags([tag('liq', 60), tag('sl', 38.1), tag('entry', 38)], project, 100);
    expect(placed.map((t) => t.lane)).toEqual([0, 1, 0]);
  });

  it('범위 안에서는 가장자리 가까이도 선에 맞추고, 범위 밖에서는 화살표 자리를 확보한다', () => {
    const placed = placeLiteChartTags([
      tag('tp', 121, 'up'), tag('sl', -7, 'down'), tag('liq', 96), tag('now', 3),
    ], project, 100);
    expect(placed).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'tp', edge: 'up', y: 11, lane: 1 }),
      expect.objectContaining({ key: 'sl', edge: 'down', y: 89 }),
      expect.objectContaining({ key: 'liq', y: 4, lane: 0 }),
      expect.objectContaining({ key: 'now', y: 97 }),
    ]));
  });
});
