// 엔딩 도감(engine/liteFruit.ts): 도감 보상 5 / 10 / 20 / 30 / 40, 완납 = 특별한 결말, 라이트 화면에 황금이라는 말이 없다.
// 열매와 공짜 가지는 환생 나무와 함께 걷어냈다(U-90): 옛 저장의 받은 열매는 점집 공짜 뽑기가 된다(legacyFruitEarned).
import { afterEach, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { settleOnce } from './helpers';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { createGame } from '../../src/engine/game';
import { migrate } from '../../src/engine/save';
import { liteDevPick, liteEndings, LITE_ENDING_TOTAL } from '../../src/engine/liteEndings';
import { COMPLETE_ID, MILESTONES, legacyFruitEarned, liteSeenCount, litePerks, nextMilestone, recordLiteReward } from '../../src/engine/liteFruit';
import { totalDebt, interestDue } from '../../src/engine/selectors';
import { nextText } from '../../src/ui/proto/lite/bookText';
import { repayBuys } from '../../src/ui/proto/ledger';
import type { GameState } from '../../src/engine/types';

afterEach(() => { liteDevPick.id = null; });

/** 연체 파산 한 번(엔딩을 고를 수 있다) */
function dieLite(g: GameState, pick?: string): void {
  if (pick) liteDevPick.id = pick;
  for (let i = 0; i < 6 && !g.run.over; i++) settleOnce(g); // 소개의 사다리(U-65): 캐피탈, 까마귀, 파산
  expect(g.run.over).toBe(true);
}
/** 도감에 미리 n개(LE40 부터 거꾸로, except 는 뺀다) */
function preseed(g: GameState, n: number, except: string[] = []): void {
  g.family.liteBook ??= {};
  for (const e of [...liteEndings].reverse().filter((x) => !except.includes(x.id)).slice(0, n)) g.family.liteBook[e.id] = { count: 1, firstAt: 1 };
}

describe('도감 보상', () => {
  it('5 / 10 / 20 / 30 / 40', () => {
    expect(MILESTONES.map((m) => m.at)).toEqual([5, 10, 20, 30, 40]);
    // 재미 확장 1번: 리딩방 엔딩 넷이 늘어 44개가 됐지만 도감 완성은 그대로 마흔 개째다
    expect(MILESTONES.at(-1)!.at).toBe(40);
    expect(LITE_ENDING_TOTAL).toBe(44);
    expect(nextMilestone(3)!.left).toBe(2);
    expect(nextText(8)).toBe('2개 더 보면 이자 할인');
    expect(nextMilestone(40)).toBeNull();
  });
  it('다섯 번째 새 엔딩: 보상, 다음 생 손에 +1만', () => {
    const g = createLiteGame({ seed: 5 });
    preseed(g, 4, ['LE40']);
    dieLite(g, 'LE40');
    const r = g.pendingEnding!.lite!.reward!;
    expect(r.seen).toBe(5);
    expect(r.milestone).toMatchObject({ at: 5, name: '단골 용돈' });
    expect(r.newCount).toBe(1);
    expect(r.next).toMatchObject({ at: 10, left: 5 });
    expect(litePerks(g.family.liteBook).cash).toBe(10_000);
    const n = createLiteGame();
    n.family = g.family;
    liteAfterLoan(n);
    expect(n.run.cash).toBe(110_000);
  });
  it('열 개: 코인 빚 30만의 이자 −10%', () => {
    const g = createLiteGame();
    const base = createLiteGame();
    liteAfterLoan(base);
    preseed(g, 10);
    liteAfterLoan(g);
    expect(totalDebt(g.run)).toBe(400_000);
    expect(g.run.debts.shark1.rateCap).toBeCloseTo(0.0072, 9);
    expect(interestDue(g, 'shark1')).toBeLessThan(interestDue(base, 'shark1'));
  });
  it('스무 개 케이스, 서른 개 칭호, 마흔 개 = 도감 완성(특별한 결말이 같이 적힌다)', () => {
    const g = createLiteGame();
    preseed(g, 39, ['LE01']);
    expect(litePerks(g.family.liteBook)).toMatchObject({ inkCase: true, title: '드럼통 감별사', complete: false });
    const { reward } = recordLiteReward(g, 'LE01');
    expect(reward.milestone?.at).toBe(40);
    expect(g.family.liteBook![COMPLETE_ID]).toBeTruthy();
    expect(reward.newCount).toBe(2);
    expect(liteSeenCount(g.family.liteBook)).toBe(40); // 특별한 결말은 40 에 세지 않는다
    expect(reward.next).toBeNull();
  });
  it('덤은 시작 순자산을 최대 1만 올린다(전광판 검사 lite 시작 −29만과 맞는다)', () => {
    const g = createLiteGame();
    preseed(g, 40);
    liteAfterLoan(g);
    expect(g.run.cash - totalDebt(g.run)).toBe(-290_000);
  });
});

describe('옛 라이트 저장 옮기기', () => {
  it('받은 열매가 적힌 저장은 그 수를, 없는 더 옛 저장은 황금과 본 엔딩과 도감 보상을 센다(공짜 가지는 세지 않는다)', () => {
    const g = createLiteGame();
    preseed(g, 5, []); // LE36~LE40
    g.family.liteBook!.LE02 = { count: 2, firstAt: 1 }; // 옛날의 드럼통 가지
    const raw = JSON.parse(JSON.stringify(g));
    delete raw.family.talisman;
    raw.family.gold = 3;
    raw.family.skill = { R: 1 };
    // 황금 3 + 본 엔딩 6 + 5개 보상 1
    expect(legacyFruitEarned(raw, g)).toBe(3 + 6 + 1);
    const back = migrate(raw)!;
    expect(back.family.talisman.free).toBe(10);
    expect(back.family).not.toHaveProperty('gold');
    expect(back.family).not.toHaveProperty('skill');
    const again = migrate(JSON.parse(JSON.stringify(back)))!;
    expect(again.family.talisman.free).toBe(10);
    // 다 본 가문: 도감 보상 1 + 2 + 3 + 4 + 5, 도감 완성 1, 완납 영수증 1
    const all = createLiteGame();
    preseed(all, 40);
    all.family.liteBook!.LX01 = { count: 1, firstAt: 1 };
    expect(legacyFruitEarned({ family: {} }, all)).toBe(40 + 15 + 1 + 1);
  });
  it('라이트가 아닌 판의 저장은 공짜 뽑기를 받지 않는다', () => {
    const g = createGame();
    const raw = JSON.parse(JSON.stringify(g));
    delete raw.family.talisman;
    raw.family.gold = 7;
    const back = migrate(raw)!;
    expect(back.family.talisman.free).toBe(0);
    expect(back.family).not.toHaveProperty('gold');
  });
});

describe('라이트 화면에 황금 도토코인이 없다', () => {
  it('라이트 폴더의 화면 파일에 「황금」이 없다', () => {
    const dir = join(__dirname, '../../src/ui/proto/lite');
    for (const f of readdirSync(dir).filter((x) => /\.(tsx?|css)$/.test(x))) {
      const src = readFileSync(join(dir, f), 'utf8').split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l)).join('\n');
      expect(src, f).not.toMatch(/황금/);
    }
  });
  it('갚으러 가는 단추 글, 은퇴 글, 엔딩 데이터 글에 황금과 가운데점이 없다', () => {
    const g = createLiteGame();
    liteAfterLoan(g);
    g.run.cash = 300_000;
    const t = repayBuys(g, 0)!.text;
    expect(t).not.toMatch(/황금/);
    const texts = [t, ...MILESTONES.flatMap((m) => [m.name, m.text])];
    for (const x of texts) { expect(x).not.toMatch(/황금|·/); }
  });
});
