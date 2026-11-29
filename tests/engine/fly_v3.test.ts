// 날다람쥐코인 3판(사용자 결정 2026-11-29, 속임수 몫 0.3 → 0.5): 마디(4시간) 시작이 FLY_V3_FROM 뒤면 새 몫, 앞이면 옛 몫. 기록은 바뀌지 않는다.
import { describe, expect, it } from 'vitest';
import { FLY_FAKE_RATE, FLY_FAKE_RATE_V3, FLY_V3_FROM, fakeRateAt, flyEpisodesBetween, flyPrice } from '../../src/engine/feed/fly';

describe('3판: 속임수 몫은 마디 단위로 바뀐다', () => {
  it('마디가 3판 시각 앞에서 시작하면 옛 몫, 뒤에서 시작하면 새 몫', () => {
    expect(FLY_V3_FROM % 14_400).toBe(0); // 4시간 마디의 경계에 맞춘다
    expect(fakeRateAt(FLY_V3_FROM - 14_400)).toBe(FLY_FAKE_RATE);
    expect(fakeRateAt(FLY_V3_FROM)).toBe(FLY_FAKE_RATE_V3);
    expect(FLY_FAKE_RATE_V3).toBe(0.5);
  });
  it('3판 뒤 사흘의 모양은 절반쯤 속임수다', () => {
    const eps = flyEpisodesBetween(FLY_V3_FROM, FLY_V3_FROM + 86_400 * 3);
    const fake = eps.filter((e) => !e.ok).length / eps.length;
    expect(eps.length).toBeGreaterThan(200);
    expect(Math.abs(fake - FLY_FAKE_RATE_V3)).toBeLessThan(0.05);
  });
  it('3판 뒤에도 교과서 방향이 조금 낫다(갈림 뒤 값이 교과서 쪽으로 간 몫이 절반을 넘는다)', () => {
    const eps = flyEpisodesBetween(FLY_V3_FROM, FLY_V3_FROM + 86_400 * 3);
    const hit = eps.filter((e) => Math.sign(Math.log(flyPrice(e.t1) / flyPrice(e.brk))) === e.dir).length / eps.length;
    expect(hit).toBeGreaterThan(0.45);
    expect(hit).toBeLessThan(0.65);
  });
});
