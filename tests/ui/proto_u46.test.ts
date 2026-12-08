// 회차 6 (U-46): 말이 되는가 — 줄 · 숫자 · 때가 화면과 세상에 맞는지. 그리고 5b 의 남은 흠(떠오르는 숫자와 칸의 숫자, 전선이 발밑을 지나감).
import { describe, it, expect } from 'vitest';
import { STORY } from '../../src/ui/proto/text';
import { tradeReaction } from '../../src/ui/proto/react';
import { TIPS } from '../../src/ui/proto/guide';
import { eventById } from '../../src/engine/data';
import { A, fresh } from '../engine/helpers';

const ARGS = { tap: 2, claim: 5500, living: 1000, wage: 1600, wheel: 50000, lend: 100000, rate: 4, debt: 300000, lev: 10 };
const text = (ls: { text: string }[]) => ls.map((l) => l.text).join(' / ');

describe('말이 되는 줄 (U-46)', () => {
  it('다음 생: "처음 뵙네요오" 한 추심원이 "또" 바꿔 적었다고 하지 않는다', () => {
    expect(text(STORY.rebornSettle(8500))).not.toMatch(/또/);
  });
  it('오픈 기념 문자의 속마음은 아무도 안 한 말을 끌어오지 않는다', () => {
    const t = text(STORY.feeEventSms({ left: 19, reborn: false }));
    expect(t).not.toMatch(/사무소에서도 들었다/);
    expect(t).toContain('무료라는 글씨가 금액보다 크네.');
    expect(t).toContain('수수료 무료');
  });
  it('금리 인상은 예고 다음 정산이 끝난 뒤부터 붙는다: 속보와 추심원이 그렇게 말한다(엔진 decayEffects 의 차례)', () => {
    expect(eventById.rate_hike.text).toContain('다음 정산이 지나면');
    expect(eventById.rate_hike.text).not.toContain('다음 정산부터');
    expect(STORY.rateHike({ text: 'x', from: 14500, to: 24500, times: 2, fixed: 4500 })[1].text).toBe('이번엔 14,500 그대로 준비하세요. 그다음 2번은 24,500씩이에요.');
  });
  it('거래소는 폰의 앱: 연체 장면은 "앱 속에" 묶였다고 한다', () => {
    const t = text(STORY.overdue({ interest: 14500, nth: 1, locked: 100000 }));
    expect(t).toContain('100,000은 거래에 걸려 있잖아요');
    expect(t).not.toMatch(/거래소에/);
  });
  it('크게 딴 판에 추심원은 이자 단위로 말하지 않는다(U-67)', () => {
    const r = tradeReaction({ pnl: 22000, margin: 9000, lev: 10, liq: false, heldSec: 3, fundedBy: null, allIn: false }, { cashAfter: 50000, liqs: 0, winStreak: 0, lossStreak: 0, tinyStreak: 0, feesLife: 0, seen: {} });
    expect(r?.lines[0]).toBe('거신 돈의 두 배를 버셨네요. 종 칠 때 들를게요.'); // 넣은 돈 9,000 에 +22,000 = +244%
  });
  it('세 판째 본전: 서로 다른 종목이어도 맞는 말(수수료가 공짜였던 것만 말한다)', () => {
    const r = tradeReaction({ pnl: 0, margin: 9000, lev: 10, liq: false, heldSec: 3, fundedBy: null, allIn: false }, { cashAfter: 50000, liqs: 0, winStreak: 0, lossStreak: 0, tinyStreak: 3, feesLife: 0, seen: {} });
    expect(r?.lines[0]).toBe('세 번이나 사고파셨는데 본전이네요. 지금 수수료 안 받을 때라 다행이죠.');
  });
  it('튜토리얼 뒤 "이제부터 시세는" 줄은 실제 시세 · 연습 시세 둘 다에서 맞다', () => {
    expect(TIPS['goal.real'].text(ARGS)).toBe('이번엔 수금할 돈부터 빼 두자.');
  });
});

describe('대본 받아쓰기에서 찾은 것 (U-46)', () => {
  it('오소리 대부는 존댓말로 거절한다, 금리 인상은 숲 대부들이 올린다(조합은 라이트에 없다)', async () => {
    const { lenderById, eventById: ev } = await import('../../src/engine/data');
    const lines = (lenderById.shark1 as unknown as { lines: Record<string, string> }).lines;
    for (const t of Object.values(lines)) expect(t).toMatch(/요|다|까|죠/);
    expect(lines.refuseLimit).toBe('더는 못 드려요. 먼저 빌리신 것부터 좀 갚으셔야 돼요.');
    expect(ev.rate_hike.text.startsWith('숲 대부들이')).toBe(true); // 고침 F2: 라이트 글을 사건 글로 접었다
    expect(ev.rate_hike.text).not.toContain('숲속중앙조합'); // lite.json _docLoans: 숲속중앙조합은 라이트에 없다
  });
});
