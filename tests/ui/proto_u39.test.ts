// U-39(회차 2) 시제품 쪽: 장부의 고정금리 줄 · 정산 알림 · 새 대사 · 첫 추심원 60초 · 정산 때 낼 돈이 포지션에 묶이는가.
import { afterEach, describe, expect, it } from 'vitest';
import { A, fresh, settleOnce } from '../engine/helpers';
import { ledgerRows, interestCut } from '../../src/ui/proto/ledger';
import { settleRemark } from '../../src/ui/proto/react';
import { STORY, WHO_NAME, PLACE } from '../../src/ui/proto/text';
import { FIRST_VISIT_SEC, firstVisitSec, fixedInterestNow, interestAfterHike, interestNow, claim } from '../../src/ui/proto/model';
import { squeezeOf } from '../../src/ui/proto/tension';
import { balance, lenderById } from '../../src/engine/data';
import { villageEventNotice } from '../../src/ui/proto/watch';

afterEach(() => { delete (balance as { act1?: unknown }).act1; });

describe('마을 사건 속보와 장면', () => {
  it.each([0, 1])('남은 빚이 %i이면 금리 인상 표시를 현재 빚으로 결정한다', debt => {
    const g = fresh();
    g.run.debts.shark1.principal = 0;
    g.run.debts.shark1.inherited = 0;
    g.run.friends.raccoon.debt = debt;
    const hike = villageEventNotice(g, { id: 'event:rate_hike', text: '금리 인상' });
    if (debt) expect(hike).toMatchObject({ requiresDebt: true, lines: expect.arrayContaining([{ who: 'news', text: '금리 인상' }]) });
    else expect(hike).toBeNull();
    expect(villageEventNotice(g, { id: 'event:subsidy', text: '지원금' })).toBe('[도토리일보 속보] 지원금');
  });
});

describe('오소리 장부: 엄마 빚은 고정금리 (U-39 ⑥)', () => {
  const borrowed = () => { const g = fresh(); A(g, { type: 'borrow', lender: 'shark1' }); A(g, { type: 'borrow', lender: 'shark1' }); return g; };
  it('금리 2배 중에도 엄마 빚 줄의 이자는 1,500, 빌린 돈 줄만 두 배', () => {
    const g = borrowed();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    const rows = Object.fromEntries(ledgerRows(g).map((r) => [r.key, r]));
    expect(rows.mom).toMatchObject({ interest: 1500, fixed: true });
    expect(rows.first).toMatchObject({ interest: 2600, fixed: false });
    expect(rows.repeat).toMatchObject({ interest: 4000, fixed: false });
    expect(ledgerRows(g).reduce((a, r) => a + r.interest, 0)).toBe(interestNow(g));
    // 엄마 빚 5만을 갚으면 이자는 250 준다(금리 인상과 상관없이)
    g.run.debts.shark1.tranches = []; g.run.debts.shark1.principal = 300000;
    expect(interestCut(g, 50000)).toBe(250);
  });
  it('금리 인상 장면에 넣는 숫자: 4,800 → 8,100, 그대로인 몫 1,500', () => {
    const g = borrowed();
    expect(interestNow(g)).toBe(4800);
    expect(fixedInterestNow(g)).toBe(1500);
    expect(interestAfterHike(g, 2)).toBe(8100);
    const lines = STORY.rateHike({ text: '속보', from: 4800, to: 8100, times: 6, fixed: 1500 });
    expect(lines[1].text).toContain('4,800 그대로 준비하세요. 그다음 6번은 8,100'); // U-46
    expect(lines[2].text).toBe('어머님 건 그대로예요. 처음부터 금리를 정해 둔 거라서요.');
    expect(STORY.rateHike({ text: '속보', from: 2000, to: 4000, times: 2, fixed: 0 })).toHaveLength(2); // U-44: 월급 농담은 뺐다. 엄마 빚을 다 갚은 뒤에는 그 줄이 없다
  });
  it('빌린 적 없이 밀려서 얹힌 돈은 그 이름으로 적힌다', () => {
    (balance as { act1?: unknown }).act1 = { friends: false };
    const g = fresh();
    settleOnce(g);
    const first = ledgerRows(g).find((r) => r.key === 'first')!;
    expect(first.label).toBe('밀려서 얹힌 돈');
    expect(first.left).toBe(1830);
    A(g, { type: 'borrow', lender: 'shark1' });
    expect(ledgerRows(g).find((r) => r.key === 'first')!.label).toBe('처음 빌린 돈');
  });
});

describe('첫 생의 첫 추심원은 60초 뒤 (U-39 ⑤)', () => {
  it('보통 속도 60초, 빠른 판(20초)은 그대로', () => {
    expect(FIRST_VISIT_SEC).toBe(60);
    expect(firstVisitSec(180)).toBe(60);
    expect(firstVisitSec(20)).toBe(20);
  });
});

describe('정산 알림: 들고 있는 포지션을 추심원이 흘끗 본다', () => {
  const c = { interest: 14500, other: 0, net: -6000, cashAfter: 80000, nextClaim: 15500, nextNet: -6000, overdue: false, posOpen: true, negStreak: 1, firstPositive: false };
  it('넣은 돈의 25% 넘게 움직인 이익, 손실은 숫자로, 작으면 전처럼(11-28 결정: 이자에 견주지 않는다)', () => {
    expect(settleRemark({ ...c, posPnl: 9000, posMargin: 30_000 })).toContain('걸어 두신 건 아직 +9,000이네요.');
    expect(settleRemark({ ...c, posPnl: -9000, posMargin: 30_000 })).toContain('걸어 두신 건 아직 −9,000이네요.');
    expect(settleRemark({ ...c, posPnl: -300, posMargin: 30_000 })).toContain('폰 보고 계세요.');
    expect(settleRemark({ ...c })).toContain('폰 보고 계세요.');
  });
  it('이자가 크든 작든 같은 %에서: 넣은 돈 30만에 +9,000(+3%)은 흘끗, 이자 1,000 에 넣은 돈 4,000 의 +1,000(+25%)은 숫자로', () => {
    expect(settleRemark({ ...c, posPnl: 9000, posMargin: 300_000 })).toContain('폰 보고 계세요.');
    expect(settleRemark({ ...c, interest: 1000, posPnl: 300, posMargin: 10_000 })).toContain('폰 보고 계세요.');
    expect(settleRemark({ ...c, interest: 1000, posPnl: 1000, posMargin: 4_000 })).toContain('걸어 두신 건 아직 +1,000이네요.');
  });
});

describe('정산 때 낼 돈이 포지션에 묶이는가', () => {
  it('회차 2 에서 겪은 일: 전부 걸면 손에 0, 알바가 캐 오는 9,335 로는 이자·생활비·일당 19,100 을 못 낸다', () => {
    const s = squeezeOf({ cash: 0, income: 9335, due: 19100, settleIn: 125, holding: false })!;
    expect(s).toMatchObject({ due: 19100, have: 9335, short: 9765 });
    expect(s.text).toBe('걸고 나면 손에 9,335. 정산에 낼 돈 19,100, 모자라면 연체');
    expect(squeezeOf({ cash: 0, income: 9335, due: 19100, settleIn: 42, holding: true })!.text).toBe('정산에 낼 돈 19,100, 손에 9,335. 청산해야 낼 수 있다');
  });
  it('낼 돈이 남으면 아무 말도 없다', () => {
    expect(squeezeOf({ cash: 50000, income: 9335, due: 19100, settleIn: 60, holding: false })).toBeNull();
    expect(squeezeOf({ cash: 9765, income: 9335, due: 19100, settleIn: 60, holding: true })).toBeNull();
  });
});

describe('새 대사 (U-39)', () => {
  it('빚 0: 오소리 대부의 두 줄과 지문, 그리고 계속하면 족제비의 할부', () => {
    const c = STORY.clear();
    expect(c.map((l) => l.who)).toEqual(['note', 'hero']); // 개정 대본 장면 34: 문간에 아무도 오지 않는다
    expect(c[1].text).toBe('오늘은 이 문, 내가 닫아도 되네.');
    const h = STORY.act2Hook();
    expect(h.map((l) => l.who)).toEqual(['note', 'weasel', 'hero']);
    expect(h[1].text).toContain('할부');
    expect(h[2]).toMatchObject({ who: 'hero', text: '…이제야 빚을 다 갚았는데, 첫 장부터 할부네.' });
  });
  it('연체 장면: 돈이 거래소에 묶여 있었으면 그렇다고 말하고, 생활비가 장부에 얹혔으면 그것도 말한다', () => {
    const base = { interest: 14500, nth: 1, tagged: false, seized: false, nothingLeft: false };
    expect(STORY.overdue(base)).toHaveLength(3);
    const locked = STORY.overdue({ ...base, locked: 96583 });
    expect(locked[1].text).toBe('96,583은 아직 거래에 걸려 있잖아요. 그건 지금 받을 수가 없어요.'); // 개정 대본 장면 23
    expect(STORY.overdue({ ...base, locked: 3000 })).toHaveLength(3); // 묶인 돈이 이자보다 작으면 그 줄이 없다
    expect(STORY.overdue({ ...base, locked: 168209 })[1].text).toContain('168,209는 아직'); // 조사
    const living = STORY.overdue({ ...base, living: 1000 });
    expect(living.some((l) => l.text === '못 받은 이자하고 생활비 1,000은 원금에 보탰습니다.')).toBe(true);
    for (const l of [...locked, ...living]) expect(l.who).toBe('collector');
  });
  it('숲속 캐피탈: 너구리가 자동이체와 압류 순서를 말한다. 지도와 데이터의 이름이 같다', () => {
    const t = STORY.capitalIntro({ amount: 50000, ratePct: 2 }).map((l) => l.text).join(' ');
    expect(t).toContain('자동이체');
    expect(t).toContain('담보를 압류');
    expect(PLACE.capital.name).toBe(lenderById.capital.name);
    expect(PLACE.capital.npc).toBe(lenderById.capital.npc);
    expect(PLACE.shark1.npc).toBe(lenderById.shark1.npc);
    expect(WHO_NAME.raccoon).toBe(lenderById.capital.npc);
  });
});

describe('엄마 이야기의 단서는 없다 (2026-12-08 사용자: 「엄마 이야기 단서 이런건 없애요 별로임」. U-39 ⑫ 철회)', () => {
  it('단서 장면도, 단서를 고르는 셈도 없다', async () => {
    expect(STORY).not.toHaveProperty('momClue');
    expect(await import('../../src/ui/proto/ledger')).not.toHaveProperty('momClueDue');
  });
  it('첫 대출, 첫 상환, 장부의 고비, 완납 장면에 엄마의 뒷이야기를 암시하는 줄이 없다', () => {
    const o = { lend: 100000, ratePct: 1.3, oldInterest: 1500, newInterest: 2800, debt: 400000 };
    const all = [
      ...STORY.office(o), ...STORY.office({ ...o, hadPhone: true }), ...STORY.repay(),
      ...['repeatCleared', 'firstCleared', 'mom20', 'mom10', 'momCleared'].flatMap((b) => STORY.ledger(b, { cut: 6000, otherDebt: 50000, momLeft: 100000 })),
    ].map((l) => l.text).join(' ');
    expect(all).not.toMatch(/빈 못|액자|서까래|차용증|먹으로|다시 30만|뒤집힌|눈이 참|내가 그린|어머님도/);
  });
  it('완납은 붉은 도장 한 줄이다. 다른 데 빚이 남았으면 그 말만 더한다', () => {
    expect(STORY.ledger('momCleared', { cut: 0, otherDebt: 0 }).map((l) => l.text)).toEqual(['장부 마지막 줄에 붉은 도장. 「완납」.']);
    expect(STORY.ledger('momCleared', { cut: 0, otherDebt: 50000 }).map((l) => l.text)).toEqual(['장부 마지막 줄에 붉은 도장. 「완납」.', '다른 데 갚을 돈이 50,000이 남았다.']);
  });
  it('엄마 빚 20만, 10만 고비는 남은 돈만 말한다', () => {
    for (const b of ['mom20', 'mom10']) expect(STORY.ledger(b, { cut: 0, otherDebt: 0, momLeft: 100000 }).map((l) => l.text)).toEqual(['남은 게 100,000이에요. 줄 하나 그어 둘게요.']);
  });
});
