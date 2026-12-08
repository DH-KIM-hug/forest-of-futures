// 게임은 라이트 하나다(U-75): 라이트에서 늘 같은 값이던 화면 상태(옛 튜토리얼, 첫 대출 전, 잠긴 탭)는 화면 상태에서 빠졌다.
// 저장에는 그 칸을 고정값으로 계속 적는다: 옛 빌드는 저장을 읽자마자 그 값으로 판을 깔기 때문에, 되돌렸을 때 하던 생이 그대로 열리려면 있어야 한다.
import { describe, expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { act } from '../../src/engine/actions';
import { LEGACY_KEPT, PROTO_KEEP, pack, unpack } from '../../src/ui/proto/protoSave';
import { currentGoal } from '../../src/ui/proto/model';
import { knownLenders } from '../../src/ui/proto/loanActs';

const game = () => { const g = createLiteGame({ seed: 7 }); liteAfterLoan(g); return g; };
const feed = { kind: 'sim' as const, n: 0, mids: {} };

describe('저장: 옛 빌드가 읽던 칸', () => {
  it('쓸 때: 옛 튜토리얼 끝, 첫 대출 받음, 탭 열림을 고정값으로 적는다', () => {
    const raw = pack({ g: game(), p: { seen: { a: true } }, trade: null, feed, now: 1 });
    const p = JSON.parse(raw).p;
    expect(p).toMatchObject({ tutorial: 'done', loanTaken: true, everUnlocked: { map: true, phone: true }, visited: { map: true, phone: true } });
    expect(p.seen).toEqual({ a: true });
    expect(LEGACY_KEPT).toMatchObject({ tutorial: 'done', loanTaken: true });
  });
  it('읽을 때: 그 칸은 화면 상태로 돌아오지 않는다(지금 빌드에는 그 칸이 없다)', () => {
    const raw = pack({ g: game(), p: { seen: { a: true }, closes: 3 }, trade: null, feed, now: 1 });
    const u = unpack(raw);
    expect(u.ok).toBe(true);
    if (!u.ok) return;
    expect(Object.keys(u.env.p).sort()).toEqual(['closes', 'frxBest', 'seen']);
    for (const k of Object.keys(LEGACY_KEPT)) expect(PROTO_KEEP as readonly string[]).not.toContain(k);
  });
  it('옛 저장(그 칸이 다른 값으로 적혀 있어도)을 읽으면 버린다', () => {
    const env = JSON.parse(pack({ g: game(), p: { closes: 1 }, trade: null, feed, now: 1 }));
    env.p = { ...env.p, tutorial: 'run', loanTaken: false, rankSeen: 4, sentAwayAt: 2 };
    const u = unpack(JSON.stringify(env));
    expect(u.ok && Object.keys(u.env.p).sort()).toEqual(['closes', 'frxBest']);
  });
});

describe('걸음 소리의 걸음(저장 칸 goalIdx)', () => {
  it('판이 깔리면 3, 첫 포지션을 열면 4, 오소리 원금을 처음 갚으면 5. 지난 걸음으로 돌아가지 않는다', () => {
    const g = game();
    expect(currentGoal(g, 0, false)).toBe(3);
    expect(currentGoal(g, 3, false)).toBe(3);
    expect(currentGoal(g, 3, true)).toBe(4);
    expect(act(g, { type: 'open', market: 'FLY', dir: 1, lev: 10, margin: 10_000, sl: null, tp: null }).ok).toBe(true);
    expect(currentGoal(g, 3, false)).toBe(4);
    expect(currentGoal(g, 4, true)).toBe(4);
    expect(act(g, { type: 'close', market: 'FLY' }).ok).toBe(true);
    expect(act(g, { type: 'stamp', lender: 'shark1', mult: 1 }).ok).toBe(true);
    expect(currentGoal(g, 4, true)).toBe(5);
    expect(currentGoal(g, 5, false)).toBe(5);
    // 포지션을 연 적이 없는데 먼저 갚았다: 갚은 걸음은 첫 포지션 걸음 뒤에 온다
    const h = game();
    expect(act(h, { type: 'stamp', lender: 'shark1', mult: 1 }).ok).toBe(true);
    expect(currentGoal(h, 3, false)).toBe(3);
    expect(currentGoal(h, 3, true)).toBe(5);
  });
});

describe('아는 돈줄', () => {
  it('오소리는 늘, 캐피탈은 문자나 소개 뒤, 까마귀는 소개 뒤에 문이 열렸을 때', () => {
    const g = game();
    expect(knownLenders(g, { capitalKnown: false, viperKnown: false })).toEqual(['shark1']);
    expect(knownLenders(g, { capitalKnown: true, viperKnown: false })).toEqual(['shark1', 'capital']);
    g.run.shark2Open = true;
    expect(knownLenders(g, { capitalKnown: true, viperKnown: true })).toEqual(['shark1', 'capital', 'shark2']);
  });
});
