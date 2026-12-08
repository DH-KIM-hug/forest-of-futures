// 생이 끝난 뒤: 엔딩 카드 -> 재산 명세서(갈래는 상속포기 하나, 화면이 자동으로 고른다) -> 나무 -> 다음 생.
// 다음 생의 살림(빚, 손의 돈, 거래소)은 화면이 바로 첫 대출을 받은 자리로 덮는다(ui/proto/dev.ts rebirthOverride). 여기서는 시세와 시계를 잇고 씨앗을 뜬다.
import { clone, newRun } from './game';
import { refuse } from './loans';
import { applyBirth } from './skilltree';
import type { Estate, GameState, Res } from './types';

export type ChoiceBranch = 'renounce';

export function openEstate(): Estate {
  return { step: 'card', chosen: null };
}

export function estateNext(g: GameState): Res {
  const e = g.estate;
  if (!e || e.step !== 'card') return refuse('step', '넘길 카드가 없습니다.');
  e.step = 'statement';
  return { ok: true };
}

/** 재산 명세서: 상속포기만 고를 수 있다 */
export function chooseBranch(g: GameState, branch: ChoiceBranch): Res {
  const e = g.estate;
  if (!g.run.over || !e || e.step !== 'statement') return refuse('step', '재산 명세서 단계가 아닙니다.');
  if (branch !== 'renounce') return refuse('branch', '고를 수 없는 갈래입니다.');
  e.chosen = branch;
  e.step = 'tree';
  return { ok: true };
}

/** 다음 생의 판. 시세, 시계, 봉은 이어 가고, 씨앗은 지난 생의 난수와 세대 번호로 뜬다. 나무에서 산 가지를 켠다 */
export function startNextGeneration(g: GameState): Res {
  const e = g.estate;
  if (!g.run.over || !e || e.step !== 'tree' || !e.chosen) return refuse('step', '아직 갈래를 고르지 않았습니다.');
  const parent = g.run;
  const run = newRun(((parent.rng ^ 0x9e3779b1) + g.family.generation * 7919) | 0, parent.prices);
  run.tick = parent.tick;
  run.startTick = parent.tick;
  run.lastSeenTick = parent.lastSeenTick;
  run.marketStatus = parent.marketStatus;
  run.mkt = clone(parent.mkt);
  g.run = run;
  g.family.generation += 1;
  g.pendingEnding = null;
  g.estate = null;
  applyBirth(g); // 가문의 스킬트리 노드를 새 생에 켠다
  return { ok: true };
}
