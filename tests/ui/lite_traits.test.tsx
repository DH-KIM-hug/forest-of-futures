// @vitest-environment happy-dom
// 재미 확장 2단계의 화면 쪽(docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 2번): 환생 뒤 「다시, 어느 날」이 끝난 자리에서 카드 세 장 가운데 하나를 고른다.
// 고른 카드는 대출 탭 맨 위 한 줄에만 적힌다. 카드가 잠근 단추는 주문 미리 보기와 배율 눈금이 짧은 이유를 낸다. 규칙은 tests/engine/lite_traits.test.ts.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { balance } from '../../src/engine/data';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { LITE_TRAITS, liteTraitById } from '../../src/engine/liteTraits';
import { exitFeeMul } from '../../src/engine/skilltree';
import { feeEventLeft } from '../../src/engine/fees';
import type { GameState } from '../../src/engine/types';
import { useGame } from '../../src/store/gameStore';
import { ctxOfPosition } from '../../src/ui/proto/exitPlan';
import { LiteLoan } from '../../src/ui/proto/lite/LiteLoan';
import { LiteSeqHost } from '../../src/ui/proto/lite/LiteManga';
import { endSeq, useLite } from '../../src/ui/proto/lite/liteStore';
import { rebirthSeq } from '../../src/ui/proto/lite/liteBeats';
import { TRAIT_ICON, holdTraitDeck, traitCards, useTraitDeck } from '../../src/ui/proto/lite/traitDeck';
import { setGuideOff } from '../../src/ui/proto/guide';
import { useLiteUnlock } from '../../src/ui/proto/lite/liteUnlock';
import { useProto } from '../../src/ui/proto/protoStore';
import { ProtoTrade } from '../../src/ui/proto/Trade';
import { useUI } from '../../src/ui/uiStore';
import { closedMath, startWatch } from '../../src/ui/proto/watch';
import { levRuler, marketTabs, orderPreview, positionView } from '../../src/ui/vm/trade';
import { A, clone, kitOn, tickN } from '../engine/helpers';

const act1 = (on: boolean) => { if (on) (balance as { act1?: unknown }).act1 = { friends: false }; else delete (balance as { act1?: unknown }).act1; };

/** 라이트의 n 번째 생(첫 대출을 받은 자리) */
function life(n: number, seed = 3): GameState {
  const g = createLiteGame({ seed });
  g.family.generation += n - 1;
  liteAfterLoan(g);
  return g;
}
function withTrait(id: string, o: { paid?: boolean; waiver?: boolean } = {}): GameState {
  const g = life(2);
  g.run.traitOffer = [id, 'plain'];
  expect(A(g, { type: 'pickTrait', id }).ok).toBe(true);
  if (o.paid) g.run.stats.freeTradesUsed = 10;
  if (o.waiver) expect(A(g, { type: 'signWaiver' }).ok).toBe(true);
  return g;
}

let host: HTMLDivElement;
let root: Root;
const mount = (el: React.ReactElement) => act(() => { root.render(el); });
const tap = (el: Element | null | undefined) => { expect(el).toBeTruthy(); act(() => { (el as HTMLElement).click(); }); };
const $ = (sel: string) => host.querySelector(sel);
const $$ = (sel: string) => [...host.querySelectorAll(sel)];

beforeEach(() => {
  act1(true);
  vi.useFakeTimers();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  useProto.getState().patch({ prologue: false, seen: {}, scenes: [], tab: 'phone' });
  useLite.setState({ seq: null, queue: [], speedBefore: null });
  useTraitDeck.setState({ hold: false });
  useGame.getState().setSpeed(1);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  act1(false);
});

describe('카드 그림 (traitDeck.ts)', () => {
  it('카드마다 그림이 있고, 내민 순서대로 Ⅰ Ⅱ Ⅲ 을 붙인다', () => {
    for (const t of LITE_TRAITS) expect(TRAIT_ICON[t.id], t.id).toBeDefined();
    const cards = traitCards(['no_ramen', 'broken_phone', 'plain']);
    expect(cards.map((c) => c.id)).toEqual(['no_ramen', 'broken_phone', 'plain']);
    expect(cards.map((c) => c.numeral)).toEqual(['I', 'II', 'III']);
    expect(cards[0]).toMatchObject({ title: '라면 끊기', benefit: liteTraitById.no_ramen.perk, risk: liteTraitById.no_ramen.flaw });
  });
  it('없어진 카드는 건너뛴다', () => {
    expect(traitCards(['gone', 'plain']).map((c) => c.id)).toEqual(['plain']);
  });
});

describe('카드 고르기 (LiteTraitPick)', () => {
  it('첫 생에는 뜨지 않는다', () => {
    useGame.getState().setGame(life(1));
    mount(<LiteSeqHost />);
    expect($('[data-trait-pick]')).toBeNull();
  });
  it('둘째 생: 뒤집힌 세 장을 눌러 펼치고, 하나를 골라 확인하면 그 생의 카드가 된다. 고르는 동안 시계가 멈춘다', () => {
    const g = life(2);
    useGame.getState().setGame(g);
    mount(<LiteSeqHost />);
    expect($('[data-trait-pick]')).toBeTruthy();
    expect(useGame.getState().speed).toBe(0);
    expect($$('.exp-trait-card')).toHaveLength(3);
    expect($$('.exp-trait-card[data-face="back"]')).toHaveLength(3);
    expect(($('[data-trait-go]') as HTMLButtonElement).disabled).toBe(true);
    tap($('.exp-trait-card'));
    expect($$('.exp-trait-card[data-face="front"]')).toHaveLength(3);
    // 펼치는 누름은 고르는 누름이 아니다
    expect($('.exp-trait-card[aria-pressed="true"]')).toBeNull();
    const names = $$('.exp-trait-title').map((x) => x.textContent);
    expect(names).toEqual(g.run.traitOffer!.map((id) => liteTraitById[id].name));
    expect(names[2]).toBe('평범한 다로미');
    tap($$('.exp-trait-card')[0]);
    expect($$('.exp-trait-card')[0].getAttribute('aria-pressed')).toBe('true');
    expect(useGame.getState().g.run.traitId).toBeUndefined(); // 아직 확인 전
    tap($$('.exp-trait-card')[1]);
    expect($$('.exp-trait-card[aria-pressed="true"]')).toHaveLength(1);
    tap($('[data-trait-go]'));
    expect(useGame.getState().g.run.traitId).toBe(g.run.traitOffer![1]);
    expect($('[data-trait-pick]')).toBeNull();
    expect(useGame.getState().speed).toBe(1);
  });
  it('화면 글에 가운데점과 괄호가 없다', () => {
    useGame.getState().setGame(life(2));
    mount(<LiteSeqHost />);
    tap($('.exp-trait-card'));
    expect($('[data-trait-pick]')!.textContent).not.toMatch(/[·()]/);
    expect($('[data-trait-pick]')!.textContent).toContain('이번 생의 사정');
  });
  it('「다시, 어느 날」이 끝날 때까지는 내밀지 않는다', () => {
    holdTraitDeck(); // 새 생이 막 열렸다(dev.ts rebirthOverride)
    useGame.getState().setGame(life(2));
    mount(<LiteSeqHost />);
    expect($('[data-trait-pick]')).toBeNull();
    act(() => rebirthSeq());
    expect(useLite.getState().seq?.id).toBe('reborn');
    expect($('[data-trait-pick]')).toBeNull();
    act(() => endSeq());
    expect($('[data-trait-pick]')).toBeTruthy();
    expect(useGame.getState().speed).toBe(0);
  });
  it('고르기 전에 껐다 켜면 바로 뜬다. 파산한 생에는 뜨지 않는다', () => {
    const g = life(2);
    useGame.getState().setGame(clone(g));
    mount(<LiteSeqHost />);
    expect($('[data-trait-pick]')).toBeTruthy();
    const over = clone(g);
    over.run.over = true;
    act(() => useGame.getState().setGame(over));
    expect($('[data-trait-pick]')).toBeNull();
  });
});

describe('대출 탭 맨 위 한 줄', () => {
  it('고른 카드의 이름이 적힌다. 누르면 그 카드의 두 줄을 다시 읽는다', () => {
    useGame.getState().setGame(withTrait('broken_phone'));
    mount(<LiteLoan />);
    expect($('[data-loan-trait]')!.textContent).toBe('이번 생: 고장 난 폰');
    tap($('[data-loan-trait]'));
    expect($('[data-loan-msg]')!.textContent).toBe(`${liteTraitById.broken_phone.perk}. ${liteTraitById.broken_phone.flaw}.`);
  });
  it('카드가 없는 생(첫 생, 고르기 전)에는 줄이 없다', () => {
    useGame.getState().setGame(life(1));
    mount(<LiteLoan />);
    expect($('[data-loan-trait]')).toBeNull();
    act(() => useGame.getState().setGame(life(2)));
    expect($('[data-loan-trait]')).toBeNull();
  });
  it('라면 끊기: 오소리 칸은 한도를 다 썼다', () => {
    useGame.getState().setGame(withTrait('no_ramen'));
    mount(<LiteLoan />);
    expect(($('[data-borrow="shark1"]') as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('잠긴 단추의 이유 (vm/trade.ts)', () => {
  it('고장 난 폰: 50배 아래 눈금은 잠기고 이유는 카드의 한 줄이다. 100배, 200배는 확인서 한 장이 남은 칸이다', () => {
    const g = withTrait('broken_phone');
    const r = levRuler(g);
    for (const nt of r.filter((x) => x.lev <= 50)) expect(nt).toMatchObject({ locked: true, seal: false, lockText: '폰이 고장 나서 안 눌려요.' });
    for (const nt of r.filter((x) => x.lev >= 100)) expect(nt).toMatchObject({ locked: true, seal: true });
    expect(orderPreview(g, 'FLY', 1, 10, 25).reason).toBe('폰이 고장 나서 안 눌려요.');
    const w = withTrait('broken_phone', { waiver: true });
    expect(levRuler(w).filter((x) => !x.locked).map((x) => x.lev)).toEqual([100, 200]);
    expect(orderPreview(w, 'FLY', 1, 100, 25).reason).toBeNull();
  });
  it('고장 난 폰: 100배 주문의 미리 보기에 수수료가 없다(무료 거래를 다 쓴 뒤에도)', () => {
    const g = withTrait('broken_phone', { paid: true, waiver: true });
    expect(feeEventLeft(g.run)).toBe(0);
    expect(orderPreview(g, 'FLY', 1, 100, 25).fee).toBe(0);
    expect(orderPreview(withTrait('plain', { paid: true, waiver: true }), 'FLY', 1, 100, 25).fee).toBeGreaterThan(0);
  });
  it('외길 인생: 다른 종목의 주문은 이유와 함께 막힌다. 날다람쥐코인은 수수료가 없다', () => {
    const g = withTrait('fly_only', { paid: true });
    expect(orderPreview(g, 'DTC', 1, 10, 25).reason).toBe('이번 생은 날다람쥐코인만.');
    const fly = orderPreview(g, 'FLY', 1, 10, 25);
    expect(fly.reason).toBeNull();
    expect(fly.fee).toBe(0);
  });
  it('평범한 생의 눈금과 미리 보기는 그대로다', () => {
    const g = withTrait('plain'), base = life(2);
    expect(levRuler(g)).toEqual(levRuler(base));
    expect(orderPreview(g, 'DTC', 1, 10, 25)).toEqual(orderPreview(base, 'DTC', 1, 10, 25));
  });
});

describe('든 판의 숫자: 화면과 엔진이 같다', () => {
  const openFly = (g: GameState, lev = 200) => expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev, margin: 10_000 }).ok).toBe(true);
  const to = (g: GameState, k: number) => tickN(g, 1, { FLY: g.run.refPrice.FLY * k });
  it('단타 중독: 20초 안에는 지금 닫으면 돌아오는 돈에 수수료가 없다. 닫은 판의 셈도 같다', () => {
    const g = withTrait('scalper', { paid: true, waiver: true });
    openFly(g);
    to(g, 1.001);
    const v = positionView(g, 'FLY')!;
    expect(v.back).toBe(10_000 + 2_000 + 200); // 증거금 + 손익 + 돌려받는 들어갈 때 수수료
    expect(marketTabs(g).find((t) => t.id === 'FLY')!.posNet).toBe(2_000);
    const before = clone(g);
    expect(A(g, { type: 'close', market: 'FLY' }).ok).toBe(true);
    const m = closedMath(g.run, before.run.positions.FLY);
    expect(m).toMatchObject({ kind: 'close', pnl: 2_000, fees: 0, move: 2_000 });
    expect(m.pnl).toBe(g.run.recentFinishes!.FLY.pnl);
  });
  it('단타 중독: 20초가 지나면 평소의 셈이다', () => {
    const g = withTrait('scalper', { paid: true, waiver: true });
    openFly(g);
    tickN(g, 21);
    const before = clone(g);
    expect(positionView(g, 'FLY')!.back).toBe(10_000 - 200);
    expect(A(g, { type: 'close', market: 'FLY' }).ok).toBe(true);
    expect(closedMath(g.run, before.run.positions.FLY)).toMatchObject({ pnl: -400, fees: 400 });
  });
  it('야수의 심장: 위험을 넘긴 판은 닫은 판의 셈에도 나올 때 수수료가 없다. 걸어 둔 출구의 셈도 같다', () => {
    const g = withTrait('beast_heart', { paid: true, waiver: true });
    openFly(g);
    to(g, 0.9971);
    to(g, 1);
    const p = g.run.positions.FLY;
    expect(ctxOfPosition(g.run, p)).toMatchObject({ feeOut: 0, feeOutSl: 0 });
    const before = clone(g);
    expect(A(g, { type: 'close', market: 'FLY' }).ok).toBe(true);
    expect(closedMath(g.run, before.run.positions.FLY)).toMatchObject({ pnl: -200, fees: 200 });
    // 안 넘긴 판은 평소대로
    openFly(g);
    expect(ctxOfPosition(g.run, g.run.positions.FLY).feeOut).toBe(Math.ceil(2_000_000 * 0.0001 * exitFeeMul(g.run) - 1e-9));
  });
});

describe('무료 거래가 끝났다는 문자 (watch.ts)', () => {
  const lastOfTen = (id: string) => {
    const g = withTrait(id, { waiver: true });
    g.run.stats.freeTradesUsed = 9;
    useGame.getState().setGame(g);
    startWatch();
    const lev = id === 'broken_phone' ? 100 : 10;
    act(() => { expect(useGame.getState().act({ type: 'open', market: 'FLY', dir: 1, lev, margin: 10_000 }).ok).toBe(true); });
    act(() => { expect(useGame.getState().act({ type: 'close', market: 'FLY' }).ok).toBe(true); });
    act(() => { vi.advanceTimersByTime(1_000); });
    return useProto.getState().scenes.find((sc) => sc.id === 'feeEventEnd');
  };
  it('어느 판이든 수수료가 없는 생(고장 난 폰, 외길 인생)에는 오지 않는다', () => {
    expect(lastOfTen('broken_phone')).toBeUndefined();
    expect(feeEventLeft(useGame.getState().g.run)).toBe(0);
  });
  it('뜯긴 안전벨트: 반값이 된 수수료율을 적는다', () => {
    const sc = lastOfTen('no_seatbelt');
    expect(sc).toBeDefined();
    expect(sc!.lines.map((l) => l.text).join(' ')).toContain('0.005%');
  });
});

describe('주문 화면의 잠긴 단추 (Trade.tsx)', () => {
  /** 종목이 다 열린 기기에서 주문 화면을 띄운다 */
  const show = (g: GameState, market = 'FLY') => {
    setGuideOff(true);
    useLiteUnlock.setState({ trades: 99, queue: [] });
    useGame.getState().setGame(g);
    useUI.getState().setTrade({ market, lev: 10, sl: null, tp: null, slK: null, tpK: null });
    mount(<ProtoTrade />);
  };
  const feedback = () => $('.lt-feedback')?.textContent ?? '';

  it('고장 난 폰: 확인서를 안 찍은 생이면 100배의 확인서를 내민다. 찍으면 100배가 골라진다', () => {
    show(withTrait('broken_phone'));
    expect($('.lt-consent')!.textContent).toContain('100배 위험 고지');
    tap($$('.lt-consent button').find((b) => b.textContent === '발도장 찍기'));
    expect(useGame.getState().g.run.futures.waiver).toBeTruthy();
    expect(useUI.getState().trade.lev).toBe(100);
    expect($('.pt-ruler [data-lev="100"]')!.getAttribute('aria-checked')).toBe('true');
    expect(($('.lt-submit') as HTMLButtonElement).disabled).toBe(false);
  });
  it('고장 난 폰: 50배 아래 눈금은 잠겨 있고, 누르면 카드의 한 줄을 말한다', () => {
    show(withTrait('broken_phone', { waiver: true }));
    expect(useUI.getState().trade.lev).toBe(100); // 잠긴 눈금에 있던 배율은 열린 가장 낮은 눈금으로
    for (const lev of [1, 2, 5, 10, 25, 50]) expect($('.pt-ruler [data-lev="' + lev + '"]')!.className).toContain('locked');
    tap($('.pt-ruler [data-lev="10"]'));
    expect(useUI.getState().trade.lev).toBe(100);
    expect(feedback()).toBe('폰이 고장 나서 안 눌려요.');
  });
  it('고장 난 폰: 무료 거래를 다 쓴 뒤에도 수수료 칸은 무료다', () => {
    show(withTrait('broken_phone', { waiver: true, paid: true }));
    expect($('[data-fee-free="trait"]')!.textContent).toBe('수수료 무료');
  });
  it('평범한 생: 무료 거래를 다 쓰면 수수료 칸에 수수료가 적힌다', () => {
    show(withTrait('plain', { paid: true }));
    expect($('[data-fee-free]')).toBeNull();
    expect($('.lt-fee')!.textContent).toMatch(/^수수료 [0-9,]+ 도토리$/);
    expect($('[data-trait-lock]')).toBeNull();
  });
  it('뜯긴 안전벨트: 출구 칸은 없음으로 잠겨 있고, 눌러도 펼쳐지지 않는다', () => {
    show(withTrait('no_seatbelt'));
    act(() => useUI.getState().setTrade({ tp: 100, sl: -50 })); // 지난 생에 골라 둔 출구가 남아 있어도
    const d = $('details.lt-stops') as HTMLDetailsElement;
    expect(d.getAttribute('data-trait-lock')).toBe('stops');
    expect(d.querySelector('summary')!.textContent).toBe('익절 없음 손절 없음');
    expect(d.querySelector('.lt-setting')).toBeNull(); // 고를 칸이 없다
    tap(d.querySelector('summary'));
    expect(d.querySelector('.lt-setting')).toBeNull();
    expect(feedback()).toBe('안전벨트가 뜯겨 있어요.');
    tap($('.lt-submit'));
    expect(useGame.getState().g.run.positions.FLY).toMatchObject({ slRoe: null, tpRoe: null });
  });
  it('외길 인생: 다른 종목은 잠긴 칩이고, 누르면 카드의 한 줄이 뜬다. 고른 종목이 잠겼으면 날다람쥐코인으로 돌아온다', () => {
    show(withTrait('fly_only'), 'DTC');
    expect(useUI.getState().trade.market).toBe('FLY');
    for (const id of ['DTC', 'BTH', 'MDT', 'SMS', 'JQQ']) expect($('[data-locked="' + id + '"]'), id).toBeTruthy();
    expect($('[data-locked="FLY"]')).toBeNull();
    tap($('[data-locked="DTC"]'));
    expect(useProto.getState().toast).toContain('이번 생은 날다람쥐코인만.');
  });
  it('야수의 심장: 든 판의 반 익절, 물타기 단추는 흐리고, 누르면 카드의 한 줄을 말한다', () => {
    const g = withTrait('beast_heart', { waiver: true });
    g.run.skill = { R: 1, A1: 1, B3b: 1 };
    kitOn(g); // 반 익절, 물타기는 완납 선물(U-90)
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
    tickN(g, 1, { FLY: g.run.refPrice.FLY * 1.01 });
    show(g);
    expect($('[data-half]')!.getAttribute('data-trait-lock')).toBe('half');
    expect($('[data-water]')!.getAttribute('data-trait-lock')).toBe('water');
    const margin = useGame.getState().g.run.positions.FLY.margin0;
    tap($('[data-half]'));
    expect(feedback()).toBe('야수는 반만 먹지 않아요.');
    tap($('[data-water]'));
    expect(feedback()).toBe('야수는 물을 타지 않아요.');
    expect(useGame.getState().g.run.positions.FLY.margin0).toBe(margin);
  });
  it('평범한 생: 같은 나무면 반 익절, 물타기 단추가 그대로다', () => {
    const g = withTrait('plain', { waiver: true });
    g.run.skill = { R: 1, A1: 1, B3b: 1 };
    kitOn(g); // 반 익절, 물타기는 완납 선물(U-90)
    expect(A(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000 }).ok).toBe(true);
    tickN(g, 1, { FLY: g.run.refPrice.FLY * 1.01 });
    show(g);
    expect($('[data-half]')!.getAttribute('data-trait-lock')).toBeNull();
    expect(($('[data-half]') as HTMLButtonElement).disabled).toBe(false);
    expect($('[data-water]')!.getAttribute('data-trait-lock')).toBeNull();
  });
});
