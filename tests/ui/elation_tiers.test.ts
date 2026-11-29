import { describe, expect, it } from 'vitest';
import { elationTierFor } from '../../src/ui/proto/lite/elationTiers';

describe('반올림 전 순 ROE의 환희 단계', () => {
  it.each([
    [100, undefined, 'elation'],
    [200, 'elation', 'elation_200'],
    [300, 'elation_200', 'elation_300'],
    [500, 'elation_300', 'elation_500'],
  ] as const)('%i%%의 직전과 정확한 경계에서 자세를 고른다', (minimum, below, at) => {
    expect(elationTierFor(minimum - 0.001)?.portrait).toBe(below);
    expect(elationTierFor(minimum)?.portrait).toBe(at);
  });

  it('수익률이 없거나 손실이면 환희가 없고 500%가 마지막이다', () => {
    expect(elationTierFor(null)).toBeUndefined();
    expect(elationTierFor(-35)).toBeUndefined();
    expect(elationTierFor(2400)).toBe(elationTierFor(500));
  });

  it('320% 보유 뒤 298%에 체결하면 발 구르기와 그 대사를 고른다', () => {
    expect(elationTierFor(320)?.effect).toBe('karaoke');
    expect(elationTierFor(298)).toMatchObject({ effect: 'apricot', line: '꼬리가 먼저 들썩여!' });
  });
});
