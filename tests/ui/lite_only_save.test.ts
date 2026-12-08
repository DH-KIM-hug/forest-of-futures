// @vitest-environment happy-dom
// 게임은 라이트 하나다(U-75): 옛 클리커 판으로 저장된 생(run.lite 가 없다)은 이어 가지 않는다. 새 생으로 시작하고, 원본은 따로 둔다.
import { afterEach, expect, it } from 'vitest';
import { createGame } from '../../src/engine/game';
import { createLiteGame } from '../../src/engine/lite';
import { useGame } from '../../src/store/gameStore';
import { restoreProto } from '../../src/ui/proto/protoPersist';
import { PROTO_BROKEN_KEY, SAVE_OLD_NOTICE, pack } from '../../src/ui/proto/protoSave';

afterEach(() => localStorage.clear());

const envelope = (g: ReturnType<typeof createGame>) => pack({ g, p: {}, trade: null, feed: { kind: 'sim', n: 0, mids: {} }, now: Date.now() });

it('옛 클리커 판의 저장은 이어 가지 않는다: 새 생으로 시작한다는 한 줄, 원본은 따로 둔다', () => {
  const before = useGame.getState().g;
  const raw = envelope(createGame({ seed: 3 }));
  localStorage.setItem('k', raw);
  expect(restoreProto('k')).toEqual({ restored: false, notice: SAVE_OLD_NOTICE });
  expect(useGame.getState().g).toBe(before);
  expect(localStorage.getItem('k')).toBeNull();
  expect(localStorage.getItem(PROTO_BROKEN_KEY)).toBe(raw);
});

it('라이트로 저장된 생은 그대로 이어 간다', () => {
  const g = createLiteGame();
  g.run.cash = 12_345;
  localStorage.setItem('k', envelope(g));
  expect(restoreProto('k')).toEqual({ restored: true, notice: null });
  expect(useGame.getState().g.run.cash).toBe(12_345);
  expect(useGame.getState().g.run.lite).toBe(true);
});
