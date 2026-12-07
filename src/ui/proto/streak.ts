// 연승과 연속 청산에 세상이 하는 말(재미 확장 4번 ②, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md). 순수 함수다(엔진, 저장소를 부르지 않는다).
// 엔진이 센 수(run.winStreak, run.liqStreak)가 방금 어떻게 바뀌었는지만 본다. 거래 화면에 새 칸은 없다: 단타방의 한 줄, 알림 한 줄, 다로미 둘레의 불꽃뿐이다.
import { RAMEN_LIQS } from '../../engine/futures';

/** 단타방 너구리가 알아보는 연승 */
export const HOT_STREAK = 3;
/** 숲에 소문이 도는 연승 */
export const RUMOR_STREAK = 5;
/** 연승 중(HOT_STREAK 이상)에 다로미 둘레의 불꽃이 짙어지는 배수 */
export const HOT_SPARK = 1.3;
/** 지금 연승으로 다로미 둘레의 불꽃에 곱할 값 */
export const sparkBoost = (winStreak: number | undefined): number => ((winStreak ?? 0) >= HOT_STREAK ? HOT_SPARK : 1);

export interface Streaks { win: number; liq: number }
export const streaksOf = (run: { winStreak?: number; liqStreak?: number }): Streaks => ({ win: run.winStreak ?? 0, liq: run.liqStreak ?? 0 });

/** hot = 단타방 너구리의 한 줄, rumor = 알림 한 줄, pop = 소문난 연승이 청산으로 끝났을 때 단타방의 놀림, ramen = 오소리 대부의 문자(다음 정산의 생활비를 대부가 낸다) */
export interface StreakBeat { kind: 'hot' | 'rumor' | 'pop' | 'ramen'; text: string }

/** 방금 닫힌 판들로 연승, 연속 청산이 바뀌었다 → 할 말들. liqLev = 방금 강제 청산된 판의 배율(없으면 null). 숫자는 전부 그 판과 그 연승의 것 */
export function streakBeats(prev: Streaks, now: Streaks, liqLev: number | null): StreakBeat[] {
  const out: StreakBeat[] = [];
  if (prev.win < HOT_STREAK && now.win >= HOT_STREAK) out.push({ kind: 'hot', text: '다람쥐 씨 오늘 신내림 받으셨어요?' });
  if (prev.win < RUMOR_STREAK && now.win >= RUMOR_STREAK) out.push({ kind: 'rumor', text: `${now.win}연승. 숲에 소문이 돌기 시작했다.` });
  if (prev.win >= RUMOR_STREAK && now.win === 0 && liqLev !== null) out.push({ kind: 'pop', text: `${prev.win}연승 뒤에 ${liqLev}배는 꼭 터진다니까요.` });
  if (prev.liq < RAMEN_LIQS && now.liq >= RAMEN_LIQS) out.push({ kind: 'ramen', text: '단골 손님, 일단 라면이라도 드세요. 다음 생활비는 제가 낼게요.' });
  return out;
}

/** 기사회생 도장 밑의 사실 한 줄: 청산가까지 가장 가까웠던 거리(%).
 *  소수 둘째 자리까지 적되, 그러면 0.00 이 되는 거리(200배는 청산가 0.06% 안쪽이라 흔하다)는 0 이 아닌 숫자가 나올 때까지 자리를 늘린다(다섯째 자리까지) */
export function saveLine(pct: number): string {
  let digits = 2;
  while (digits < 5 && +pct.toFixed(digits) === 0) digits++;
  return +pct.toFixed(digits) === 0 ? '청산가 바로 앞 생환' : `청산가 ${pct.toFixed(digits)}% 앞 생환`;
}
/** 도장 글자 */
export const SAVE_STAMP = '기사회생';
