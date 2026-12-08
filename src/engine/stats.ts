// 이번 세대 통계(엔딩 조건·표시용). 값이 없는 키는 0 으로 읽는다. 전체 4.10 키는 M3.
import type { RunState } from './types';

export function initialRunStats(): Record<string, any> {
  return {
    'borrow.shark2': 0, stamps: 0, 'stamps.shark2': 0,
    // 첫 10거래 무료(2026-12-08): 새 생은 0 에서 센다. 이 칸이 없는 옛 저장은 끝난 거래 수로 어림한다(skilltree.ts freeTradesUsed, save.ts migrate)
    freeTradesUsed: 0,
  };
}

export const stat = (run: RunState, k: string): number => (run.stats[k] as number | undefined) ?? 0;
export function bump(run: RunState, k: string, n = 1): void {
  run.stats[k] = ((run.stats[k] as number | undefined) ?? 0) + n;
}
export function addToSet(run: RunState, k: string, v: string): void {
  const a = (run.stats[k] ??= []) as string[];
  if (!a.includes(v)) a.push(v);
}
