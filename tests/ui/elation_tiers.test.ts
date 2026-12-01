import { describe, expect, it } from 'vitest';
import { elationTierFor } from '../../src/ui/proto/lite/elationTiers';
import { expressionFor, stageFor } from '../../src/ui/proto/lite/positionPortrait';
import { forecast, settlementShort } from '../../src/engine/settlement';
import { bare } from '../engine/helpers';

it('보유 중 위험도와 배율이 달라도 순 ROE로 자세를 고른다', () => {
  expect(expressionFor('near', 200, undefined, 500, true).portrait).toBe('gain_flip_encore');
  expect(expressionFor('watch', 200, undefined, 300, true).portrait).toBe('gain_turn');
  expect(expressionFor('watch', 200, undefined, 99, true).portrait).toBe('gain_overhead');
  expect(expressionFor('watch', 200, undefined, 0, false).portrait).toBe('gain_smile');
  expect(expressionFor('watch', 5, undefined, 0, false).portrait).toBe('gain_smile');
  expect(expressionFor('safe', null, 'tp', 100, false).portrait).toBe('gain_star_jump');
  expect(expressionFor('safe', null, 'sl', 100, false).portrait).toBe('calm');
});

describe('반올림 전 순 ROE의 환희 단계', () => {
  it.each([
    [0, undefined, 'gain_smile'],
    [5, 'gain_smile', 'gain_tail'],
    [10, 'gain_tail', 'gain_hug'],
    [20, 'gain_hug', 'gain_heel'],
    [30, 'gain_heel', 'gain_hum'],
    [50, 'gain_hum', 'gain_overhead'],
    [100, 'gain_overhead', 'gain_star_jump'],
    [200, 'gain_star_jump', 'gain_karaoke'],
    [300, 'gain_karaoke', 'gain_turn'],
    [500, 'gain_turn', 'gain_flip_encore'],
  ] as const)('%i%%의 직전, 경계, 직후에서 자세를 고른다', (minimum, below, at) => {
    expect(elationTierFor(minimum - 0.1)?.portrait).toBe(below);
    expect(elationTierFor(minimum - 0.001)?.portrait).toBe(below);
    expect(elationTierFor(minimum)?.portrait).toBe(at);
    expect(elationTierFor(minimum + 0.001)?.portrait).toBe(at);
  });

  it('수익률이 없거나 손실이면 환희가 없고 500%가 마지막이다', () => {
    expect(elationTierFor(null)).toBeUndefined();
    expect(elationTierFor(-35)).toBeUndefined();
    expect(elationTierFor(2400)).toBe(elationTierFor(500));
  });

  it('320% 보유 뒤 298%에 체결하면 노래방 춤과 그 대사를 고른다', () => {
    expect(elationTierFor(320)?.effect).toBe('karaoke');
    expect(elationTierFor(298)).toMatchObject({ effect: 'apricot', line: '다 같이! 도! 토! 리!' });
  });
});

it.each([
  [0.29999, 'safe'], [0.30, 'watch'], [0.30001, 'watch'],
  [0.69999, 'watch'], [0.70, 'near'], [0.70001, 'near'],
] as const)('위험도 %f에서 %s 경고와 손익 자세를 독립적으로 고른다', (danger, stage) => {
  expect(stageFor(danger)).toBe(stage);
  expect(expressionFor(stageFor(danger), 10, undefined, -30, false).portrait).toBe('loss_gasp');
});

it.each([[99, 'gain_smile'], [100, 'gain_smile'], [101, 'gain_smile']] as const)('보유 배율 %i의 표정', (lev, portrait) => {
  expect(expressionFor('safe', lev, undefined, 0, false).portrait).toBe(portrait);
});

it.each([[-1, 'wailing'], [0, 'calm'], [1, 'calm']] as const)('정산 예상액보다 현금이 %+i일 때의 표정', (delta, portrait) => {
  const g = bare();
  const { interest, living } = forecast(g);
  g.run.cash = Math.round(interest + living) + delta;
  expect(expressionFor('safe', null, undefined, null, settlementShort(g)).portrait).toBe(portrait);
});

it.each([
  ['tp', 'gain_star_jump'], ['close', 'gain_star_jump'], ['sl', 'calm'], ['liq', 'calm'], [undefined, 'calm'],
] as const)('포지션이 없고 결과가 %s이면 결과 종류로 환희를 제한한다', (result, portrait) => {
  expect(expressionFor('safe', null, result, 100, false).portrait).toBe(portrait);
});
