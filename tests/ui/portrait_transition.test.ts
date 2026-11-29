import { expect, it } from 'vitest';
import { scoredPortraitFor } from '../../src/tradePortrait';
import { fadeCurve, transitionFor } from '../../src/ui/proto/lite/portraitTransition';

it.each([
  ['loss_curl_cry', 'loss_stagger', -75, -74, 500],
  ['loss_stagger', 'loss_gasp', -50, -49, 450],
  ['loss_gasp', 'loss_tail_sweat', -25, -24, 450],
  ['loss_tail_sweat', 'loss_nod', -5, -4, 500],
  ['loss_nod', 'gain_tail', -0.5, 0.5, 300],
  ['gain_tail', 'gain_bounce', 49, 50, 300],
  ['gain_bounce', 'elation', 99, 100, 350],
  ['elation', 'gain_kick', 199, 200, 400],
  ['gain_kick', 'gain_spin_solo', 299, 300, 450],
  ['gain_spin_solo', 'gain_flip_encore', 499, 500, 500],
] as const)('%s ↔ %s의 반올림 전 문턱과 겹침', (low, high, down, up, ms) => {
  expect(scoredPortraitFor(up - 0.001, low)).toBe(low);
  expect(scoredPortraitFor(up, low)).toBe(high);
  expect(scoredPortraitFor(down + 0.001, high)).toBe(high);
  expect(scoredPortraitFor(down, high)).toBe(low);
  expect(transitionFor(low, high)).toEqual({ ms, phone: down === -5 ? 'lift' : undefined });
  expect(transitionFor(high, low)).toEqual({ ms, phone: down === -5 ? 'lower' : undefined });
});

it('여러 경계를 건너도 한 번만 겹치고 폰이 손과 바닥 사이를 오갈 때만 중간 자세를 쓴다', () => {
  expect(scoredPortraitFor(600, 'loss_curl_cry')).toBe('gain_flip_encore');
  expect(scoredPortraitFor(-85, 'gain_flip_encore')).toBe('loss_curl_cry');
  expect(transitionFor('loss_gasp', 'gain_spin_solo')).toEqual({ ms: 500, phone: 'lift' });
  expect(transitionFor('gain_kick', 'loss_gasp')).toEqual({ ms: 500, phone: 'lower' });
  expect(transitionFor('loss_curl_cry', 'loss_tail_sweat').phone).toBeUndefined();
  expect(transitionFor('gain_flip_encore', 'loss_nod').phone).toBeUndefined();
});

it('겹침 양 끝을 부드럽게 잇고 중간에 두 자세가 같은 비율이다', () => {
  expect([0, 0.25, 0.5, 0.75, 1].map(fadeCurve)).toEqual([0, 0.15625, 0.5, 0.84375, 1]);
});
