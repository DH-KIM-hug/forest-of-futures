import { readFileSync, statSync } from 'node:fs';
import { GifCodec } from 'gifwrap';
import { expect, it } from 'vitest';
import { elationTiers, lossTiers } from '../../src/tradePortrait';

import { detailsFor } from '../../src/ui/proto/lite/positionPortrait';

it.each([
  ['loss_dazed', 'loss_tail_sweat'], ['loss_dazed_watch', 'loss_tail_sweat'], ['tail_grip', 'loss_gasp'],
  ['deep_loss', 'loss_stagger'], ['crash', 'loss_curl_cry'], ['gain_bounce', 'gain_overhead'],
  ['elation', 'gain_star_jump'], ['gain_kick', 'gain_karaoke'], ['elation_200', 'gain_karaoke'],
  ['gain_spin_solo', 'gain_turn'], ['elation_300', 'gain_turn'], ['elation_500', 'gain_flip_encore'],
] as const)('이전 거래의 %s도 %s의 루프와 정지 그림을 재생한다', (old, current) => {
  expect(detailsFor(old).loop).toBe(detailsFor(current).loop);
  expect(detailsFor(old).still).toBe(detailsFor(current).still);
});

const codec = new GifCodec();
const asset = (name: string, extension: string) =>
  new URL(`../../src/ui/proto/img/v6/hero/gif/${name}.${extension}`, import.meta.url);

const loops = [
  ...[...elationTiers, ...lossTiers].map(t => t.portrait),
  'liq_down', 'sl_idle_a', 'sl_idle_b', 'calm', 'calm_watch', 'wailing', 'wailing_watch',
  'cold_sweat', 'empty', 'walk_empty', 'walk_front', 'walk_back', 'walk', 'wheel',
];

it.each(loops)('%s 한 바퀴의 재생 시간, 용량과 정지 그림 크기', async name => {
  const path = asset(name, 'gif');
  const gif = await codec.decodeGif(readFileSync(path));
  const ms = gif.frames.reduce((sum, frame) => sum + frame.delayCentisecs * 10, 0);
  const tier = [...lossTiers, ...elationTiers].find(t => t.portrait === name);
  expect(ms).toBeGreaterThanOrEqual(10_000);
  expect(ms).toBeLessThanOrEqual(10_050);
  if (tier) expect(ms).toBe(tier.loopMs);
  expect(gif.loops).toBe(0);
  expect([gif.width, gif.height]).toEqual([192, 232]);
  expect(statSync(path).size).toBeLessThanOrEqual(2_000_000);
  const png = readFileSync(asset(name, 'png'));
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([192, 232]);
});

it.each([
  ...elationTiers.filter(t => t.prep).map(t => [t.prep!, t.leadMs] as const),
  ['phone_to_tail', 500], ['liq_shock', 400], ['liq_shock_floor', 400],
  ['sl_flinch', 240], ['sl_flinch_floor', 240],
] as const)('%s 일회 전환은 %i밀리초 뒤에 끝난다', async (name, ms) => {
  const gif = await codec.decodeGif(readFileSync(asset(name, 'gif')));
  expect(gif.loops).toBeNull();
  expect(gif.frames.reduce((sum, f) => sum + f.delayCentisecs * 10, 0)).toBe(ms);
});
