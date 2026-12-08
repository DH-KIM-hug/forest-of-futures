// U-39(회차 2) 시제품 쪽: 장부의 고정금리 줄 · 정산 알림 · 새 대사 · 첫 추심원 60초 · 정산 때 낼 돈이 포지션에 묶이는가.
import { describe, expect, it } from 'vitest';
import { A, fresh } from '../engine/helpers';
import { ledgerRows, interestCut } from '../../src/ui/proto/ledger';
import { settleRemark } from '../../src/ui/proto/react';
import { STORY, WHO_NAME, PLACE } from '../../src/ui/proto/text';
import { FIRST_VISIT_SEC, firstVisitSec, fixedInterestNow, interestAfterHike, interestNow, claim } from '../../src/ui/proto/model';
import { lenderById } from '../../src/engine/data';
import { villageEventNotice } from '../../src/ui/proto/watch';

describe('마을 사건 속보와 장면', () => {
  it.each([0, 1])('남은 빚이 %i이면 금리 인상 표시를 현재 빚으로 결정한다', debt => {
    const g = fresh();
    g.run.debts.shark1.principal = debt;
    g.run.debts.shark1.inherited = 0;
    const hike = villageEventNotice(g, { id: 'event:rate_hike', text: '금리 인상' });
    if (debt) expect(hike).toMatchObject({ requiresDebt: true, lines: expect.arrayContaining([{ who: 'news', text: '금리 인상' }]) });
    else expect(hike).toBeNull();
    expect(villageEventNotice(g, { id: 'event:subsidy', text: '지원금' })).toBe('[도토리일보 속보] 지원금');
  });
});

describe('오소리 장부: 금리 상한이 붙은 코인 빚은 고정금리 (U-39 ⑥)', () => {
  // 기본 판(createGame)의 처음 빚은 금리 상한 0.5%(balance.json start.inheritedRateCap)라 오소리 금리 0.8% 보다 낮다: 도감 덤처럼 상한이 깎인 코인 빚과 같은 길이다
  const borrowed = () => { const g = fresh(); A(g, { type: 'borrow', lender: 'shark1' }); A(g, { type: 'borrow', lender: 'shark1' }); return g; };
  it('금리 2배 중에도 코인 빚 줄의 이자는 1,500, 빌린 돈 줄만 두 배', () => {
    const g = borrowed();
    g.run.effects.push({ id: 'rate_hike', type: 'rateMultiplier', multiplier: 2, remaining: 2 });
    const rows = Object.fromEntries(ledgerRows(g).map((r) => [r.key, r]));
    expect(rows.mom).toMatchObject({ interest: 1500, fixed: true });
    expect(rows.first).toMatchObject({ interest: 3200, fixed: false }); // 빌린 20만 × 0.8% × 2
    expect(ledgerRows(g).reduce((a, r) => a + r.interest, 0)).toBe(interestNow(g));
    // 코인 빚 5만을 갚으면 이자는 250 준다(금리 인상과 상관없이)
    g.run.debts.shark1.principal = 300000;
    expect(interestCut(g, 50000)).toBe(250);
  });
  it('금리 인상 장면에 넣는 숫자: 3,100 → 4,700, 그대로인 몫 1,500', () => {
    const g = borrowed();
    expect(interestNow(g)).toBe(3100); // 고정 1,500 + 빌린 20만 × 0.8%
    expect(fixedInterestNow(g)).toBe(1500);
    expect(interestAfterHike(g, 2)).toBe(4700);
    const lines = STORY.rateHike({ text: '속보', from: 3100, to: 4700, times: 3, fixed: 1500 });
    expect(lines[1].text).toContain('3,100 그대로 준비하세요. 그다음 3번은 4,700'); // U-46. 효과 정산 수는 events.json rate_hike 의 3
    // 그대로인 몫은 코인 빚이다(U-74: 엄마 이야기는 없다)
    expect(lines[2].text).toBe('코인 빚은 그대로예요. 처음부터 금리를 정해 둔 거라서요.');
    for (const l of lines) expect(l.text).not.toMatch(/엄마|어머님/);
    expect(STORY.rateHike({ text: '속보', from: 2000, to: 4000, times: 2, fixed: 0 })).toHaveLength(2); // U-44: 월급 농담은 뺐다. 코인 빚을 다 갚은 뒤에는 그 줄이 없다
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

describe('새 대사 (U-39)', () => {
  it('빚 0: 추심원이 장부를 덮고, 계속 살면 FRX 의 쿠폰 문자가 온다', () => {
    const c = STORY.clear();
    expect(c.map((l) => l.who)).toEqual(['note', 'collector', 'hero']);
    expect(c[1].text).toBe('완납입니다.');
    const h = STORY.act2Hook();
    expect(h.map((l) => l.who)).toEqual(['sms', 'hero']);
    expect(h[0].text).toContain('200배 무료 체험 쿠폰');
  });
  it('연체 장면: 돈이 거래에 묶여 있었으면 그렇다고 말하고, 생활비를 캐피탈이 대신 냈으면 영수증 한 장', () => {
    const base = { interest: 14500, nth: 1 };
    expect(STORY.overdue(base)).toHaveLength(3);
    const locked = STORY.overdue({ ...base, locked: 96583 });
    expect(locked[1].text).toBe('96,583은 거래에 걸려 있잖아요. 그건 못 받아요.');
    expect(STORY.overdue({ ...base, locked: 3000 })).toHaveLength(3); // 묶인 돈이 이자보다 작으면 그 줄이 없다
    expect(STORY.overdue({ ...base, locked: 168209 })[1].text).toContain('168,209는 거래에'); // 조사
    const living = STORY.overdue({ ...base, livingCapital: 1000 });
    expect(living.filter((l) => l.who === 'note').map((l) => l.text)).toEqual(['영수증: 미납 생활비 1,000, 숲속 캐피탈에 갚을 돈.']);
    for (const l of locked) expect(l.who).toBe('collector');
  });
  it('숲속 캐피탈: 너구리가 1분마다 빠지는 돈과 다음 소개를 말한다. 지도와 데이터의 이름이 같다', () => {
    const t = STORY.capitalIntro({ amount: 50000, ratePct: 2 }).map((l) => l.text).join(' ');
    expect(t).toContain('1분마다 1,000씩 빠져요');
    expect(t).toContain('소개해 드려요'); // U-65: 밀리면 까마귀를 소개한다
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
  it('첫 상환, 장부의 고비, 완납 장면에 엄마의 뒷이야기를 암시하는 줄이 없다', () => {
    const all = [
      ...STORY.repay(),
      ...['firstCleared', 'mom20', 'mom10', 'momCleared'].flatMap((b) => STORY.ledger(b, { otherDebt: 50000, momLeft: 100000 })),
    ].map((l) => l.text).join(' ');
    expect(all).not.toMatch(/빈 못|액자|서까래|차용증|먹으로|다시 30만|뒤집힌|눈이 참|내가 그린|어머님도/);
  });
  it('완납은 붉은 도장과 대부의 한마디. 다른 데 빚이 남았으면 그 말로 끝난다', () => {
    expect(STORY.ledger('momCleared', { otherDebt: 0 }).map((l) => l.text)).toEqual(['장부 마지막 줄에 붉은 도장. 「완납」.', '날다람쥐코인 사신 날부터 오늘까지, 다 끝났어요.', '이 종이, 액자에 넣을 거예요.']);
    expect(STORY.ledger('momCleared', { otherDebt: 50000 }).map((l) => l.text).at(-1)).toBe('다른 데 갚을 돈이 50,000이 남았다.');
  });
  it('코인 빚 20만, 10만 고비는 남은 돈만 말한다', () => {
    expect(STORY.ledger('mom20', { otherDebt: 0, momLeft: 100000 }).map((l) => l.text)).toEqual(['코인 빚 100,000이 남았어요. 반 토막보다는 작네요.']);
    expect(STORY.ledger('mom10', { otherDebt: 0, momLeft: 90000 }).map((l) => l.text)).toEqual(['코인 빚이 십만 밑이에요. 이러다 진짜 갚겠어요.']);
  });
});
