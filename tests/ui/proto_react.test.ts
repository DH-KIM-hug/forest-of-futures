// U-38: 세상이 반응한다(react.ts), 오소리 장부(ledger.ts), 조사.
import { describe, expect, it } from 'vitest';
import { A } from '../engine/helpers';
import { createLiteGame } from '../../src/engine/lite';
import { tradeReaction, settleRemark, isTiny, type TradeCtx, type TradeEnd } from '../../src/ui/proto/react';
import { ledgerRows, ledgerBeat, interestCut, repaidOffice, STAMP_STEP } from '../../src/ui/proto/ledger';
import { STORY, WHO_NAME } from '../../src/ui/proto/text';
import { VOICES, voiceOf } from '../../src/ui/proto/babble';
import { clone } from '../../src/engine/game';
import { interestDue } from '../../src/engine/selectors';
import { josa } from '../../src/engine/util';

const T = (o: Partial<TradeEnd> = {}): TradeEnd => ({ pnl: 0, margin: 20000, lev: 10, liq: false, heldSec: 30, fundedBy: null, allIn: false, ...o });
const C = (o: Partial<TradeCtx> = {}): TradeCtx => ({ cashAfter: 50000, liqs: 0, winStreak: 0, lossStreak: 0, tinyStreak: 0, feesLife: 0, seen: {}, ...o });

describe('거래에 대한 반응 (tradeReaction)', () => {
  it('잔돈 손익에는 아무도 말하지 않는다(58도토리 잃었다고 추심원이 오지 않는다)', () => {
    expect(tradeReaction(T({ pnl: -58 }), C())).toBeNull();
    expect(tradeReaction(T({ pnl: +88 }), C())).toBeNull();
    expect(isTiny(-0.29)).toBe(true); // 넣은 돈 2만에 −58 = −0.29%
  });
  it('첫 이익, 첫 손실 대사는 넣은 돈의 10% 넘게 움직인 거래에만, 한 생에 한 번', () => {
    expect(tradeReaction(T({ pnl: 1990 }), C())).toBeNull(); // 9.95%
    const w = tradeReaction(T({ pnl: 2000 }), C())!;
    expect(w).toMatchObject({ key: 'firstWin', who: 'boss', scene: false, once: true });
    expect(tradeReaction(T({ pnl: 2000 }), C({ seen: { firstWin: true } }))).toBeNull();
    expect(tradeReaction(T({ pnl: -2000 }), C())!.key).toBe('firstLoss');
  });
  it('크게 따거나 잃으면 한마디 한다(U-67: 이자 단위로 말하지 않는다. 크기는 넣은 돈에 견준다: +100%, −50%)', () => {
    const w = tradeReaction(T({ pnl: 20000 }), C())!; // 넣은 돈 2만에 +2만 = +100%
    expect(w.who).toBe('collector'); // 개정 대본 장면 20: 추심원이 청구액만큼 따로 두라고 한다
    expect(w.lines[0]).toBe('거신 돈만큼 버셨네요. 종 칠 때 들를게요.'); // 돈의 크기가 아니라 넣은 돈의 몇 배(11-28 결정: 문턱이 ROE 다)
    expect(w.lines.join(' ')).not.toMatch(/이자/);
    // U-41: 이번 생 처음은 장면(한 번), 그 뒤로는 오소리 대부 · 추심원 · 족제비가 번갈아 한 줄(되풀이)
    expect(w).toMatchObject({ key: 'winClaim1', scene: true, once: true });
    const seen = { winClaim1: true };
    const again = [2, 3, 4].map((k) => tradeReaction(T({ pnl: 20000 }), C({ seen, bigWins: k }))!);
    expect(again.map((r) => r.who)).toEqual(['boss', 'collector', 'hero']);
    expect(again.every((r) => !r.scene && !r.once)).toBe(true);
    expect(again[0].lines[0]).toContain('사무소');
    expect(tradeReaction(T({ pnl: -16000 }), C())!).toMatchObject({ who: 'collector', key: 'lossClaim' }); // −80%
  });
  it('아주 크게 딴 날(+300% 넘게)은 오소리 대부가 장면으로 나온다(한 생에 한 번)', () => {
    const r = tradeReaction(T({ pnl: 60000 }), C())!;
    expect(r).toMatchObject({ key: 'bigWin', who: 'boss', scene: true });
    expect(r.lines).toEqual(['거신 돈의 세 배를 버셨네요. 그중에 얼마쯤 장부에서 지워 드릴까요?']);
    expect(tradeReaction(T({ pnl: 59_800 }), C())!.key).toBe('winClaim1'); // +299%
    expect(tradeReaction(T({ pnl: 60000 }), C({ seen: { bigWin: true } }))!.key).toBe('winClaim1');
  });
  it('청산: 전부 걸고 빈털터리 > 빌린 돈으로 > 세 번째 > 첫 청산 > 번갈아 한 줄', () => {
    expect(tradeReaction(T({ liq: true, allIn: true, pnl: -90000 }), C({ cashAfter: 0, liqs: 1 }))!).toMatchObject({ key: 'liqAllIn', scene: true, who: 'boss' });
    const f = tradeReaction(T({ liq: true, fundedBy: 'shark1', heldSec: 12, pnl: -30000 }), C({ liqs: 1 }))!;
    expect(f.key).toBe('liqFunded');
    expect(f.lines[0]).toContain('빌리고'); // 빌린 때와 건 때 사이(60초 안)를 짚는다
    expect(tradeReaction(T({ liq: true, pnl: -30000 }), C({ liqs: 3, seen: { liqFirst: true } }))!.key).toBe('liq3');
    expect(tradeReaction(T({ liq: true, pnl: -30000 }), C({ liqs: 1 }))!.key).toBe('liqFirst');
    const seen = { liqFirst: true, liq3: true, liqAllIn: true, liqFunded: true };
    expect(tradeReaction(T({ liq: true, pnl: -30000 }), C({ liqs: 4, seen }))!.key).toBe('liqB');
    expect(tradeReaction(T({ liq: true, pnl: -30000 }), C({ liqs: 5, seen }))!.key).toBe('liqA');
  });
  it('본전치기를 세 번 잇따라 하면 수수료를 짚는다', () => {
    const r = tradeReaction(T({ pnl: -90 }), C({ tinyStreak: 3, feesLife: 1234 }))!;
    expect(r.key).toBe('feeBleed');
    expect(r.lines[0]).toContain('1,234');
  });
  it('세 번 잇따라 따거나 잃으면 주인공 속마음', () => {
    expect(tradeReaction(T({ pnl: 1000 }), C({ winStreak: 3, seen: { firstWin: true } }))!.who).toBe('hero');
    expect(tradeReaction(T({ pnl: -1000 }), C({ lossStreak: 3, seen: { firstLoss: true } }))!.who).toBe('hero');
  });
});

describe('정산 한 줄 (settleRemark)', () => {
  const S = { interest: 14500, other: 0, net: -5800, cashAfter: 80000, nextClaim: 15500, nextNet: -5800, overdue: false, posOpen: false, negStreak: 1, firstPositive: false };
  it('추심원은 오소리 이자만 걷는다. 다른 곳 이자는 자동이체로 적는다', () => {
    expect(settleRemark(S)).toBe('추심원: 이자 14,500 받았어요. 이번 정산 −5,800');
    expect(settleRemark({ ...S, other: 5000 })).toContain('다른 곳 이자 5,000 자동이체');
    const none = settleRemark({ ...S, interest: 0, other: 5000, net: 18000 });
    expect(none).not.toContain('추심원');
    expect(none).toContain('[자동이체] 이자 5,000');
  });
  it('바닥이 가까우면 몇 번 남았는지 미리 말한다', () => {
    expect(settleRemark({ ...S, cashAfter: 12000 })).toContain('이 속도면 2번 뒤엔 밀려요');
    expect(settleRemark({ ...S, cashAfter: 3000 })).toContain('다음번엔 오늘만큼 못 내시겠는데요');
    expect(settleRemark({ ...S, overdue: true, short: 4000 })).toContain('다시 세 봐도 4,000 모자라요');
  });
  it('남기 시작한 정산 · 세 번째 적자 · 거래 중', () => {
    expect(settleRemark({ ...S, net: 900, nextNet: 900, firstPositive: true })).toContain('오늘은 내고도 남네요');
    expect(settleRemark({ ...S, negStreak: 3 })).toContain('이번이 세 번째예요');
    expect(settleRemark({ ...S, posOpen: true })).toContain('폰 보고 계세요');
  });
});

describe('오소리 장부 (ledger.ts)', () => {
  const afterTutorial = () => {
    const g = createLiteGame();
    A(g, { type: 'borrow', lender: 'shark1' });
    A(g, { type: 'borrow', lender: 'shark1' });
    g.run.cash = 600_000;
    return g;
  };
  it('줄 둘: 처음 빌린 돈과 코인 빚, 둘 다 오소리 금리 0.8%(U-65). 줄의 이자를 더하면 엔진의 이자다', () => {
    const g = afterTutorial();
    const rows = ledgerRows(g);
    expect(rows.map((r) => [r.key, r.ratePct, r.left, r.interest])).toEqual([['first', 0.8, 200000, 1600], ['mom', 0.8, 300000, 2400]]);
    expect(rows.reduce((a, r) => a + r.interest, 0)).toBe(interestDue(g, 'shark1'));
    expect(ledgerRows(createLiteGame()).map((r) => r.key)).toEqual(['mom']);
  });
  it('갚으면 처음 빌린 돈 줄부터 지워지고, 5만마다 금박 도장 하나', () => {
    const g = afterTutorial();
    expect(STAMP_STEP).toBe(50_000);
    for (let i = 0; i < 5; i++) A(g, { type: 'stamp', lender: 'shark1', mult: 1 });
    expect(repaidOffice(g)).toBe(50000);
    expect(ledgerRows(g)[0]).toMatchObject({ key: 'first', left: 150000, interest: 1200 });
    expect(interestCut(g, 100000)).toBe(800); // 처음 빌린 돈 줄 15만 가운데 10만 × 0.8%
  });
  it('장부의 이야기: 빌린 돈 다 갚음 → 코인 빚 20만 → 10만 → 완납', () => {
    const g = afterTutorial();
    const pay = (amount: number) => { const before = clone(g); for (let i = 0; i < amount / 10000; i++) A(g, { type: 'stamp', lender: 'shark1', mult: 1 }); return ledgerBeat(before, g); };
    expect(pay(50000)).toBeNull();
    expect(pay(50000)).toBeNull();
    expect(pay(100000)).toBe('firstCleared');
    expect(pay(50000)).toBeNull();
    expect(pay(50000)).toBe('mom20');
    expect(pay(100000)).toBe('mom10');
    expect(pay(100000)).toBe('momCleared');
    for (const b of ['firstCleared', 'mom20', 'mom10', 'momCleared']) expect(STORY.ledger(b, { otherDebt: 0 }).length).toBeGreaterThanOrEqual(1); // 고비마다 한 줄 넘게(엄마 이야기의 단서는 없앴다, 2026-12-08)
    expect(STORY.ledger('momCleared', { otherDebt: 50000 }).at(-1)!.who).toBe('hero');
  });
});

describe('새 인물과 규칙', () => {
  it('너구리·독사·부엉이는 저마다 목소리가 있다(U-37). 속보는 소리가 없다', () => {
    for (const w of ['raccoon', 'viper', 'owl'] as const) { expect(WHO_NAME[w]).toBeTruthy(); expect(voiceOf(w)).toBe(VOICES[w]); }
    expect(VOICES.viper.rate).toBeLessThan(VOICES.boss.rate);
    expect(voiceOf('news')).toBeNull();
  });
  it('새 장면의 줄은 전부 아는 사람이 말하고, 숫자가 들어간다', () => {
    const all = [
      ...STORY.overdue({ interest: 14500, nth: 1 }),
      ...STORY.rateHike({ text: '금리 인상', from: 14500, to: 29000, times: 2 }), ...STORY.capitalIntro({ amount: 50000, ratePct: 2 }),
      ...STORY.viperOffer({ unit: 200000, got: 120000, ratePct: 8 }), ...STORY.owlRefuse(), ...STORY.marginCall({ name: '도토코인', dir: 1, lev: 50, broke: false }),
    ];
    for (const l of all) { expect(Object.keys(WHO_NAME)).toContain(l.who); expect(l.text.length).toBeGreaterThan(3); }
    expect(STORY.viperOffer({ unit: 200000, got: 120000, ratePct: 8 }).slice(0, 3).map((l) => l.text).join(' ')).toBe('까악. 세 봐. 손에 쥐는 건 12만이야. 여기엔 20만이라고 적혔는데요. 반짝이 수수료 8만 먼저 떼. 이자는 1분마다 8%.');
    expect(STORY.rateHike({ text: 'x', from: 14500, to: 29000, times: 2 })[1].text).toContain('이번엔 14,500 그대로 준비하세요. 그다음 2번은 29,000') // U-46: 사건은 예고 다음 정산이 끝난 뒤부터;
  });
  it('조사: 받침에 맞게 붙인다', () => {
    expect(josa('보조 쳇바퀴', '이', '가')).toBe('보조 쳇바퀴가');
    expect(josa('지갑', '이', '가')).toBe('지갑이');
    expect(josa('30,000', '이', '가')).toBe('30,000이');
    expect(josa('944,932', '이', '가')).toBe('944,932가');
  });
});
