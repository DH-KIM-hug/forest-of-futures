// @vitest-environment happy-dom
// 재미 확장 1단계의 화면 쪽(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 선행 작업 + 4번): 연승과 연속 청산의 한 줄, 기사회생 도장, 불꽃 배수, 첫 10거래 무료의 문자.
// 엔진 쪽 규칙은 tests/engine/fun_phase1.test.ts 와 u40.test.ts 가 본다.
import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { balance } from '../../src/engine/data';
import { RAMEN_LIQS } from '../../src/engine/futures';
import { feeRate, paidFeeRate } from '../../src/engine/skilltree';
import type { TradeFinish } from '../../src/engine/tradeReplay';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { daromiTier, portraitPlan, type Layer } from '../../src/ui/proto/fx/plan';
import { LitePosition } from '../../src/ui/proto/lite/LitePosition';
import { useProto } from '../../src/ui/proto/protoStore';
import { remarkIsRoutine, settleRemark } from '../../src/ui/proto/react';
import { saveStamp } from '../../src/ui/proto/shareCard';
import { HOT_SPARK, HOT_STREAK, RUMOR_STREAK, SAVE_STAMP, saveLine, sparkBoost, streakBeats, streaksOf } from '../../src/ui/proto/streak';
import { startWatch } from '../../src/ui/proto/watch';
import { orderPreview } from '../../src/ui/vm/trade';
import { A, bare, clone, openFutures, tickN } from '../engine/helpers';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };
afterEach(() => act1(false));

describe('연승과 연속 청산의 한 줄 (streak.ts)', () => {
  const kinds = (prev: [number, number], now: [number, number], liqLev: number | null = null) =>
    streakBeats({ win: prev[0], liq: prev[1] }, { win: now[0], liq: now[1] }, liqLev).map((b) => b.kind);
  it('문턱: 3연승, 5연승, 세 번째 연속 청산', () => {
    expect([HOT_STREAK, RUMOR_STREAK, RAMEN_LIQS]).toEqual([3, 5, 3]);
  });
  it('세 번째 연승에 너구리가 한 번 말한다. 네 번째에는 다시 말하지 않는다', () => {
    expect(kinds([1, 0], [2, 0])).toEqual([]);
    expect(streakBeats({ win: 2, liq: 0 }, { win: 3, liq: 0 }, null)).toEqual([{ kind: 'hot', text: '다람쥐 씨 오늘 신내림 받으셨어요?' }]);
    expect(kinds([3, 0], [4, 0])).toEqual([]);
  });
  it('다섯 번째 연승에 소문이 돈다(그 수를 적는다)', () => {
    expect(streakBeats({ win: 4, liq: 0 }, { win: 5, liq: 0 }, null)).toEqual([{ kind: 'rumor', text: '5연승. 숲에 소문이 돌기 시작했다.' }]);
    expect(kinds([5, 0], [6, 0])).toEqual([]);
  });
  it('소문난 연승이 강제 청산으로 끝나면 그 연승 수와 그 배율로 놀린다. 그냥 진 판, 짧은 연승은 놀리지 않는다', () => {
    expect(streakBeats({ win: 7, liq: 0 }, { win: 0, liq: 1 }, 200)).toEqual([{ kind: 'pop', text: '7연승 뒤에 200배는 꼭 터진다니까요.' }]);
    expect(streakBeats({ win: 5, liq: 0 }, { win: 0, liq: 1 }, 50)[0].text).toBe('5연승 뒤에 50배는 꼭 터진다니까요.');
    expect(kinds([6, 0], [0, 0], null)).toEqual([]);
    expect(kinds([4, 0], [0, 1], 200)).toEqual([]);
  });
  it('세 번째 연속 청산에 오소리 대부가 한 번 문자한다', () => {
    expect(kinds([0, 1], [0, 2], 200)).toEqual([]);
    const b = streakBeats({ win: 0, liq: 2 }, { win: 0, liq: 3 }, 200);
    expect(b).toEqual([{ kind: 'ramen', text: '단골 손님, 일단 라면이라도 드세요. 다음 생활비는 제가 낼게요.' }]);
    expect(kinds([0, 3], [0, 4], 200)).toEqual([]);
  });
  it('화면 글에 가운데점과 괄호가 없다', () => {
    const all = [
      ...streakBeats({ win: 2, liq: 0 }, { win: 5, liq: 0 }, null), ...streakBeats({ win: 9, liq: 2 }, { win: 0, liq: 3 }, 200),
    ].map((b) => b.text).join(' ') + saveLine(0.04) + SAVE_STAMP;
    expect(all).not.toMatch(/[·()]/);
  });
  it('엔진의 수를 읽는다. 없으면 0', () => {
    expect(streaksOf({})).toEqual({ win: 0, liq: 0 });
    expect(streaksOf({ winStreak: 4, liqStreak: 1 })).toEqual({ win: 4, liq: 1 });
  });
  it('불꽃 배수: 3연승부터 1.3배', () => {
    expect(HOT_SPARK).toBe(1.3);
    expect([undefined, 0, 2].map(sparkBoost)).toEqual([1, 1, 1]);
    expect([3, 4, 12].map(sparkBoost)).toEqual([1.3, 1.3, 1.3]);
  });
  it('기사회생의 사실 한 줄: 소수 둘째 자리까지. 그러면 0.00 이 되는 거리는 자리를 늘린다', () => {
    expect(saveLine(0.0412)).toBe('청산가 0.04% 앞 생환');
    // 0.00 으로 적히는 거리는 0 이 아닌 숫자가 나올 때까지 자리를 늘린다
    expect(saveLine(0.0041)).toBe('청산가 0.004% 앞 생환');
    expect(saveLine(0.00032)).toBe('청산가 0.0003% 앞 생환');
    expect(saveLine(0.01)).toBe('청산가 0.01% 앞 생환');
    expect(saveLine(0)).toBe('청산가 바로 앞 생환');
    expect(saveLine(0.0000001)).toBe('청산가 바로 앞 생환');
    expect(saveLine(1.485)).toBe('청산가 1.49% 앞 생환');
  });
});

describe('라면값을 받은 정산의 한 줄 (react.ts settleRemark)', () => {
  const base = { interest: 4800, other: 0, net: -4800, cashAfter: 90_000, nextClaim: 5800, nextNet: -5800, overdue: false, posOpen: false, negStreak: 1, firstPositive: false, nth: 2 };
  it('추심원이 생활비는 대부가 냈다고 말한다. 되풀이 줄이 아니라서 늘 말한다', () => {
    expect(settleRemark({ ...base, waived: true })).toBe('추심원: 이자 4,800 받았어요. 생활비는 대부님이 내셨어요. 이번 정산 −4,800');
    expect(remarkIsRoutine({ ...base, waived: true })).toBe(false);
    expect(remarkIsRoutine(base)).toBe(true);
    expect(settleRemark(base)).not.toContain('대부님');
  });
  it('이자를 못 낸 정산은 그 말이 먼저다. 오소리 빚이 없으면 한 줄로 적는다', () => {
    expect(settleRemark({ ...base, waived: true, overdue: true, short: 1200 })).toContain('다시 세 봐도 1,200 모자라요.');
    expect(settleRemark({ ...base, interest: 0, net: 0, waived: true })).toBe('정산 완료. 생활비는 오소리 대부 대납. 이번 정산 +0');
    expect(settleRemark({ ...base, interest: 0, net: -1000 })).toBe('정산 완료. 이번 정산 −1,000');
  });
});

describe('다로미 둘레의 불꽃이 연승 중에 짙어진다 (fx/plan.ts)', () => {
  const count = (roe: number, boost?: number) => portraitPlan([{ ...daromiTier(roe, boost), opacity: 1 } as Layer], false, false)[0].count;
  it('딴 구간에만 배수가 붙는다. 땀과 눈물, 빈 판은 그대로다', () => {
    expect(daromiTier(60, 1.3)).toEqual({ band: 'stars', strength: 0.2, boost: 1.3 });
    expect(daromiTier(60)).toEqual({ band: 'stars', strength: 0.2 });
    expect(daromiTier(60, 1)).toEqual({ band: 'stars', strength: 0.2 });
    expect(daromiTier(-10, 1.3).boost).toBeUndefined();
    expect(daromiTier(-80, 1.3).boost).toBeUndefined();
    expect(daromiTier(0, 1.3)).toEqual({ band: 'none', strength: 0 });
  });
  it('알갱이 수가 1.3배(올림)가 된다. 예산은 넘지 않는다', () => {
    expect([count(7.5), count(7.5, 1.3)]).toEqual([3, 4]);
    expect([count(75), count(75, 1.3)]).toEqual([8, 11]);
    expect([count(900), count(900, 1.3)]).toEqual([22, 24]); // 초상 몫의 예산(24)에서 멈춘다
    expect(count(-10, 1.3)).toBe(count(-10));
  });
});

describe('기사회생 도장 (LitePosition, 공유 카드)', () => {
  let host: HTMLElement;
  let root: ReturnType<typeof createRoot>;
  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  const panel = (o: Partial<Parameters<typeof LitePosition>[0]>) => act(() => root.render(
    <LitePosition amount={4200} roe={42} label="포지션 청산 완료" leverage={null} result="close" filledAt={null} settlementShort={false}
      danger={0} liquidation="1,234" direction={1} executionKey="close-5" panelRef={createRef<HTMLDivElement>()} {...o} />));

  it('끝난 판의 결과 줄에 도장과 가장 가까웠던 거리가 찍힌다', () => {
    panel({ savePct: 0.0412 });
    expect(host.querySelector('.lt-save')?.textContent).toBe('기사회생');
    expect(host.querySelector('.lt-save-line')?.textContent).toBe('청산가 0.04% 앞 생환');
    expect(host.querySelector('.lt-position')?.getAttribute('data-save')).toBe('0.04');
    expect(host.querySelector('.lt-liquidation')?.textContent).not.toContain('예상 청산가');
    expect(host.querySelector('.lt-caption')?.textContent).toBe('포지션 청산 완료');
  });
  it('도장이 아닌 판은 그대로다', () => {
    panel({});
    expect(host.querySelector('.lt-save')).toBeNull();
    expect(host.querySelector('.lt-save-line')).toBeNull();
    expect(host.querySelector('.lt-position')?.hasAttribute('data-save')).toBe(false);
    expect(host.querySelector('.lt-liquidation')?.textContent).toContain('예상 청산가 1,234');
  });
  it('판을 들고 있는 동안, 주문 전에는 찍히지 않는다(거래 화면에 늘 있는 칸이 아니다)', () => {
    panel({ savePct: 0.04, leverage: 200, result: undefined, label: '평가 손익' });
    expect(host.querySelector('.lt-save')).toBeNull();
    expect(host.querySelector('.lt-liquidation')?.textContent).toContain('청산가 1,234');
    panel({ savePct: 0.04, result: undefined, roe: null, label: '주문 가능 금액' });
    expect(host.querySelector('.lt-save')).toBeNull();
  });
  it('공유 카드와 타임랩스가 찍을 글자: 끝난 판 기록에 거리가 있을 때만', () => {
    const finish = { savePct: 0.0412 } as TradeFinish;
    expect(saveStamp({ finish })).toEqual({ word: '기사회생', line: '청산가 0.04% 앞 생환' });
    expect(saveStamp({ finish: {} as TradeFinish })).toBeNull();
    expect(saveStamp({})).toBeNull();
  });
});

describe('추가 진입의 예상 수수료는 엔진이 떼는 돈과 같다 (vm/trade.ts orderPreview)', () => {
  function held(used: number): GameState {
    act1(true);
    const g = bare();
    openFutures(g);
    g.run.cash = 1_000_000;
    g.run.stats.freeTradesUsed = used;
    expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 50, margin: 100_000 }).ok).toBe(true);
    return g;
  }
  const addAndCheck = (g: GameState) => {
    const prev = orderPreview(g, 'DTC', 1, 50, 25);
    const cash0 = g.run.cash;
    expect(A(g, { type: 'add', market: 'DTC', margin: prev.margin }).ok).toBe(true);
    expect(cash0 - g.run.cash).toBe(prev.margin + prev.fee);
    return prev;
  };
  it('무료 거래가 남아 있으면 추가 진입도 무료다', () => {
    const g = held(4);
    expect(g.run.positions.DTC.feeFree).toBe(true);
    expect(addAndCheck(g).fee).toBe(0);
  });
  it('무료로 연 판은 무료 거래를 다 쓴 뒤에도 추가 진입이 무료다', () => {
    const g = held(9);
    expect(g.run.positions.DTC.feeFree).toBe(true);
    expect(g.run.stats.freeTradesUsed).toBe(10);
    expect(addAndCheck(g).fee).toBe(0);
  });
  it('반 익절을 한 판의 추가 진입은 무료 거래가 남아 있어도 낸다', () => {
    const g = held(4);
    g.run.skill = { R: 1, A1: 1 };
    tickN(g, 1, { DTC: g.run.refPrice.DTC * 1.002 });
    expect(A(g, { type: 'half', market: 'DTC' }).ok).toBe(true);
    const prev = addAndCheck(g);
    expect(prev.fee).toBe(Math.ceil(prev.margin * 50 * paidFeeRate(g, 50) - 1e-9));
    expect(prev.fee).toBeGreaterThan(0);
  });
  it('수수료를 내고 연 판의 추가 진입도 엔진과 같다', () => {
    const g = held(10);
    expect(g.run.positions.DTC.feeFree).toBeUndefined();
    expect(addAndCheck(g).fee).toBeGreaterThan(0);
  });
});

describe('세상의 반응 (watch.ts)', () => {
  const toasts: string[] = [];
  let off = () => {};
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    toasts.length = 0;
    useProto.getState().patch({ prologue: false, flyTut: 'off', coinTut: 'off', seen: { feeEventSms: true }, scenes: [], tab: 'phone', profit: null, profitQueue: [], nearLiq: false, toast: null });
    off = useProto.subscribe((s) => { if (s.toast && toasts.at(-1) !== s.toast) toasts.push(s.toast); });
  });
  // 떠 있는 장면을 걷고 알림 줄을 끝까지 흘려보낸다(장면이 가린 알림이 다음 시험에 남지 않게)
  afterEach(() => { for (let t = 0; t < 60_000; t += 150) { vi.advanceTimersByTime(150); useProto.getState().patch({ scenes: [] }); } off(); vi.useRealTimers(); localStorage.clear(); });

  /** 손에 100만을 든 살림을 올린다. lite = 라이트 생(라면값은 라이트 생에만 준다) */
  function start(o: { used?: number; lite?: boolean } = {}): void {
    const g = bare();
    openFutures(g);
    g.run.cash = 1_000_000;
    if (o.lite) g.run.lite = true;
    if (o.used !== undefined) g.run.stats.freeTradesUsed = o.used;
    useGame.getState().setGame(g);
    startWatch();
  }
  /** 엔진을 한 걸음 움직여 올린다(화면의 반응은 그 사이의 차이를 본다). 떠 있는 장면과 자랑 카드는 걷어 알림이 가려지지 않게 한다 */
  const step = (f: (g: GameState) => void) => {
    const g = clone(useGame.getState().g);
    f(g);
    useGame.getState().setGame(g);
    useProto.getState().patch({ scenes: [], profit: null, profitQueue: [], burst: null });
  };
  const P0 = () => useGame.getState().g.run.refPrice.DTC;
  const open = (lev = 200) => step((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev, margin: 10_000 }).ok).toBe(true); });
  const to = (k: number) => step((g) => tickN(g, 1, { DTC: P0() * k }));
  const close = () => step((g) => { expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true); });
  const win = () => { open(); to(1.001); close(); to(1); };
  const liq = () => { open(); to(0.99); expect(useGame.getState().g.run.positions.DTC).toBeUndefined(); to(1); };
  /** 다음 정산까지 한 틱씩(한꺼번에 30초 넘게 건너뛰면 자리를 비운 것으로 쳐서 정산의 반응이 없다) */
  const settle = () => { const no = useGame.getState().g.run.settleNo; for (let i = 0; i < 600 && useGame.getState().g.run.settleNo === no; i++) step((g) => tickN(g, 1)); };
  /** 알림이 차례로 다 지나가게 한다 */
  const wait = (ms = 20_000) => { for (let t = 0; t < ms; t += 150) { vi.advanceTimersByTime(150); useProto.getState().patch({ scenes: [] }); } };
  const said = (re: RegExp) => toasts.filter((t) => re.test(t));

  it('세 번째 연승: 단타방 너구리가 한 번 알아본다', () => {
    act1(true);
    start();
    win(); win();
    wait();
    expect(said(/신내림/)).toEqual([]);
    win();
    wait();
    expect(said(/신내림/)).toEqual(['[숲 단타방] 창구 너구리: 다람쥐 씨 오늘 신내림 받으셨어요?']);
    win();
    wait();
    expect(said(/신내림/)).toHaveLength(1);
  });
  it('다섯 번째 연승에 소문이 돌고, 그 뒤의 강제 청산은 놀림을 받는다', () => {
    act1(true);
    start();
    for (let i = 0; i < 5; i++) { win(); wait(8000); }
    wait();
    expect(said(/소문/)).toEqual(['5연승. 숲에 소문이 돌기 시작했다.']);
    liq();
    wait();
    expect(said(/꼭 터진다/)).toEqual(['[숲 단타방] 창구 너구리: 5연승 뒤에 200배는 꼭 터진다니까요.']);
  });
  it('세 번째 연속 청산: 오소리 대부의 문자가 오고 다음 정산의 생활비가 0 이 된다', () => {
    act1(true);
    start({ lite: true });
    liq(); wait(8000); liq(); wait(8000);
    expect(said(/라면/)).toEqual([]);
    liq();
    wait();
    expect(said(/라면/)).toEqual(['[오소리 대부] 단골 손님, 일단 라면이라도 드세요. 다음 생활비는 제가 낼게요.']);
    expect(useGame.getState().g.run.livingWaiveNext).toBe(true);
    liq();
    wait();
    expect(said(/라면/)).toHaveLength(1);
    // 그 정산: 추심원이 이자만 걷고, 생활비는 대부가 냈다고 말한다
    useProto.getState().patch({ cutCount: 9 }); // 정산 장면이 다 지나간 살림: 한 줄 알림으로 말한다
    settle();
    wait();
    expect(useGame.getState().g.run.lastSettlement).toMatchObject({ living: 0, livingWaived: true });
    expect(said(/생활비는 대부님이 내셨어요/)).toHaveLength(1);
    expect(said(/생활비는 대부님이 내셨어요/)[0]).toMatch(/^추심원: 이자 [\d,]+ 받았어요\. 생활비는 대부님이 내셨어요\./);
    // 다음 정산은 다시 평소대로다
    settle();
    wait();
    expect(useGame.getState().g.run.lastSettlement!.living).toBeGreaterThan(0);
    expect(said(/생활비는 대부님이 내셨어요/)).toHaveLength(1);
  });
  it('본편 생에는 라면값이 없다: 문자도, 면제도 없다', () => {
    act1(true);
    start();
    liq(); wait(8000); liq(); wait(8000); liq();
    wait();
    expect(useGame.getState().g.run.liqStreak).toBe(3);
    expect(said(/라면/)).toEqual([]);
    expect(useGame.getState().g.run.livingWaiveNext).toBeUndefined();
  });
  it('첫 정산 장면이 뜨는 정산이어도 생활비 얘기는 한 줄로 한다', () => {
    act1(true);
    start({ lite: true });
    useProto.getState().patch({ cutCount: 0 });
    liq(); wait(8000); liq(); wait(8000); liq();
    wait();
    settle();
    wait();
    expect(said(/생활비는 대부님이 내셨어요/)).toEqual(['추심원: 생활비는 대부님이 내셨어요.']);
  });
  it('무료 거래가 세 번 남으면 한 줄, 열 번째 판이 닫히면 다 썼다는 문자가 한 번 온다', () => {
    act1(true);
    start({ used: 6 });
    const end = () => useProto.getState().scenes.find((s) => s.id === 'feeEventEnd');
    const stepKeep = (f: (g: GameState) => void) => { const g = clone(useGame.getState().g); f(g); useGame.getState().setGame(g); };
    win();
    wait();
    expect(said(/무료 거래가/)).toEqual(['[FRX 숲거래소] 수수료 무료 거래가 3번 남았어요.']);
    win(); win();
    wait();
    // 열 번째 판: 여는 순간 무료 거래는 0 이 되지만, 그 판이 닫힐 때까지 문자는 오지 않는다
    stepKeep((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    expect(useGame.getState().g.run.stats.freeTradesUsed).toBe(10);
    stepKeep((g) => tickN(g, 1, { DTC: P0() * 1.001 }));
    expect(end()).toBeUndefined();
    stepKeep((g) => { expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true); });
    const sc = end()!;
    // 다음 주문의 수수료율은 지금 살림의 실제 값이다(회원 등급 할인이 바로 붙는다)
    const pct = +(paidFeeRate(useGame.getState().g, 200) * 100).toFixed(3);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThanOrEqual(0.01);
    expect(sc.lines[0].text).toBe(`[FRX 숲거래소] 무료 10거래를 다 쓰셨어요. 다음 주문부터 수수료 ${pct}%.`);
    // 아낀 수수료: 무료로 오간 크기(200만 × 4판) × 0.01% × 2
    expect(sc.lines[1].text).toBe('아낀 수수료 1,600. 이용해 주셔서 고마워요 ♥');
    expect(said(/무료 거래가/)).toHaveLength(1);
  });
  it('다 썼다는 문자의 수수료율은 보통 주문의 것이다: 10배 이하에만 붙는 할인(나무 R)은 적지 않는다', () => {
    act1(true);
    start({ used: 9 });
    const stepKeep = (f: (g: GameState) => void) => { const g = clone(useGame.getState().g); f(g); useGame.getState().setGame(g); };
    stepKeep((g) => { g.run.skill = { R: 4 }; });
    stepKeep((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    stepKeep((g) => tickN(g, 1));
    stepKeep((g) => { expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true); });
    const g = useGame.getState().g;
    expect(feeRate(g, 10)).toBeLessThan(feeRate(g, 200));
    expect(useProto.getState().scenes.find((x) => x.id === 'feeEventEnd')!.lines[0].text).toBe('[FRX 숲거래소] 무료 10거래를 다 쓰셨어요. 다음 주문부터 수수료 0.01%.');
  });
  it('다 썼다는 문자가 뜨기 전에 새 판을 열면 문자는 그 판이 닫힐 때까지 다시 기다린다(든 판을 가리지 않는다)', () => {
    act1(true);
    start({ used: 9 });
    const end = () => useProto.getState().scenes.find((x) => x.id === 'feeEventEnd');
    const stepKeep = (f: (g: GameState) => void) => { const g = clone(useGame.getState().g); f(g); useGame.getState().setGame(g); };
    stepKeep((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    stepKeep((g) => tickN(g, 1));
    stepKeep((g) => { expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true); });
    expect(end()).toBeDefined(); // 줄은 섰지만 판이 닫힌 순간의 숨 동안은 아직 뜨지 않았다
    stepKeep((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: -1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    expect(end()).toBeUndefined();
    stepKeep((g) => tickN(g, 1));
    expect(end()).toBeUndefined();
    stepKeep((g) => { expect(A(g, { type: 'close', market: 'DTC' }).ok).toBe(true); });
    expect(end()).toBeDefined();
  });
  it('무료 거래 셈이 없던 옛 저장이 이미 열 판을 넘겼으면 다 썼다는 문자를 한 번 보낸다(수수료가 말없이 붙지 않는다)', () => {
    act1(true);
    const g0 = bare();
    openFutures(g0);
    g0.run.cash = 1_000_000;
    g0.run.futures.closedTrades = 14;
    delete g0.run.stats.freeTradesUsed; // 이 셈이 생기기 전의 저장
    useGame.getState().setGame(g0);
    startWatch();
    const stepKeep = (f: (g: GameState) => void) => { const g = clone(useGame.getState().g); f(g); useGame.getState().setGame(g); };
    stepKeep((g) => tickN(g, 1));
    expect(useProto.getState().scenes.filter((x) => x.id === 'feeEventEnd')).toHaveLength(1);
    // 이미 본 살림에는 다시 보내지 않는다
    useProto.getState().patch({ scenes: [], seen: { ...useProto.getState().seen, feeEventEnd: true } });
    stepKeep((g) => tickN(g, 1));
    expect(useProto.getState().scenes.filter((x) => x.id === 'feeEventEnd')).toHaveLength(0);
  });
  it('이자를 못 내 다음 돈줄이 대신 낸 정산에도 생활비 얘기는 한다', () => {
    act1(true);
    start({ lite: true });
    liq(); wait(8000); liq(); wait(8000); liq();
    wait();
    step((g) => { g.run.cash = 0; g.run.debts.shark1.principal = 400_000; });
    settle();
    wait();
    expect(useGame.getState().g.run.lastSettlement).toMatchObject({ livingWaived: true });
    expect(said(/생활비는 대부님이 내셨어요/)).toHaveLength(1);
  });
  it('다른 판이 청산 코앞이라 미뤄진 라면 문자는 그 판이 닫혀도 버리지 않는다(꼭 읽혀야 하는 줄)', () => {
    act1(true);
    start({ lite: true });
    liq(); wait(8000); liq(); wait(8000);
    // 다른 종목(BTH) 판이 청산 코앞에 걸려 있다
    const b0 = useGame.getState().g.run.refPrice.BTH;
    step((g) => { expect(A(g, { type: 'open', market: 'BTH', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    step((g) => tickN(g, 1, { BTH: b0 * 0.9968 }));
    expect(useProto.getState().nearLiq).toBe(true);
    step((g) => { expect(A(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 10_000 }).ok).toBe(true); });
    step((g) => tickN(g, 1, { DTC: P0() * 0.99, BTH: b0 * 0.9968 }));
    expect(useGame.getState().g.run.liqStreak).toBe(3);
    wait(8000);
    expect(said(/라면/)).toEqual([]); // 아직 미뤄져 있다
    step((g) => { expect(A(g, { type: 'close', market: 'BTH' }).ok).toBe(true); });
    wait();
    expect(said(/라면/)).toHaveLength(1);
  });
  it('생이 끝난 뒤에는 늦게 오는 한 줄이 뜨지 않는다(라면 문자, 연승 한 줄)', () => {
    act1(true);
    start({ lite: true });
    liq(); wait(8000); liq(); wait(8000); liq();
    step((g) => { g.run.over = true; });
    wait();
    expect(said(/라면/)).toEqual([]);
    // 엔딩이 가리고 있던 알림 줄을 비운다(다음 시험에 남지 않게)
    step((g) => { g.run.over = false; });
    wait();
    expect(said(/라면/)).toEqual([]);
  });
});
