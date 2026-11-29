// 두 판 손실 장면의 현금 숫자(추심원 대사와 「폰을 더 본다」 줄)는 뜰 때 읽는다. 대기열에 있는 동안 정산이 돌아도 헤더 잔고와 같아야 한다.
import { describe, expect, it } from 'vitest';
import { lossRunLines } from '../../src/ui/proto/text';

describe('두 판 손실 장면: 현금 줄은 뜰 때 다시 셈한다', () => {
  it('마지막 줄의 현금은 textOf 로 지금 값을 읽는다. 앞 줄은 그대로', () => {
    let cash = 85_293;
    const lines = lossRunLines({ sum: 59_139, spins: null, due: 5_000 }, () => cash);
    const last = lines[lines.length - 1];
    expect(last.text).toContain('85,293');
    expect(lines[0].textOf).toBeUndefined();
    cash = 80_293; // 정산 한 번 뒤
    expect(last.textOf!()).toContain('80,293');
    expect(last.textOf!()).not.toContain('85,293');
  });
});
