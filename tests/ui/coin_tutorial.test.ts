// 코인 셋 길잡이(라이트): 걸음표 모양, 시작 조건, 선택자.
import { describe, expect, it } from 'vitest';
import { COIN_ACT_MARKET, COIN_SEL, COIN_STEPS, coinTutStarts } from '../../src/ui/proto/lite/coinTutSteps';

describe('코인 셋 길잡이', () => {
  it('걸음은 짧은 한 줄씩, 가운데점 없이', () => {
    for (const s of COIN_STEPS) {
      expect(s.line).not.toContain('·');
      expect(s.line.length).toBeLessThanOrEqual(50);
    }
  });
  it('걸음 번호는 겹치지 않는다', () => {
    const ids = COIN_STEPS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it('행동 걸음은 하나, 도토코인 칩을 누르는 것이고 그 칩을 가리킨다', () => {
    const acts = COIN_STEPS.filter((s) => s.kind === 'act');
    expect(acts.map((s) => s.target)).toEqual(['coinDtc']);
    expect(COIN_SEL.coinDtc).toContain('data-mkt="DTC"');
    expect(COIN_ACT_MARKET).toBe('DTC');
  });
  it('대부와 다로미가 번갈아 말하고, 시작은 대부다', () => {
    expect(COIN_STEPS[0].who).toBe('boss');
    expect(COIN_STEPS.some((s) => s.who === 'hero')).toBe(true);
  });
  it('처음 열린 코인 셋이 든 닫힘에서만 시작한다(날다람쥐 길잡이가 돌고 있지 않을 때)', () => {
    expect(coinTutStarts([{ id: 'coins1' }], 'done')).toBe(true);
    expect(coinTutStarts([{ id: 'coins1' }], 'skip')).toBe(true);
    expect(coinTutStarts([{ id: 'coins1' }], 'run')).toBe(false);
    expect(coinTutStarts([{ id: 'news' }], 'done')).toBe(false);
    expect(coinTutStarts([], 'done')).toBe(false);
  });
});
