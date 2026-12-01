import type { ExitKind } from './engine/tradeReplay';

export const lossTiers = [
  { maximum: -75, portrait: 'loss_curl_cry', loopMs: 10_000, line: '한 알만 남겨 줘.', overlapMs: 500 },
  { maximum: -50, portrait: 'loss_stagger', loopMs: 10_000, line: '바닥이 왜 이리 기울어!', overlapMs: 450 },
  { maximum: -25, portrait: 'loss_gasp', loopMs: 10_000, line: '나 숨 쉬고 있었나?', overlapMs: 450 },
  { maximum: -5, portrait: 'loss_tail_sweat', loopMs: 10_000, line: '꼬리야, 같이 버티자.', overlapMs: 500 },
  { maximum: 0, portrait: 'loss_nod', loopMs: 10_000, line: '응, 보고 있어.', overlapMs: 300 },
] as const;

export const elationTiers = [
  { minimum: 0, portrait: 'gain_smile', loopMs: 10_000, effect: undefined, line: '한 알 남았네.', prep: undefined, leadMs: 0, overlapMs: 300 },
  { minimum: 5, portrait: 'gain_tail', loopMs: 10_000, effect: undefined, line: '꼬리야, 너도 봤어?', prep: undefined, leadMs: 0, overlapMs: 300 },
  { minimum: 10, portrait: 'gain_hug', loopMs: 10_000, effect: undefined, line: '이건 꼭 안고 있을래.', prep: undefined, leadMs: 0, overlapMs: 300 },
  { minimum: 20, portrait: 'gain_heel', loopMs: 10_000, effect: undefined, line: '발끝이 먼저 알아봤네.', prep: undefined, leadMs: 0, overlapMs: 300 },
  { minimum: 30, portrait: 'gain_hum', loopMs: 10_000, effect: undefined, line: '흠흠, 한 알 두 알.', prep: 'prep_stretch', leadMs: 300, overlapMs: 300 },
  { minimum: 50, portrait: 'gain_overhead', loopMs: 10_000, effect: 'honey', line: '저기 뒷가지에서도 보여?', prep: 'prep_phone', leadMs: 300, overlapMs: 400 },
  { minimum: 100, portrait: 'gain_star_jump', loopMs: 10_000, effect: 'hop', line: '야호! 내 도토리가 저만큼이야!', prep: 'prep_crouch', leadMs: 350, overlapMs: 450 },
  { minimum: 200, portrait: 'gain_karaoke', loopMs: 10_000, effect: 'apricot', line: '다 같이! 도! 토! 리!', prep: 'prep_offer', leadMs: 350, overlapMs: 450 },
  { minimum: 300, portrait: 'gain_turn', loopMs: 10_000, effect: 'karaoke', line: '후렴은 등으로도 부른다!', prep: 'prep_twist', leadMs: 400, overlapMs: 500 },
  { minimum: 500, portrait: 'gain_flip_encore', loopMs: 10_000, effect: 'encore', line: '이 숲의 도토리 여러분, 감사합니다!', prep: 'prep_tuck', leadMs: 400, overlapMs: 500 },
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
  | 'gain_bounce' | 'elation' | 'gain_kick' | 'gain_spin_solo'
  | 'loss_dazed' | 'elation_200' | 'elation_300' | 'elation_500';
