import { describe, expect, it } from 'vitest';
import { elationTierFor } from '../../src/ui/proto/lite/elationTiers';
import { expressionFor, stageFor } from '../../src/ui/proto/lite/positionPortrait';
import { forecast, settlementShort } from '../../src/engine/settlement';
import { bare } from '../engine/helpers';

it('보유 중 임박을 먼저 보고 순 ROE와 접힌 귀로 자세를 고른다', () => {
  expect(expressionFor('near', 200, undefined, 500, true).portrait).toBe('cold_sweat');
  expect(expressionFor('watch', 200, undefined, 300, true).portrait).toBe('elation_300');
  expect(expressionFor('watch', 200, undefined, 99, true).portrait).toBe('gain_tail');
  expect(expressionFor('watch', 200, undefined, 0, false).portrait).toBe('calm_watch');
  expect(expressionFor('watch', 5, undefined, 0, false).portrait).toBe('calm_watch');
  expect(expressionFor('safe', null, 'tp', 100, false).portrait).toBe('elation');
  expect(expressionFor('safe', null, 'sl', 100, false).portrait).toBe('calm');
});

describe('반올림 전 순 ROE의 환희 단계', () => {
  it.each([
    [50, undefined, 'gain_tail'],
    [100, 'gain_tail', 'elation'],
    [200, 'elation', 'elation_200'],
    [300, 'elation_200', 'elation_300'],
    [500, 'elation_300', 'elation_500'],
  ] as const)('%i%%의 직전, 경계, 직후에서 자세를 고른다', (minimum, below, at) => {
    expect(elationTierFor(minimum - 0.001)?.portrait).toBe(below);
    expect(elationTierFor(minimum)?.portrait).toBe(at);
    expect(elationTierFor(minimum + 0.001)?.portrait).toBe(at);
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

it.each([
  [0.29999, 'calm'], [0.30, 'calm_watch'], [0.30001, 'calm_watch'],
  [0.69999, 'calm_watch'], [0.70, 'cold_sweat'], [0.70001, 'cold_sweat'],
] as const)('위험도 %f에서 %s 자세를 보인다', (danger, portrait) => {
  expect(expressionFor(stageFor(danger), 10, undefined, 0, false).portrait).toBe(portrait);
});

it.each([[99, 'calm'], [100, 'calm'], [101, 'calm']] as const)('보유 배율 %i의 표정', (lev, portrait) => {
  expect(expressionFor('safe', lev, undefined, 0, false).portrait).toBe(portrait);
});

it.each([[-1, 'wailing'], [0, 'calm'], [1, 'calm']] as const)('정산 예상액보다 현금이 %+i일 때의 표정', (delta, portrait) => {
  const g = bare();
  const { interest, living } = forecast(g);
  g.run.cash = Math.round(interest + living) + delta;
  expect(expressionFor('safe', null, undefined, null, settlementShort(g)).portrait).toBe(portrait);
});

it.each([
  ['tp', 'elation'], ['close', 'elation'], ['sl', 'calm'], ['liq', 'calm'], [undefined, 'calm'],
] as const)('포지션이 없고 결과가 %s이면 결과 종류로 환희를 제한한다', (result, portrait) => {
  expect(expressionFor('safe', null, result, 100, false).portrait).toBe(portrait);
});
