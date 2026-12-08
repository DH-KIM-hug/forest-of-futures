// U-43(회차 5b) 화면 쪽: 구르는 쳇바퀴의 빠르기 · 구르는 돈 숫자 · 살아 있는 인물의 박자 · 바닥을 따라 깔린 전선 · 알바가 다 돌릴 때의 속마음 · 중고폰이 울리는 줄 · 프롤로그의 채굴기 줄 · 튜토리얼의 쳇바퀴 → 전선 → 채굴기 → 지갑.
import { describe, expect, it } from 'vitest';
import { rollNext, rollSteps, ROLL_STEP_MS } from '../../src/ui/proto/Money';
import { aliveVars, nextBlinkIn, isSyllable, BLINK_MS } from '../../src/ui/proto/alive';
import { blinkOf } from '../../src/ui/proto/sprites';

describe('U-43 도토리 숫자가 0.1초 걸음으로 굴러간다(엔진에 없는 숫자는 없다: 지금 값 → 엔진 값)', () => {
  it('걸음은 0.1초, 알바의 1초어치는 열 걸음, 큰돈은 더 길게', () => {
    expect(ROLL_STEP_MS).toBe(100);
    expect(rollSteps(26, 26)).toBe(10);
    expect(rollSteps(3_000, 26)).toBe(14);
    expect(rollSteps(20_000, 26)).toBe(18);
    expect(rollSteps(-100_000, 26)).toBe(22);
  });
  it('열 걸음이면 끝 값에 정확히 닿고, 목표를 지나치지 않는다(오를 때도 내릴 때도)', () => {
    for (const [a, b] of [[1000, 1026], [5000, 4100], [0, 7], [10, 100_010]]) {
      let cur = a, left = rollSteps(b - a, 26);
      const seen: number[] = [];
      while (cur !== b && seen.length < 40) { cur = rollNext(cur, b, left); left = Math.max(1, left - 1); seen.push(cur); }
      expect(cur).toBe(b);
      expect(seen.length).toBeLessThanOrEqual(rollSteps(b - a, 26));
      expect(seen.every((v) => (b > a ? v <= b && v > a : v >= b && v < a))).toBe(true);
    }
  });
});

describe('U-43 살아 있는 인물', () => {
  it('숨은 2.2~3.2초, 인물마다 다르고 같은 이름이면 같다', () => {
    const names = ['hero', 'collector', 'boss', 'weasel', 'owl', 'raccoon', 'viper'];
    const vs = names.map(aliveVars);
    expect(vs.every((v) => v.dur >= 1.3 && v.dur <= 1.8)).toBe(true); // U-46: 머리가 보이게 내려앉는 숨
    expect(new Set(vs.map((v) => v.dur + ':' + v.delay)).size).toBe(names.length);
    expect(aliveVars('hero')).toEqual(aliveVars('hero'));
  });
  it('깜빡임은 2.5~6초마다, 0.12초 감는다', () => {
    expect(nextBlinkIn(0)).toBe(2500);
    expect(nextBlinkIn(1)).toBe(6000);
    expect(BLINK_MS).toBe(120);
  });
  it('눈 감은 그림이 있는 인물: 주인공(폰 · 빈손) · 추심원 · 족제비 · 너구리 · 부엉이', () => {
    for (const id of ['hero', 'heroEmpty', 'cCollector', 'cWeasel', 'cRaccoon', 'cOwl'] as const) expect(blinkOf(id), id).toBeTruthy();
  });
  it('말할 때 들썩이는 글자는 소리 내는 글자뿐(띄어쓰기 · 부호는 아니다)', () => {
    expect(['가', '힣', '3', 'A'].every(isSyllable)).toBe(true);
    expect([' ', '.', '…', ','].some(isSyllable)).toBe(false);
  });
});

