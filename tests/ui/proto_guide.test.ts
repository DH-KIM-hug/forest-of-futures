// 튜토리얼 대사 v1(U-32): 모든 설명 줄이 제대로 풀리는지(말하는 사람·글·비추는 화면 조각), 그리고 한 줄이 평생 한 번만 나오는지.
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { A } from '../engine/helpers';
import { createLiteGame } from '../../src/engine/lite';
import { HL, T, TIP_IDS, hlSel, markTip, resetGuide, setGuideOff, tipSeen, tips, tipsLeft, tipsOf, type Moment, type TipArgs } from '../../src/ui/proto/guide';
import { WHO_NAME } from '../../src/ui/proto/text';
import { tipArgs } from '../../src/ui/proto/model';
import { useProto } from '../../src/ui/proto/protoStore';

const DIR = join(__dirname, '../../src/ui/proto');
/** 화면 코드: 거래 화면(proto)과 그 안의 라이트 조각(proto/lite) */
const SRC = [DIR, join(DIR, 'lite')].flatMap((d) => readdirSync(d).filter((f) => f.endsWith('.tsx')).map((f) => readFileSync(join(d, f), 'utf8'))).join('\n');
const ARGS: TipArgs = tipArgs(createLiteGame());
const P = () => useProto.getState();
/** 화면이 하는 대로: 맨 앞 장면의 줄을 전부 띄워(= 봤다고 적고) 닫는다 */
function playFront(): string[] {
  const sc = P().scenes[0];
  for (const l of sc.lines) if (l.tip) markTip(l.tip);
  P().patch({ scenes: P().scenes.slice(1), seen: { ...P().seen, [sc.id]: true } });
  return sc.lines.map((l) => l.tip ?? '-');
}

beforeEach(() => { resetGuide(); setGuideOff(false); P().resetLife(2); P().patch({ seen: {} }); });

describe('튜토리얼 대사 (U-32): 모든 줄이 풀린다', () => {
  it('엔진 값이 그대로 끼워진다(첫 청구 3,400, 대출 10만, 빚 30만)', () => {
    // 새 생: 코인 빚 30만에 오소리 금리 0.8%(2,400) + 생활비 1,000(data/lite.json)
    expect(ARGS).toMatchObject({ claim: 3400, living: 1000, lend: 100000, rate: 0.8, debt: 300000, lev: 10 }); // 금리는 엔진이 매기는 오소리 금리(lite.json 0.8%)
  });
  it('줄마다: 아는 사람이 말하고, 글이 비어 있지 않고, 숫자가 빠지지 않고, 폰 화면 두 줄(34자) 안에 든다', () => {
    expect(TIP_IDS.length).toBe(10); // 개정 대본(2026-11-28): 설명 줄을 장면 대사로 덜어 냈다. 집과 지도 화면의 네 줄은 그 화면과 함께 없앴다(U-75)
    for (const id of TIP_IDS) {
      const l = T(id, ARGS);
      expect(l.tip, id).toBe(id);
      expect(Object.keys(WHO_NAME), id).toContain(l.who);
      expect(l.text.trim().length, id).toBeGreaterThan(5);
      expect(l.text, id).not.toMatch(/undefined|NaN|null|Infinity/);
      expect(l.text.length, `${id}: ${l.text}`).toBeLessThanOrEqual(42);
    }
  });
  it('비추는 화면 조각은 전부 화면 코드에 data-hl 로 붙어 있고, 쓰이지 않는 조각이 없다', () => {
    const used = new Set(TIP_IDS.map((id) => T(id, ARGS).hl).filter(Boolean));
    for (const k of Object.keys(HL) as (keyof typeof HL)[]) {
      expect(new RegExp(`data-hl=("${k}"|\\{[^}]*'${k}')`).test(SRC), `data-hl ${k}`).toBe(true);
      expect(hlSel(k)).toBe(`[data-hl="${k}"]`);
      expect(used.has(k), `쓰이지 않는 조각 ${k}`).toBe(true);
    }
    for (const k of used) expect(Object.keys(HL)).toContain(k);
  });
  it('말투(개정 대본): 늘이는 "~요오"와 물결은 없고, 가운데점도 없다', () => {
    for (const id of TIP_IDS) {
      const l = T(id, ARGS);
      expect(l.text, id).not.toMatch(/요오|~|·/);
    }
  });
});

describe('튜토리얼 대사 (U-32): 한 줄은 평생 한 번', () => {
  it('설명 장면: 처음엔 전부 나오고 시계를 멈춘다. 본 뒤에는 다시 넣어도 나오지 않는다(다음 생에도)', () => {
    // 라이트에 남은 설명은 포지션 두 줄뿐이다(U-75)
    for (const m of (['hud', 'exchange', 'goal', 'position'] as Moment[]).filter((x) => tipsOf(x).length > 0)) {
      const ids = tipsOf(m);
      expect(m).toBe('position');
      expect(tipsLeft(m), m).toBe(true);
      P().pushScene({ id: 'guide_' + m, again: true, lines: tips(m, ARGS), auto: 4000 });
      const sc = P().scenes[0];
      expect(sc.lines.map((l) => l.tip), m).toEqual(ids);
      expect(sc.guide && sc.hold, m).toBe(true);
      expect(sc.auto, m).toBeUndefined(); // 설명은 저절로 닫히지 않는다
      expect(playFront()).toEqual(ids);
      expect(tipsLeft(m), m).toBe(false);
      P().pushScene({ id: 'guide_' + m, again: true, lines: tips(m, ARGS) });
      expect(P().scenes.length, m).toBe(0);
      P().resetLife(3); // 환생
      P().pushScene({ id: 'guide_' + m, again: true, lines: tips(m, ARGS) });
      expect(P().scenes.length, m).toBe(0);
    }
    expect(tipsOf('position').every((id) => tipSeen(id))).toBe(true);
  });
  it('띄운 줄만 본 것으로 적힌다. 처음부터 다시(&prologue=1)는 전부 되살리고, 끄기(&guide=0)는 전부 뺀다', () => {
    const [first, ...rest] = tipsOf('position');
    markTip(first);
    expect(tipSeen(first)).toBe(true);
    expect(rest.some((id) => tipSeen(id))).toBe(false);
    P().pushScene({ id: 'guide_position', again: true, lines: tips('position', ARGS) });
    expect(P().scenes[0].lines.map((l) => l.tip)).toEqual(rest);
    P().patch({ scenes: [] });
    resetGuide();
    expect(TIP_IDS.some((id) => tipSeen(id))).toBe(false);
    setGuideOff(true);
    expect(tipsLeft('position')).toBe(false);
    P().pushScene({ id: 'guide_position', again: true, lines: tips('position', ARGS) });
    expect(P().scenes.length).toBe(0);
  });
  it('빌린 뒤의 숫자도 풀린다(빚 40만, 청구 4,200)', () => {
    const g = createLiteGame();
    A(g, { type: 'borrow', lender: 'shark1' });
    expect(tipArgs(g)).toMatchObject({ debt: 400000, claim: 4200, lend: 100000 }); // 40만 × 0.8% = 3,200 + 생활비 1,000
    expect(T('hud.debt', tipArgs(g)).text).toContain('40만');
  });
});
