import type { ExitKind } from './engine/tradeReplay';

export const lossTiers = [
  { maximum: -75, portrait: 'loss_curl_cry', line: '한 알만 남겨 줘.', overlapMs: 500 },
  { maximum: -50, portrait: 'loss_stagger', line: '바닥이 왜 이리 기울어!', overlapMs: 450 },
  { maximum: -25, portrait: 'loss_gasp', line: '나 숨 쉬고 있었나?', overlapMs: 450 },
  { maximum: -5, portrait: 'loss_tail_sweat', line: '꼬리야, 같이 버티자.', overlapMs: 500 },
  { maximum: 0, portrait: 'loss_nod', line: '응, 보고 있어.', overlapMs: 300 },
] as const;

export const elationTiers = [
  { minimum: 0, portrait: 'gain_tail', effect: undefined, line: '어라, 꼬리가 들리네!', overlapMs: 300 },
  { minimum: 50, portrait: 'gain_bounce', effect: 'honey', line: '발뒤꿈치가 또 들렸어!', overlapMs: 300 },
  { minimum: 100, portrait: 'elation', effect: 'hop', line: '헤헤, 내 도토리다!', overlapMs: 350 },
  { minimum: 200, portrait: 'gain_kick', effect: 'apricot', line: '내 발이 귀까지 와!', overlapMs: 400 },
  { minimum: 300, portrait: 'gain_spin_solo', effect: 'karaoke', line: '후렴은 돌면서 간다!', overlapMs: 450 },
  { minimum: 500, portrait: 'gain_flip_encore', effect: 'encore', line: '앙코르? 두 번 넘지!', overlapMs: 500 },
] as const;

export function elationTierFor(roe: number | null) {
  return roe === null ? undefined : elationTiers.filter(t => roe >= t.minimum).at(-1);
}

export function lossFor(roe: number) {
  if (roe < 0) return lossTiers.find(t => roe <= t.maximum)?.portrait;
}

export const pnlPoses = [...lossTiers, ...elationTiers].map(t => t.portrait);
export type PnlPose = typeof pnlPoses[number];
export const boundaries = [
  ...lossTiers.map(({ maximum, overlapMs }) => ({
    down: maximum === 0 ? -0.5 : maximum, up: maximum === 0 ? 0.5 : maximum + 1, overlapMs,
  })),
  ...elationTiers.slice(1).map(({ minimum, overlapMs }) => ({ down: minimum - 1, up: minimum, overlapMs })),
];

export function scoredPortraitFor(roe: number | null, previous?: PnlPose) {
  if (roe === null) return 'calm';
  if (!previous) return lossFor(roe) ?? elationTierFor(roe)?.portrait ?? 'calm';
  let i = pnlPoses.indexOf(previous);
  while (i < boundaries.length && roe >= boundaries[i].up) i++;
  while (i > 0 && roe <= boundaries[i - 1].down) i--;
  return pnlPoses[i];
}

export function finishPortraitFor(kind: ExitKind, netRoe: number, stopRoll = 0) {
  if (kind === 'liq') return 'liq_down';
  if (kind === 'sl') return stopRoll < 0.5 ? 'sl_idle_a' : 'sl_idle_b';
  return scoredPortraitFor(netRoe);
}

// 저장된 체결 기록에는 이전 그림 이름이 들어 있을 수 있다.
export type FinishPortrait = ReturnType<typeof finishPortraitFor> | 'crash' | 'deep_loss' | 'tail_grip'
  | 'loss_dazed' | 'elation_200' | 'elation_300' | 'elation_500';
