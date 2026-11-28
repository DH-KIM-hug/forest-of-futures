// U-72(사용자: 「날다람쥐 코인으로 익절하기. 나머진 추천대로. 이런거 있으면 다 고쳐」): 의뢰 글은 쉬운 말로 쓴다.
// 「익절에 닿기」처럼 뜻이 안 잡히는 말, 「·」, 이자를 목표나 단위로 쓰는 말이 없다. 두 배 의뢰의 한마디는 사례금으로 말한다.
import { describe, it, expect } from 'vitest';
import { QUESTS, GUST_QUEST } from '../../src/ui/proto/quests';

const ALL = [...QUESTS, GUST_QUEST];
const byId = (id: string) => QUESTS.find((q) => q.id === id)!;

describe('의뢰 글은 쉬운 말로 (U-72)', () => {
  it('날다람쥐 익절 의뢰: 「날다람쥐코인으로 익절하기」', () => {
    expect(byId('flytp').title).toBe('날다람쥐코인으로 익절하기');
  });
  it('「닿」 같은 뜻이 안 잡히는 말을 쓰지 않는다', () => {
    expect(ALL.filter((q) => /닿/.test(q.title + q.line))).toEqual([]);
  });
  it('가운뎃점(·)을 쓰지 않는다', () => {
    expect(ALL.filter((q) => /·/.test(q.title + q.line))).toEqual([]);
  });
  it('두 배 의뢰의 한마디는 사례금으로 말한다(이자로 말하지 않는다)', () => {
    expect(byId('double').line).toMatch(/사례금/);
    expect(byId('double').line).not.toMatch(/이자/);
  });
  it('청산 뒤 이익 의뢰: 「한 번 날리고 나서 다음 판에서 이익 내기」', () => {
    expect(byId('comeback').title).toBe('한 번 날리고 나서 다음 판에서 이익 내기');
  });
  it('손절 의뢰: 걸어 둔 손절로 닫힌 판 하나(판 결과는 가리지 않는다)', () => {
    expect(byId('sl').title).toBe('걸어 둔 손절에 걸린 판 하나');
  });
});
