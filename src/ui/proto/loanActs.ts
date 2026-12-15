// 빌리기와 갚기(지도의 가게 카드와 라이트 거래소의 「대출」이 같이 쓴다, U-61).
// 엔진 행동(borrow, stamp)과 그 둘레의 이야기(까마귀의 선이자 조건, 빚의 유혹 만화, 캐피탈의 조건 설명)는 한 곳에만 있다.
import { useGame } from '../../store/gameStore';
import { floorS } from '../../engine/rng';
import { useProto } from './protoStore';
import { shortAtSettle } from './watch';
import { clone } from '../../engine/game';
import { act as engineAct } from '../../engine/actions';
import { lenderById } from '../../engine/data';
import { interestDue, lenderLimit, lenderRate, upfrontBase } from '../../engine/selectors';
import { clearCost } from '../../engine/loans';
import { inAct2 } from '../../engine/act2';
import type { GameState, LenderId } from '../../engine/types';
import { comma } from '../../engine/util';
import { forecast } from '../../engine/settlement';
import { ratePct } from './model';
import { PLACE, STORY } from './text';
import { temptOnBorrow } from './lite/liteBeats';
import { play } from './audio';

export const LENDER_IDS = ['shark1', 'capital', 'bank', 'shark2'] as const;
export const manTxt = (x: number) => (x >= 10000 && x % 10000 === 0 ? `${x / 10000}만` : comma(x));

/** 아는 돈줄: 오소리 사무소는 늘, 캐피탈은 문자나 소개 뒤, 까마귀(shark2)는 캐피탈의 소개 뒤(U-65). 조합은 없다.
 *  2막(U-89)이면 캐피탈과 까마귀를 처음부터 안다(사용자 「페이즈 2로 넘어가면 불법 사채도 그냥 열리게」) */
export function knownLenders(g: GameState, s: { capitalKnown: boolean; viperKnown: boolean }): LenderId[] {
  if (inAct2(g)) return ['shark1', 'capital', 'shark2'];
  return LENDER_IDS.filter((id) => id !== 'bank' && (id === 'shark1' || (id === 'shark2' ? s.viperKnown && g.run.shark2Open : s.capitalKnown)));
}

/** 선이자 비율: 엔진 borrow 와 같은 값 */
export const upfrontOf = (g: GameState, id: LenderId): number => upfrontBase(g, id);

/** 한 돈줄에서 지금 빌릴 수 있는 한 단위(남은 한도 안), 받는 돈(선이자 뺀 것). 조합은 집 담보로만 빌려주는데 집이 없다(문이 닫혀 있다).
 *  amt 는 늘어나는 빚이고 got 는 손에 들어오는 돈이다(까마귀: 빚 +200,000 → 받는 돈 120,000) */
export function borrowRoom(g: GameState, id: LenderId): { room: number; amt: number; got: number; open: boolean } {
  const l = lenderById[id];
  const room = Math.max(0, lenderLimit(g, id) - g.run.debts[id].principal);
  const amt = Math.min(l.borrowUnit!, room);
  const open = id !== 'bank';
  // 받는 돈은 엔진(borrow)과 같은 반올림(floorS): 0.7 곱이 62999.99… 로 떨어져도 엔진의 63,000 과 맞는다
  return { room, amt: open ? amt : 0, got: open ? floorS(amt * (1 - upfrontOf(g, id))) : 0, open };
}

/** 급할 때 한 번 누르면 빌리는 곳(U-61): 아는 곳 가운데 지금 빌릴 수 있고 다음 금리가 가장 싼 곳 */
export function cheapestOpen(g: GameState, known: readonly LenderId[]): { id: LenderId; amt: number; got: number; ratePct: number } | null {
  let best: { id: LenderId; amt: number; got: number; ratePct: number; rate: number } | null = null;
  for (const id of known) {
    const b = borrowRoom(g, id);
    if (b.amt <= 0) continue;
    const rate = lenderRate(g, id);
    if (!best || rate < best.rate) best = { id, amt: b.amt, got: b.got, ratePct: ratePct(rate), rate };
  }
  return best && { id: best.id, amt: best.amt, got: best.got, ratePct: best.ratePct };
}

/** 빌리라고 한 번 묻는 때(U-61): 주문할 증거금이 모자라다(order), 또는 정산이 10초 안인데 손의 돈이 모자라다(settle). 판이 이어지는 동안만 */
export type QuickWhy = 'order' | 'settle';
export function quickBorrowWhy(g: GameState, o: { orderShort: boolean }): QuickWhy | null {
  const run = g.run;
  if (run.over) return null;
  if (run.settleIn <= 10 && run.settleIn >= 0 && shortAtSettle(g) > 0) return 'settle';
  if (o.orderShort) return 'order';
  return null;
}

/** 다음 정산에 낼 돈(이자 + 생활비) */
export const dueNext = (g: GameState): number => { const f = forecast(g); return f.interest + f.living; };

/** 빌린다. 반짝 전당포의 처음: 까마귀가 조건부터 말한다. 결과 한 줄은 onMsg 로 돌려준다 */
export function borrowAt(id: LenderId, onMsg: (m: string) => void, agreed = false): void {
  const before = useGame.getState().g;
  const firstAt = ((before.run.stats[`borrow.${id}`] as number | undefined) ?? 0) === 0;
  if (id === 'shark2' && firstAt && !agreed) {
    const l2 = lenderById.shark2;
    const unit = Math.min(l2.borrowUnit!, Math.max(0, lenderLimit(before, 'shark2') - before.run.debts.shark2.principal));
    const got = floorS(unit * (1 - upfrontOf(before, 'shark2')));
    useProto.getState().pushScene({ id: 'viperOffer', again: true, lines: STORY.viperOffer({ unit, got, ratePct: ratePct(lenderRate(before, 'shark2')) }),
      choices: [
        { id: 'take', label: `${manTxt(got)} 받기`, sub: `빚 +${manTxt(unit)}`, primary: true, run: () => borrowAt('shark2', onMsg, true) },
        { id: 'leave', label: '돌아선다', run: () => onMsg(`${PLACE.shark2.name}: 등 뒤로 문고리가 제자리로 돌아간다.`) },
      ] });
    return;
  }
  const r = useGame.getState().act({ type: 'borrow', lender: id });
  play(r.ok ? 'collector_paid' : 'insufficient');
  // 늘어난 빚(장부)과 손에 든 돈(선이자 뺀 것)을 같이 적는다: 빌리기 단추의 두 숫자와 같은 뜻
  const added = useGame.getState().g.run.debts[id].principal - before.run.debts[id].principal;
  onMsg(r.ok ? `${PLACE[id].name}: 빚 +${comma(added)}, 받는 돈 ${comma(r.amount ?? 0)}. 이제 정산마다 이자 ${comma(interestDue(useGame.getState().g, id))}.` : r.msg ?? '지금은 처리할 수 없어요');
  if (r.ok) temptOnBorrow(before, id, r.amount ?? 0);
  if (r.ok && id === 'capital' && firstAt) useProto.getState().pushScene({ id: 'capitalIntro', lines: STORY.capitalIntro({ amount: r.amount ?? 0, ratePct: ratePct(lenderRate(before, 'capital')) }) });
}

/** 갚는다(도장 한 번 = stampUnit, 'all' = 손에 있는 만큼 전부). 처음 다 갚은 축하는 watch.ts 가 빚이 0 이 되는 것을 보고 띄운다 */
export function payAt(id: LenderId, mult: number | 'all', onMsg: (m: string) => void): void {
  const r = useGame.getState().act({ type: 'stamp', lender: id, mult });
  play(r.ok ? 'collector_paid' : 'insufficient');
  const left = useGame.getState().g.run.debts[id].principal;
  // 장부 정리(나무 C4): 오소리가 장부에서 더 지운 돈도 한 줄에
  const off = r.writeOff ? ` 장부에서 ${comma(r.writeOff)} 더 지웠다.` : '';
  onMsg(r.ok ? `${PLACE[id].name}에 ${comma(r.paid ?? 0)} 갚았다.${off} 남은 빚 ${comma(left)}` : r.msg === '현금 부족' ? '도토리가 부족해요' : r.msg ?? '지금은 처리할 수 없어요');
}

/** 더 빌리면 늘어나는 이자(LITE_LOANS.md): 한 단위를 빌린 판을 엔진으로 돌려 본 이자 차이. 금리 사건, 이번 생의 사정, 딜의 이자 배수까지 그대로 */
export function borrowExtra(g: GameState, id: LenderId): { amt: number; extra: number } | null {
  const b = borrowRoom(g, id);
  if (b.amt <= 0) return null;
  const g2 = clone(g);
  if (!engineAct(g2, { type: 'borrow', lender: id }).ok) return null;
  return { amt: b.amt, extra: interestDue(g2, id) - interestDue(g, id) };
}

/** 갚기 칸의 돈: 도장 한 번(one), 전부 갚기로 내는 돈(all). 다 갚는 데 드는 돈은 엔진이 센다(장부 정리 C4 가 지워 줄 몫은 덜 낸다) */
export function payAmounts(g: GameState, id: LenderId): { one: number; all: number; clear: number } {
  const clear = clearCost(g, id);
  return { one: Math.min(lenderById[id].stampUnit, clear), all: Math.min(clear, Math.floor(g.run.cash)), clear };
}

/** 「갚기」(도장 한 번) 칸은 「전부 갚기」와 다른 돈일 때만 보인다. 빚이 한 도장보다 적거나 손의 돈이 한 도장보다 적으면 두 칸이 같은 숫자가 된다 */
export const payOneShown = (g: GameState, id: LenderId): boolean => {
  const p = payAmounts(g, id);
  return p.one < p.all;
};

/** 「전부 갚기」는 손의 돈으로 그 빚을 다 갚을 수 있을 때만. 모자라면 「있는 만큼 갚기」 */
export const payAllLabel = (g: GameState, id: LenderId): string => (Math.floor(g.run.cash) >= clearCost(g, id) ? '전부 갚기' : '있는 만큼 갚기');
