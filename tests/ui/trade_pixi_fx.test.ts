import { describe, expect, it } from 'vitest';
import { advanceLayers, budget, burstPlan, daromiTier, FADE_MS, MAX_PARTICLES, portraitPlan, type Layer } from '../../src/ui/proto/fx/plan';

describe('다로미의 순 ROE 효과', () => {
  it.each([
    [5, 'none', 'spark'], [10, 'spark', 'drift'], [20, 'drift', 'notes'], [30, 'notes', 'petals'],
    [50, 'petals', 'stars'], [100, 'stars', 'acorns'], [200, 'acorns', 'rainbow'],
    [300, 'rainbow', 'karaoke'], [500, 'karaoke', 'encore'],
  ] as const)('%i%% 경계에서 구간이 바뀐다', (at, before, after) => {
    expect(daromiTier(at - 0.001).band).toBe(before);
    expect(daromiTier(at)).toEqual({ band: after, strength: 0 });
    expect(daromiTier(at + 0.01).band).toBe(after);
    expect(daromiTier(at + 0.01).strength).toBeGreaterThan(0);
  });
  it.each([[null,'none'], [0,'none'], [-4.99,'none'], [-5,'sweat'], [-25,'sweat'],
    [-25.01,'none'], [-49.99,'none'], [-50,'tears'], [-100,'tears'], [NaN,'none']] as const)(
      '손실과 빈 포지션 %s', (roe, band) => expect(daromiTier(roe).band).toBe(band));
  it('전환 중 새 구간으로 되돌아가도 같은 층을 이어 쓰고 사라진 층을 정리한다', () => {
    const notes = daromiTier(26), petals = daromiTier(35);
    const start = advanceLayers([], notes, FADE_MS, false);
    const both = advanceLayers(start, petals, FADE_MS / 2, false);
    expect(both.map(l => [l.band, l.opacity])).toEqual([['notes', 0.5], ['petals', 0.5]]);
    expect(advanceLayers(both, notes, FADE_MS / 2, false)).toEqual(start);
    expect(advanceLayers(both, petals, FADE_MS, false)).toEqual([{ ...petals, opacity: 1 }]);
    expect(advanceLayers(both, daromiTier(0), FADE_MS, false)).toEqual([]);
    expect(advanceLayers(both, notes, 1, true)).toEqual(start);
  });
});

const crowded: Layer[] = [900, 170, 75, 37].map(roe => ({ ...daromiTier(roe), opacity: 1 }));
it.each([false, true])('전환 중 불꽃까지 합한 상한과 지속 프레임 저하 시 절반 상한 (%s)', slow => {
  const n = portraitPlan(crowded, slow, false).reduce((sum, l) => sum + l.count, 0);
  const fire = burstPlan('profit', 9000, slow, false).count;
  expect(n + fire).toBe(slow ? MAX_PARTICLES / 2 : MAX_PARTICLES);
  expect(burstPlan('liquidation', -100, slow, false).count).toBeLessThanOrEqual(budget('moment', slow, false));
});
it('움직임 줄이기면 모든 구간과 두 체결 효과에서 파티클이 0개다', () => {
  expect(portraitPlan(crowded, false, true).every(l => l.count === 0)).toBe(true);
  for (const kind of ['liquidation', 'profit'] as const) expect(burstPlan(kind, 900, false, true).count).toBe(0);
});
it('100%에서 금빛 팔레트가 넓어지고 파편이 늘어난다', () => {
  const small = burstPlan('profit', 99.999, false, false);
  const big = burstPlan('profit', 100, false, false);
  expect(big.count).toBeGreaterThan(small.count);
  expect(big.palette).not.toEqual(small.palette);
  expect(burstPlan('profit', 400, false, false).count).toBeGreaterThan(big.count);
});
