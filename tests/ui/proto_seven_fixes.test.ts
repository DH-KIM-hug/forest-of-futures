// 대출·튜토리얼 출구·환생 이자 말·익절 금액·갚기 칸·새 생의 결과 카드 (라이트 화면 점검에서 나온 일곱 건)
import { describe, it, expect, beforeEach } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { act } from '../../src/engine/actions';
import { forecast } from '../../src/engine/settlement';
import { interestDue } from '../../src/engine/selectors';
import { useGame } from '../../src/store/gameStore';
import { useUI } from '../../src/ui/uiStore';
import { borrowRoom, payOneShown, upfrontOf, payAllLabel } from '../../src/ui/proto/loanActs';
import { clearTutorialStops, tutorialEnd } from '../../src/ui/proto/tutorial';
import { rebirthPanels } from '../../src/ui/proto/lite/manga';
import { acornStops, exitAmount, orderCtx, stopLabel } from '../../src/ui/proto/stops';
import { closedInThisLife } from '../../src/ui/proto/exitPlan';
import { comma } from '../../src/engine/util';

const fresh = () => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };
/** 까마귀(반짝 전당포)가 열린 라이트 판 */
const crowOpen = () => { const g = fresh(); g.run.shark2Open = true; return g; };

/** 빌리기 단추의 말 한 줄(LiteLoan.tsx 와 같은 자리): 큰 숫자는 늘어나는 빚, 둘째 줄은 받는 돈 */
const borrowLabel = (b: { amt: number; got: number }) => ({ big: b.amt > 0 ? '+' + comma(b.amt) : '', small: b.amt > 0 ? '받는 돈 ' + comma(b.got) : '' });

describe('1. 까마귀 빌리기 단추: 빚 +200,000, 받는 돈 160,000', () => {
  it('선이자 20% 를 떼고 손에 들어오는 돈을 센다. 빚은 단위만큼 늘어난다', () => {
    const g = crowOpen();
    expect(upfrontOf(g, 'shark2')).toBe(0.2);
    const b = borrowRoom(g, 'shark2');
    expect(b).toMatchObject({ amt: 200000, got: 160000 });
    expect(borrowLabel(b)).toEqual({ big: '+200,000', small: '받는 돈 160,000' });
    const before = { principal: g.run.debts.shark2.principal, cash: g.run.cash, interest: interestDue(g, 'shark2') };
    expect(act(g, { type: 'borrow', lender: 'shark2', consent: true }).ok).toBe(true);
    // 빚 칩(빚 합계)과 카드의 이자는 새 빚으로 센다
    expect(g.run.debts.shark2.principal - before.principal).toBe(200000);
    expect(g.run.cash - before.cash).toBe(160000);
    expect(interestDue(g, 'shark2')).toBeGreaterThan(before.interest);
    expect(interestDue(g, 'shark2')).toBe(Math.ceil(200000 * 0.08 - 1e-9));
  });
});

describe('5. 갚기와 전부 갚기: 같은 돈이면 갚기 칸은 없다', () => {
  it('캐피탈 빚 4,200 을 손의 돈이 넉넉히 덮으면 갚기는 한 칸 줄어 전부 갚기만 남는다', () => {
    const g = fresh();
    g.run.debts.capital.principal = 4200; g.run.cash = 50000;
    expect(payOneShown(g, 'capital')).toBe(false);
    expect(payAllLabel(g, 'capital')).toBe('전부 갚기');
  });
  it('빚이 한 도장보다 많고 손의 돈도 한 도장보다 많으면 두 칸 다 보인다', () => {
    const g = fresh();
    g.run.cash = 118516;
    expect(payOneShown(g, 'shark1')).toBe(true);
  });
  it('손의 돈이 한 도장보다 적으면 갚기는 안 보이고 전부(있는 만큼) 갚기만 남는다', () => {
    const g = fresh();
    g.run.cash = 5000;
    expect(payOneShown(g, 'shark1')).toBe(false);
    expect(payAllLabel(g, 'shark1')).toBe('있는 만큼 갚기');
  });
});

describe('2. 튜토리얼 출구(익절 +50%, 손절 −25%)는 튜토리얼 뒤로 넘어가지 않는다', () => {
  beforeEach(() => { useGame.getState().setGame(fresh()); });
  it('clearTutorialStops 는 퍼센트와 넣은 돈의 몇 배 값을 모두 지운다', () => {
    useUI.getState().setTrade({ tp: 50, sl: -25, tpK: 0.5, slK: 0.25 });
    clearTutorialStops();
    const t = useUI.getState().trade;
    expect({ tp: t.tp, sl: t.sl, tpK: t.tpK, slK: t.slK }).toEqual({ tp: null, sl: null, tpK: null, slK: null });
  });
  it('튜토리얼이 끝나면(알림 닫기) 출구가 없는 상태로 첫 실전 거래를 시작한다', () => {
    useUI.getState().setTrade({ tp: 50, sl: -25, tpK: 0.5, slK: 0.25 });
    tutorialEnd();
    const t = useUI.getState().trade;
    expect(t.tpK ?? null).toBeNull();
    expect(t.slK ?? null).toBeNull();
    expect(t.tp).toBeNull();
    expect(t.sl).toBeNull();
  });
});

describe('3. 환생 「다시, 어느 날」: 이자 말은 정산 줄과 같은 엔진 값', () => {
  it('넘긴 이자가 그대로 말에 들어가고, 옛 고정값 2,400 은 없다', () => {
    const texts = JSON.stringify(rebirthPanels(3200));
    expect(texts).toContain('오늘이 이자 날입니다. 정산마다 3,200.');
    expect(texts).not.toContain('2,400');
    expect(JSON.stringify(rebirthPanels(4200))).toContain('정산마다 4,200.');
  });
  it('정산 줄(forecast)의 이자를 넘기면 말과 같은 숫자다', () => {
    const g = fresh();
    const due = Math.round(forecast(g).interest);
    expect(JSON.stringify(rebirthPanels(forecast(g).interest))).toContain(`정산마다 ${comma(due)}.`);
  });
});

describe('4. 익절 금액: 칩과 포지션 카드가 같은 반올림 한 식을 쓴다', () => {
  // 넣은 돈 25,000 의 50%(익절 +12,500): 셈 값에 1 도토리 여유를 얹은 ROE 를 건다(acornStops)
  const c = orderCtx({ margin: 25000, lev: 50, feeRate: 0.0006, maint: 0.005, exitMul: 1 });
  it('칩의 금액 = 카드의 금액 = exitAmount (같은 셈, 같은 반올림)', () => {
    const a = acornStops(c, 12500, null);
    expect(a.tp).not.toBeNull();
    const chip = exitAmount(a.tp!, c, 'tp');
    const card = stopLabel(a.tp, c, 'tp'); // 카드가 보여 주는 글 ("+12,501")
    expect(card).toBe(`+${comma(chip)}`);
    expect(chip).toBeGreaterThanOrEqual(12500);
    expect(chip).toBeLessThanOrEqual(12502);
  });
  it('손절도 같은 식으로 부호만 다르다', () => {
    const a = acornStops(c, null, 6250);
    expect(a.sl).not.toBeNull();
    expect(stopLabel(a.sl, c, 'sl')).toBe(`−${comma(exitAmount(a.sl!, c, 'sl'))}`);
  });
});

describe('6. 새 생: 지난 생의 방금 닫힌 판은 결과 카드로 남지 않는다', () => {
  it('같은 종목, 같은 생에서 든 판만 방금 닫힌 판이다', () => {
    const was = { market: 'DTC', gen: 1 };
    expect(closedInThisLife(was, 'DTC', 1)).toBe(true);
    expect(closedInThisLife(was, 'DTC', 2)).toBe(false); // 새 생
    expect(closedInThisLife(was, 'FLY', 1)).toBe(false); // 다른 종목
    expect(closedInThisLife(null, 'DTC', 1)).toBe(false);
  });
});
