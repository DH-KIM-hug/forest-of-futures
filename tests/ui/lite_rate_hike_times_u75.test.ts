// U-75 고침 F2: 금리 인상 장면이 말하는 「그다음 N번」이 엔진이 실제로 이자를 두 배로 매기는 정산 수와 같다.
// 옛 장면은 본편의 정산 수(6)를 읽고 엔진은 라이트의 정산 수(3)를 썼다.
import { describe, expect, it } from 'vitest';
import { createLiteGame, liteAfterLoan } from '../../src/engine/lite';
import { settle } from '../../src/engine/settlement';
import { interestDue } from '../../src/engine/selectors';
import { eventsMeta } from '../../src/engine/data';
import { villageEventNotice } from '../../src/ui/proto/watch';
import type { Line } from '../../src/ui/proto/protoStore';

eventsMeta.rollProbPerSettlement = 0; // 새 사건이 끼지 않게

describe('금리 인상 장면의 횟수(U-75 F2)', () => {
  it('장면이 말한 횟수만큼만 정산 이자가 오른다', () => {
    const g = createLiteGame({ seed: 7 });
    liteAfterLoan(g);
    g.run.cash = 1e9; // 소개, 연체, 파산이 끼지 않게
    const base = (['shark1', 'capital', 'shark2', 'bank'] as const).reduce((a, id) => a + interestDue(g, id), 0);
    g.run.pendingEvents.push({ id: 'rate_hike', startsIn: 1 }); // 예고된 정산(rollEvent 가 뽑은 자리)
    const sc = villageEventNotice(g, { id: 'event:rate_hike', text: '속보' }) as { lines: Line[] };
    const said = Number(/그다음 (\d+)번/.exec(sc.lines[1].text)?.[1]);
    let raised = 0;
    for (let i = 0; i < 12; i++) {
      settle(g);
      if (g.run.lastSettlement!.interest > base) raised += 1;
    }
    expect(raised).toBeGreaterThan(0);
    expect(said).toBe(raised);
  });
});
