// 환생 나무와 열매를 걷어냈다(U-90). 옛 저장의 나무 레벨은 숫자를 바꾸지 않고, 받은 열매는 두꺼비 점집 공짜 뽑기가 된다(한 번만).
import { afterEach, describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createLiteGame, liteNewLife, liteStartRun } from '../../src/engine/lite';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { feeRate } from '../../src/engine/fees';
import { migrate } from '../../src/engine/save';
import { totalDebt } from '../../src/engine/selectors';
import { inAct2 } from '../../src/engine/act2';
import { CLEAR_ID, COMPLETE_ID, MILESTONES, liteSeenCount, recordLiteReward } from '../../src/engine/liteFruit';
import { liteDevPick, liteEndings } from '../../src/engine/liteEndings';
import { A, tickN } from './helpers';
import type { GameState } from '../../src/engine/types';

afterEach(() => { liteDevPick.id = null; });

/** 저장했다가 다시 읽는다(옛 칸은 손으로 넣는다) */
const roundTrip = (g: GameState, edit: (raw: any) => void): GameState => {
  const raw = JSON.parse(JSON.stringify(g));
  edit(raw);
  return migrate(raw)!;
};
/** 옛 저장: 부적 칸이 아직 없다 */
const old = (edit: (raw: any) => void) => (raw: any) => { delete raw.family.talisman; edit(raw); };
function payOff(g: GameState) {
  g.run.cash = g.run.debts.shark1.principal;
  expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true);
}

describe('나무가 없다', () => {
  it('나무 데이터와 엔진 파일이 없다', () => {
    expect(existsSync(join(__dirname, '../../data/skilltree.json'))).toBe(false);
    expect(existsSync(join(__dirname, '../../src/engine/skilltree.ts'))).toBe(false);
  });
  it('옛 나무 레벨이 남은 저장을 읽어도 수수료는 기본값', () => {
    const g = createLiteGame();
    g.run.stats.freeTradesUsed = 10;
    const back = roundTrip(g, old((raw) => {
      raw.family.skill = { A1: 5, A4: 3 };
      raw.run.skill = { A1: 5, A4: 3 };
    }));
    expect(feeRate(back, 200)).toBe(0.0001);
  });

  it('엔딩 보상에 열매와 가지가 없다', () => {
    const g = createLiteGame();
    const { reward } = recordLiteReward(g, 'LE02'); // 옛날에는 드럼통 = 한 번 버티기 가지
    expect(reward.newCount).toBe(1);
    expect(reward).not.toHaveProperty('fruit');
    expect(reward).not.toHaveProperty('gift');
    for (let i = 0; i < 3; i++) recordLiteReward(g, liteEndings[10 + i].id);
    const five = recordLiteReward(g, liteEndings[20].id).reward; // 다섯 번째: 도감 보상
    expect(five.milestone).toMatchObject({ at: 5, name: '단골 용돈' });
    expect(five.milestone).not.toHaveProperty('fruit');
    expect(five).not.toHaveProperty('fruit');
  });
  it('이미 본 엔딩을 다시 보면 새것이 아니다', () => {
    const g = createLiteGame();
    expect(recordLiteReward(g, 'LE02').isNew).toBe(true);
    const again = recordLiteReward(g, 'LE02');
    expect(again.isNew).toBe(false);
    expect(again.reward.newCount).toBe(0);
    expect(again.reward.milestone).toBeNull();
  });
});

describe('옛 열매는 공짜 뽑기로', () => {
  it('옛 저장의 받은 열매는 공짜 뽑기로', () => {
    const g = createLiteGame();
    const back = roundTrip(g, old((raw) => {
      raw.family.fruitEarned = 7;
      raw.family.fruit = 2;
      raw.family.skill = { R: 1, A1: 2 };
      raw.family.skillPick = { A: 'A3a' };
      raw.family.gold = 0;
      raw.run.skill = { R: 1 };
    }));
    expect(back.family.talisman.free).toBe(7);
    for (const k of ['skill', 'skillPick', 'fruit', 'fruitEarned', 'gold']) expect(back.family, k).not.toHaveProperty(k);
    expect(back.run).not.toHaveProperty('skill');
  });

  it('열매 수가 없던 옛 저장은 지금의 열매 셈을 거친 값', () => {
    // 황금 3 + 본 엔딩 6 + 5개 보상 1 (드럼통의 가지는 세지 않는다)
    const g = createLiteGame();
    g.family.liteBook = {};
    for (const e of [...liteEndings].reverse().slice(0, 5)) g.family.liteBook[e.id] = { count: 1, firstAt: 1 };
    g.family.liteBook.LE02 = { count: 2, firstAt: 1 };
    const back = roundTrip(g, old((raw) => {
      raw.family.gold = 3;
      raw.family.skill = { R: 1 };
    }));
    expect(back.family.talisman.free).toBe(3 + 6 + 1);
    expect(back.family).not.toHaveProperty('gold');
    const again = migrate(JSON.parse(JSON.stringify(back)))!;
    expect(again.family.talisman.free).toBe(10);
  });

  it('talisman 이 이미 있는 저장은 다시 옮기지 않는다', () => {
    const g = createLiteGame();
    g.family.talisman.free = 2;
    const back = roundTrip(g, (raw) => { raw.family.fruitEarned = 7; raw.family.fruit = 7; });
    expect(back.family.talisman.free).toBe(2);
    expect(back.family).not.toHaveProperty('fruitEarned');
    expect(migrate(JSON.parse(JSON.stringify(back)))!.family.talisman.free).toBe(2);
  });
});

describe('옛 저장이 이어진다', () => {
  it('도감을 다 채운 옛 저장에는 도감 완성이 적히고, 그 열매는 한 번만 센다', () => {
    const g = createLiteGame();
    g.family.liteBook = {};
    for (const e of liteEndings) g.family.liteBook[e.id] = { count: 1, firstAt: 1 };
    const raw = JSON.parse(JSON.stringify(g));
    delete raw.family.talisman;
    raw.family.gold = 2.5;
    const seen = liteSeenCount(raw.family.liteBook);
    expect(seen).toBeGreaterThanOrEqual(40);
    // 옛 열매 셈: 남은 황금(올림) + 본 엔딩마다 1 + 도감 보상 1, 2, 3, 4, 5 + 도감 완성 1 + 완납 영수증(있으면) 1
    const milestoneFruit = [1, 2, 3, 4, 5].filter((_, i) => seen >= MILESTONES[i].at).reduce((a, b) => a + b, 0);
    const want = Math.ceil(2.5) + seen + milestoneFruit + 1 + (raw.family.liteBook[CLEAR_ID] ? 1 : 0);
    const back = migrate(raw)!;
    expect(back.family.liteBook![COMPLETE_ID]).toEqual({ count: 1, firstAt: g.family.generation });
    expect(back.family.talisman.free).toBe(want);
    const again = migrate(JSON.parse(JSON.stringify(back)))!;
    expect(again.family.liteBook).toEqual(back.family.liteBook);
    expect(again.family.talisman.free).toBe(want);
  });

  it('옮기면서 되찾은 완납 영수증은 공짜 뽑기 한 번을 더한다(이미 있던 영수증은 더하지 않는다)', () => {
    const g = createLiteGame();
    g.family.stats = { retires: 1 }; // 은퇴 이력: migrateLitePayoff 가 영수증을 되찾는다
    const restored = roundTrip(g, old((raw) => { raw.family.fruitEarned = 7; raw.family.fruit = 0; }));
    expect(restored.family.liteBook![CLEAR_ID]).toBeTruthy();
    expect(restored.family.talisman.free).toBe(8);
    const h = createLiteGame();
    h.family.stats = { retires: 1 };
    h.family.liteBook![CLEAR_ID] = { count: 1, firstAt: 1 };
    const kept = roundTrip(h, old((raw) => { raw.family.fruitEarned = 7; raw.family.fruit = 0; }));
    expect(kept.family.talisman.free).toBe(7);
  });

  it('tree 단계에 멈춘 옛 저장도 다음 생으로 간다', () => {
    const g = createLiteGame();
    payOff(g); // 완납 영수증(LX01)
    tickN(g, 1);
    declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
    A(g, { type: 'estateNext' });
    A(g, { type: 'inherit', branch: 'renounce' });
    expect(g.estate).toMatchObject({ step: 'tree', chosen: 'renounce' });
    const back = roundTrip(g, old((raw) => {
      raw.family.fruit = 1; raw.family.fruitEarned = 1;
      raw.family.skill = { R: 1 }; raw.run.skill = { R: 1 };
      const lite = raw.pendingEnding.lite ??= {};
      lite.reward = { ...(lite.reward ?? {}), fruit: 1, gift: { node: 'B1', name: '한 번 버티기', kind: 'open', level: 1, line: '' } };
    }));
    expect(back.estate).toMatchObject({ step: 'tree', chosen: 'renounce' });
    expect(A(back, { type: 'nextGeneration' }).ok).toBe(true);
    liteStartRun(back.run);
    liteNewLife(back);
    expect(inAct2(back)).toBe(true);
    expect(back.family.liteBook![CLEAR_ID]).toBeTruthy();
    expect(totalDebt(back.run)).toBe(0);
    expect(back.run).not.toHaveProperty('skill');
  });

  it('완납 전 가문의 옛 저장에 남은 하루 한도와 전화는 지운다', () => {
    const set = (raw: any) => { raw.run.dayLossLimit = 50_000; raw.run.marginCall = { market: 'FLY', tick: 1 }; };
    const before = roundTrip(createLiteGame(), set);
    expect(before.run.dayLossLimit).toBeNull();
    expect(before.run.marginCall).toBeNull();
    const paid = createLiteGame();
    payOff(paid);
    const after = roundTrip(paid, set);
    expect(after.run.dayLossLimit).toBe(50_000);
    expect(after.run.marginCall).toEqual({ market: 'FLY', tick: 1 });
  });
});
