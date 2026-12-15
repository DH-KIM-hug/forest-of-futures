// 엔딩 도감이 곧 성장이다(U-62): 처음 보는 엔딩이 도감에 적히고, 도감 5 / 10 / 20 / 30 / 40 개에 닿으면 작은 덤이 켜진다.
// 완납은 특별한 결말 「완납 영수증」(LX01), 40개를 다 보면 「도감 완성」(LX02). 빚 없는 현금은 저축 도장을 찍는다.
// 열매와 공짜 가지는 환생 나무와 함께 걷어냈다(U-90). 옛 저장의 받은 열매는 두꺼비 점집 공짜 뽑기가 된다(legacyFruitEarned, save.ts).
// 숫자와 글은 data/endings_lite.json(fruit 칸: 이름은 옛것 그대로). 라이트가 아닌 생은 이 파일을 지나지 않는다.
import liteEndingsJson from '../../data/endings_lite.json';
import liteJson from '../../data/lite.json';
import { CLEAR_ID, inAct2 } from './act2';
import { DEBT_IDS } from './data';
import { lenderDebtTotal, totalDebt } from './selectors';
import { liteEndings, recordLite, type LiteBookEntry } from './liteEndings';
import type { GameState, LiteReward } from './types';

export type PerkKind = 'cash' | 'rate' | 'case' | 'title' | 'complete';
export interface Milestone { at: number; perk: PerkKind; value: number; name: string; text: string }
export interface LiteSpecial { id: string; title: string; lines: string[]; stamp: string }
interface BookData { milestones: Milestone[]; specials: LiteSpecial[]; savings: { at: number; name: string; stamp: string }[] }
const BOOK = (liteEndingsJson as unknown as { fruit: BookData }).fruit;
export const MILESTONES: Milestone[] = BOOK.milestones;
export const LITE_SPECIALS: LiteSpecial[] = BOOK.specials;
export const SAVINGS = BOOK.savings;
export const liteSpecialById: Record<string, LiteSpecial> = Object.fromEntries(LITE_SPECIALS.map((s) => [s.id, s]));
/** 완납 영수증(act2.ts 에 있다), 도감 완성 */
export { CLEAR_ID };
export const COMPLETE_ID = 'LX02';

/** 도감에서 본 배드 엔딩 수(특별한 결말은 세지 않는다) */
export const liteSeenCount = (book: Record<string, unknown> | undefined): number => liteEndings.filter((e) => !!book?.[e.id]).length;
/** 다음 도감 보상: 몇 개째에, 몇 개 남았나. 다 받았으면 null */
export function nextMilestone(seen: number): { at: number; left: number; text: string; m: Milestone } | null {
  const m = MILESTONES.find((x) => x.at > seen);
  return m ? { at: m.at, left: m.at - seen, text: m.text, m } : null;
}
/** 도감 수에 따라 켜지는 덤 */
export interface LitePerks { cash: number; rateMul: number; inkCase: boolean; title: string | null; complete: boolean }
export function litePerks(book: Record<string, unknown> | undefined): LitePerks {
  const n = liteSeenCount(book);
  const on = (k: PerkKind) => MILESTONES.find((m) => m.perk === k && n >= m.at);
  return {
    cash: on('cash')?.value ?? 0,
    rateMul: on('rate')?.value ?? 1,
    inkCase: !!on('case'),
    title: on('title')?.name ?? null,
    complete: !!on('complete'),
  };
}

/** 엔딩 하나를 도감에 적고 상을 준다. 처음이면 도감 보상(닿았을 때) */
export function recordLiteReward(g: GameState, id: string): { isNew: boolean; reward: LiteReward } {
  const f = g.family;
  f.liteBook ??= {};
  const before = liteSeenCount(f.liteBook);
  const isNew = recordLite(f.liteBook as Record<string, LiteBookEntry>, id, f.generation);
  const reward: LiteReward = { newCount: 0, milestone: null, seen: before, next: null };
  if (isNew) {
    reward.newCount = 1;
    const after = liteSeenCount(f.liteBook);
    const m = MILESTONES.find((x) => before < x.at && x.at <= after);
    if (m) {
      reward.milestone = { at: m.at, name: m.name, text: m.text };
      // 40 개: 특별한 결말 「도감 완성」이 도감에 같이 적힌다
      if (m.perk === 'complete' && recordLite(f.liteBook as Record<string, LiteBookEntry>, COMPLETE_ID, f.generation)) reward.newCount += 1;
    }
  }
  reward.seen = liteSeenCount(f.liteBook);
  const nx = nextMilestone(reward.seen);
  reward.next = nx ? { at: nx.at, left: nx.left, text: nx.text } : null;
  return { isNew, reward };
}

/** 새 생의 덤(도감 5개 = 손에 +1만, 10개 = 코인 빚 30만의 이자 −10%). liteAfterLoan 의 끝에서 */
export function applyLitePerks(g: GameState): void {
  const p = litePerks(g.family.liteBook);
  if (p.cash > 0) g.run.cash += p.cash;
  const d = g.run.debts.shark1;
  if (p.rateMul < 1 && d.rateCap != null) d.rateCap = d.rateCap * p.rateMul;
}

export function litePaidOff({ run }: GameState): boolean {
  return !run.over && lenderDebtTotal(run) === 0
    && DEBT_IDS.some(id => (run.stats['repaidGross.' + id] ?? 0) > 0);
}

export function grantClearReceipt(g: GameState): LiteReward | null {
  if (g.family.liteBook?.[CLEAR_ID] || !litePaidOff(g)) return null;
  const { reward } = recordLiteReward(g, CLEAR_ID);
  g.family.liteClearGen = g.family.generation;
  return reward;
}

export function stampSavings(g: GameState): number[] {
  if (!g.family.liteBook?.[CLEAR_ID] || totalDebt(g.run) !== 0) return [];
  // 2막에서 시작한 생은 손에 쥐고 시작한 돈(act2Cash)을 모은 돈으로 치지 않는다: 첫 1초에 첫 도장이 찍히지 않게. lite.ts 는 이 파일을 불러 숫자 파일을 바로 읽는다
  const hand = g.run.act2 ? (liteJson as { act2Cash: number }).act2Cash : 0;
  const steps: number[] = [];
  for (let i = g.family.liteSavings ?? 0; i < SAVINGS.length && g.run.cash - hand >= SAVINGS[i].at; i++) {
    steps.push(i + 1);
  }
  if (steps.length) g.family.liteSavings = steps[steps.length - 1];
  return steps;
}

export function checkLitePayoff(g: GameState): void {
  if (g.run.over) return;
  const receipt = grantClearReceipt(g);
  // 갚는 그 행동에서 2막이 된다: 까마귀가 조건 없이 열린다(stepMut 은 refreshShark2Open 을 이보다 먼저 부른다)
  if (inAct2(g)) g.run.shark2Open = true;
  const savings = stampSavings(g);
  if (receipt || savings.length) {
    g.run.lastLiteGift = { k: (g.run.lastLiteGift?.k ?? 0) + 1, receipt, savings };
  }
}

export function restoreSavingsSeen(g: GameState, step: number): boolean {
  if (!g.family.liteBook?.[CLEAR_ID] || !Number.isInteger(step)
    || step < 1 || step > SAVINGS.length || step <= (g.family.liteSavings ?? 0)) return false;
  g.family.liteSavings = step;
  return true;
}

export function migrateLitePayoff(g: GameState, seenSavings = 0): boolean {
  if (!g.run.lite) return false; // 저장 읽기: 옛 클리커 판의 저장(run.lite 없음)은 옮기지 않는다(새 생으로 시작한다, protoPersist.ts)
  const f = g.family;
  let changed = false;
  if (!f.liteBook?.[CLEAR_ID] && ((f.stats?.retires ?? 0) > 0
    || (lenderDebtTotal(g.run) === 0 && (g.run.stats['repaid.shark1'] ?? 0) > 0))) {
    recordLiteReward(g, CLEAR_ID);
    changed = true;
  }
  const entry = f.liteBook?.[CLEAR_ID];
  if (entry && f.liteClearGen == null) {
    const retirement = f.lineage?.find(life => life.endedBy === 'retire');
    f.liteClearGen = Math.min(entry.firstAt, retirement?.gen ?? entry.firstAt);
    changed = true;
  }
  const stamped = stampSavings(g);
  return restoreSavingsSeen(g, seenSavings) || stamped.length > 0 || changed;
}

/** 옛 저장에서 가문이 받은 열매의 합(U-90: 두꺼비 점집 공짜 뽑기 한 번 = 열매 한 알). 나무에 쓴 열매도 들어 있다.
 *  raw = 읽은 그대로의 저장. 받은 합(fruitEarned)이 적혀 있으면 그 값, 남은 열매만 적혀 있으면 그 값.
 *  적힌 수를 쓸 때, 옮기면서 되찾은 완납 영수증(migrateLitePayoff)은 한 알을 더한다(옛 셈은 그때 열매를 줬다).
 *  둘 다 없는 더 옛 라이트 저장은 그때의 열매 셈을 다시 한다: 남은 황금 도토코인(올림) + 본 엔딩마다 1 + 닿은 도감 보상(5개 1, 10개 2, 20개 3, 30개 4, 40개 5와 도감 완성 1) + 완납 영수증 1. 공짜 가지는 세지 않는다.
 *  라이트가 아닌 판은 0 */
const OLD_MILESTONE_FRUIT: Record<number, number> = { 5: 1, 10: 2, 20: 3, 30: 4, 40: 5 + 1 };
export function legacyFruitEarned(raw: any, g: GameState): number {
  const f = raw?.family ?? {};
  const n = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.floor(x)) : null);
  const earned = n(f.fruitEarned) ?? n(f.fruit);
  if (earned !== null) return earned + (!f.liteBook?.[CLEAR_ID] && g.family.liteBook?.[CLEAR_ID] ? 1 : 0);
  if (!g.run.lite) return 0;
  const seen = liteSeenCount(g.family.liteBook);
  const gold = typeof f.gold === 'number' && Number.isFinite(f.gold) ? Math.ceil(Math.max(0, f.gold)) : 0;
  let sum = gold + seen;
  for (const m of MILESTONES) if (seen >= m.at) sum += OLD_MILESTONE_FRUIT[m.at] ?? 0;
  if (g.family.liteBook?.[CLEAR_ID]) sum += 1;
  return sum;
}

/** 옛 저장 읽기: 도감 보상 40개에 닿았는데 「도감 완성」(LX02)이 없는 라이트 저장에 그것을 적는다(옛 열매 옮기기가 하던 일). 몇 번 불러도 같다 */
export function backfillComplete(g: GameState): void {
  const f = g.family;
  if (!g.run.lite || !f.liteBook || f.liteBook[COMPLETE_ID] || !litePerks(f.liteBook).complete) return;
  recordLite(f.liteBook as Record<string, LiteBookEntry>, COMPLETE_ID, f.generation);
}
