// U-75: 본편 칸을 지운 뒤에도 바로 앞 빌드(커밋 2eb21be)로 되돌리면 하던 생이 그대로 열려야 한다.
// 그 빌드의 engine/save.ts valid() 는 run.friends 와 family.ledger 가 객체가 아니면 저장을 버리고 새 생으로 시작한다.
// 나머지 없어진 칸은 그 빌드의 fill() 이 기본값으로 채운다.
import { expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { pack, unpack } from '../../src/ui/proto/protoSave';

const isObj = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x);
const packed = () => {
  const g = createLiteGame({ seed: 3 });
  liteAfterLoan(g);
  return pack({ g, p: {}, trade: null, feed: { kind: 'sim', n: 0, mids: {} }, now: 1 });
};

it('저장에는 옛 빌드가 확인하는 칸(run.friends, family.ledger)이 객체로 있다', () => {
  const env = JSON.parse(packed());
  expect(isObj(env.g.run.friends)).toBe(true);
  expect(isObj(env.g.family.ledger)).toBe(true);
});

it('그 칸을 넣어도 지금 빌드는 저장을 그대로 읽는다', () => {
  const u = unpack(packed());
  expect(u.ok).toBe(true);
  if (u.ok) expect(u.env.g.run.debts.shark1.principal).toBe(400_000);
});
