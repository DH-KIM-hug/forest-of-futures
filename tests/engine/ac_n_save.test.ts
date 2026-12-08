// 저장: 판(GameState)을 JSON 으로 적었다가 migrate 로 다시 연다(저장 봉투와 쓰기는 ui/proto/protoSave.ts).
import { describe, it, expect } from 'vitest';
import { A, bare, tickN } from './helpers';
import { declareBankruptcy } from '../../src/engine/bankruptcy';
import { migrate } from '../../src/engine/save';
import { createLiteGame } from '../../src/engine/lite';
import type { GameState } from '../../src/engine/types';

/** 껐다 켠 판: JSON 으로 적었다가 다시 연다 */
const reload = (g: GameState): GameState => migrate(JSON.parse(JSON.stringify(g)))!;

describe('N. 저장 v2', () => {
  it('AC-v2-148 엔딩 카드나 재산 명세서 도중에 껐다 켜면 그 화면에서 이어진다', () => {
    const g = bare();
    g.run.cash = 0;
    declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1000 });
    let r = reload(g);
    expect(r.estate!.step).toBe('card');
    expect(r.pendingEnding!.id).toBe(g.pendingEnding!.id);
    expect(r.run.over).toBe(true);
    // 명세서 단계
    A(r, { type: 'estateNext' });
    r = reload(r);
    expect(r.estate!.step).toBe('statement');
    // 갈래를 고른 뒤 트리 단계에서 꺼도 이어진다
    A(r, { type: 'inherit', branch: 'renounce' });
    r = reload(r);
    expect(r.estate!.step).toBe('tree');
    expect(A(r, { type: 'nextGeneration' }).ok).toBe(true);
    expect(r.estate).toBeNull();
    expect(r.run.over).toBe(false);
  });

  it('저장은 버전이 있고 없음(0) -> v2 로 옮겨지며, 모자란 칸은 기본값으로 채워진다', () => {
    const g = bare();
    const x = JSON.parse(JSON.stringify(g));
    expect(x.version).toBe(2);
    delete x.version;
    delete x.family.liteBook;
    delete x.estate;
    delete x.run.shark2Open;
    const m = migrate(x)!;
    expect(m.version).toBe(2);
    expect(m.family.liteBook).toEqual({});
    expect(m.run.shark2Open).toBe(false);
    expect(m.estate).toBeNull();
    expect(migrate({ version: 99 })).toBeNull();
    expect(migrate(null)).toBeNull();
    expect(migrate({ foo: 1 })).toBeNull();
  });

  it('저장했다 읽어도 같은 입력에서 같은 결과(진행 중 판 포함)', () => {
    const g = createLiteGame({ seed: 7 });
    tickN(g, 400);
    const r = reload(g);
    expect(JSON.parse(JSON.stringify(r))).toEqual(JSON.parse(JSON.stringify(g)));
    tickN(g, 120);
    tickN(r, 120);
    expect(JSON.parse(JSON.stringify(r))).toEqual(JSON.parse(JSON.stringify(g)));
  });
});
