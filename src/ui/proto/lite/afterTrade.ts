import type { GameState } from '../../../engine/types';

export type AfterTrade = 'liq_down' | 'sl_idle_a' | 'sl_idle_b';

// 반 익절과 이후 틱에는 자세를 유지한다. 완전히 닫히면 체결 기록을 읽는다.
export function afterTradeFor(current: AfterTrade | undefined, market: string, prev: GameState, next: GameState) {
  if (next.family.generation !== prev.family.generation) return undefined;
  const positions = next.run.positions;
  if (Object.values(positions).some(p => prev.run.positions[p.market]?.openTick !== p.openTick)) return undefined;
  const closed = prev.run.positions[market];
  if (current || !closed || positions[market]) return current;
  const finish = next.run.recentFinishes?.[market];
  const row = !closed.tut && finish?.openTick === closed.openTick ? finish
    : ([...next.run.tradeLog] as { market: string; kind: string; portrait?: string }[]).reverse().find(row => row.market === market);
  if (row?.kind === 'liq') return 'liq_down';
  if (row?.kind === 'sl') return row.portrait === 'sl_idle_b' ? 'sl_idle_b' : 'sl_idle_a';
  return undefined;
}

export function afterTradeFrame(idle: AfterTrade, elapsed: number) {
  if (idle === 'liq_down' && elapsed < 400) return { portrait: 'liq_shock', until: 400 } as const;
  if (idle !== 'liq_down' && elapsed < 240) return { portrait: 'sl_flinch', until: 240 } as const;
  if (idle === 'sl_idle_b' && elapsed < 840) return { portrait: idle, until: 840 } as const;
  return { portrait: idle, until: null } as const;
}
