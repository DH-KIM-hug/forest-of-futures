import { readFileSync } from 'node:fs';
import { GifCodec } from 'gifwrap';
import { expect, it } from 'vitest';
import { elationTiers, lossTiers, scoredPortraitFor } from '../../src/tradePortrait';

const codec = new GifCodec();
async function readPose(name: string) {
  const path = new URL(`../../src/ui/proto/img/v6/hero/gif/${name}.gif`, import.meta.url);
  return codec.decodeGif(readFileSync(path));
}

// Representative ROE, required cycle in milliseconds, and saved-record variants.
it.each([
  [-2, 2300, []],
  [-5, 900, ['loss_dazed', 'loss_dazed_watch']],
  [-25, 1600, ['tail_grip']],
  [-50, 1200, ['deep_loss']],
  [-75, 800, ['crash']],
  [0, 2000, []],
  [25, 1400, []],
  [50, 1000, ['gain_bounce']],
  [100, 800, ['elation']],
  [200, 700, ['gain_kick', 'elation_200']],
  [300, 600, ['gain_spin_solo', 'elation_300']],
  [500, 900, ['elation_500']],
] as const)('ROE %i%% plays a %i ms portrait cycle', async (roe, ms, saved) => {
  const name = scoredPortraitFor(roe);
  const tier = [...lossTiers, ...elationTiers].find(t => t.portrait === name);
  expect(tier?.loopMs).toBe(ms);
  for (const pose of [name, ...saved]) {
    const gif = await readPose(pose);
    expect(gif.loops, pose).toBe(0);
    const totalMs = gif.frames.reduce((sum, f) => sum + f.delayCentisecs * 10, 0);
    expect(totalMs, pose).toBe(ms);
  }
});

it.each(elationTiers.filter(t => t.prep))('$prep plays once within its lead-in', async tier => {
  const gif = await readPose(tier.prep!);
  expect(gif.loops).toBeNull();
  expect(gif.frames.reduce((sum, f) => sum + f.delayCentisecs * 10, 0)).toBe(tier.leadMs);
});
