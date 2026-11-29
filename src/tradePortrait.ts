import type { ExitKind } from './engine/tradeReplay';

// 높은 하한부터 검사한다. portrait는 같은 자세의 GIF와 PNG가 공유하는 파일 이름이다.
export const elationTiers = [
  { minimum: 500, portrait: 'elation_500', effect: 'encore', line: '앗, 도토리 소나기다!' },
  { minimum: 300, portrait: 'elation_300', effect: 'karaoke', line: '내 노래 한 곡 간다!' },
  { minimum: 200, portrait: 'elation_200', effect: 'apricot', line: '꼬리가 먼저 들썩여!' },
  { minimum: 100, portrait: 'elation', effect: 'hop', line: '헤헤, 내 도토리다!' },
  { minimum: 50, portrait: 'gain_tail', effect: 'honey', line: '어라, 꼬리가 들리네!' },
] as const;

export function elationTierFor(netRoe: number | null) {
  return netRoe === null ? undefined : elationTiers.find(tier => netRoe >= tier.minimum);
}

export function lossFor(roe: number): 'crash' | 'deep_loss' | 'tail_grip' | 'loss_dazed' | undefined {
  if (roe <= -75) return 'crash';
  if (roe <= -50) return 'deep_loss';
  if (roe <= -25) return 'tail_grip';
  if (roe < 0) return 'loss_dazed';
}

export function scoredPortraitFor(netRoe: number | null) {
  if (netRoe === null) return 'calm';
  return lossFor(netRoe) ?? elationTierFor(netRoe)?.portrait ?? 'calm';
}

// 옛 손절 기록에는 뽑힌 값이 없어서 항상 A로 복원한다.
export function finishPortraitFor(kind: ExitKind, netRoe: number, stopRoll = 0) {
  if (kind === 'liq') return 'liq_down';
  if (kind === 'sl') return stopRoll < 0.5 ? 'sl_idle_a' : 'sl_idle_b';
  return scoredPortraitFor(netRoe);
}

export type FinishPortrait = ReturnType<typeof finishPortraitFor>;
