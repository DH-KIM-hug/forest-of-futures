// U-57(회차 16): 날다람쥐 교과서 모양의 화면 쪽(끝난 뒤에만 이름), 숲 소문 걷기, 장면 순서, 튜토리얼 계단, 나무 화폐 이름
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { donePatterns, FLY_1M_PCT } from '../../src/ui/proto/flyWind';
import { flyEpisodesBetween, flyCandles } from '../../src/engine/feed/fly';
import { collapseHeld, LIQ_QUIET_MS } from '../../src/ui/proto/watch';
import type { Scene } from '../../src/ui/proto/protoStore';

const T0 = 1_764_000_000;

describe('끝난 차트 모양(앞일은 말하지 않는다)', () => {
  it('이름은 끝난 모양에만 붙는다: 지금 생기는 중인 모양은 목록에 없다', () => {
    for (let k = 0; k < 200; k++) {
      const now = T0 + k * 997;
      const done = donePatterns(now - 1800, now);
      for (const e of done) expect(e.t1).toBeLessThanOrEqual(now);
      const live = flyEpisodesBetween(now, now).filter((e) => e.t0 <= now && e.t1 > now);
      for (const e of live) expect(done.some((d) => d.t0 === e.t0)).toBe(false);
    }
  });
  it('평소 1분 폭(화면의 말)은 시세 함수의 1분 봉 폭과 맞는다', () => {
    const cs = flyCandles(T0, T0 + 48 * 3600);
    const r = cs.map((c) => (c.h - c.l) / c.l * 100).sort((a, b) => a - b)[cs.length >> 1];
    expect(Math.abs(r - FLY_1M_PCT)).toBeLessThan(0.15);
  });
});

describe('숲 소문은 걷었다(U-57 사용자 결정)', () => {
  it('화면 코드에 소문이 남지 않는다', () => {
    for (const f of ['src/ui/proto/Trade.tsx', 'src/ui/proto/watch.ts', 'src/ui/proto/flyWind.ts', 'src/engine/feed/fly.ts', 'src/ui/proto/trade.css']) {
      const s = readFileSync(f, 'utf8');
      expect(s).not.toMatch(/숲 소문|flyTell|TELL_|data-rumor/);
    }
  });
});

describe('들고 있는 동안 밀린 장면의 순서(회차 15 평가)', () => {
  const sc = (id: string): Scene => ({ id, lines: [] } as unknown as Scene);
  it('연체는 마지막 것 하나만, 사채 문자는 연체가 있으면 빼고, 압류가 먼저', () => {
    const out = collapseHeld([sc('overdue5'), sc('sms'), sc('overdue6'), sc('seize2'), sc('quit')]).map((x) => x.id);
    expect(out).toEqual(['seize2', 'overdue6', 'quit']);
    expect(collapseHeld([sc('sms')]).map((x) => x.id)).toEqual(['sms']);
  });
  it('청산 도장이 떠 있는 동안 승급 카드는 기다린다(시간)', () => {
    expect(LIQ_QUIET_MS).toBeGreaterThanOrEqual(1800);
  });
});

describe('나무 화폐의 이름은 하나(황금 도토코인)', () => {
  it('화면 글에 「금박 도장」, 「금박 +」, 맨 「황금 +」가 없다', () => {
    for (const f of ['src/ui/proto/Tabs.tsx', 'src/ui/proto/watch.ts', 'src/ui/proto/text.ts', 'src/ui/proto/Ending.tsx', 'src/ui/proto/ledger.ts', 'src/ui/proto/ProtoApp.tsx']) {
      const code = readFileSync(f, 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n');
      expect(code).not.toMatch(/['`>]금박 도장|금박 \+|황금 \+|황금 \$\{/);
    }
  });
});
