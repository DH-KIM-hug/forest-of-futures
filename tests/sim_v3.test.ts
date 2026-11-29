import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Recording } from '../src/engine/feed/replayFeed';
import { ARCHETYPES, buildCache, simulate } from '../scripts/sim/sim_v3_lib';

const rec: Recording = JSON.parse(readFileSync(join(__dirname, '../docs/gdd/v2/sim/data/hl_3m.json'), 'utf8'));

describe('sim_v3 (엔진 직접 호출)', () => {
  it('U-29 옛 노동 전략은 수입과 대출이 없어 첫 세대에 엄마 빚의 연체로 파산한다(원인 LEGACY)', async () => {
    const cache = buildCache(rec);
    const a = ARCHETYPES.find((x) => x.id === 'labor')!;
    for (let r = 0; r < 2; r++) {
      const out = await simulate(cache, { archetype: a, seed: r + 1, offsetSec: 1 + r * 9000, branch: 'renounce', holdHours: 6, genHours: 72, maxHours: 336 });
      expect(out[0]).toMatchObject({ endedBy: 'bankrupt', cause: 'LEGACY', debtFreeH: null, equipEnd: 0 });
    }
  }, 60000);

  it('같은 시드·같은 입력이면 같은 결과', async () => {
    const cache = buildCache(rec);
    const a = ARCHETYPES.find((x) => x.id === 'engine_normal')!;
    const o = { archetype: { ...a, maxGens: 2 }, seed: 3, offsetSec: 5000, branch: 'limited' as const, holdHours: 6, genHours: 72, maxHours: 200 };
    expect(JSON.stringify(await simulate(cache, o))).toBe(JSON.stringify(await simulate(cache, o)));
  }, 60000);
});
