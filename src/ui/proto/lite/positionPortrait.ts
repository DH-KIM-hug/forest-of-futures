import type { ExitKind } from '../../../engine/tradeReplay';
import { NEAR_GATE_DANGER } from '../tension';
import { scoredPortraitFor, lossTiers, type PnlPose } from '../../../tradePortrait';
import { elationTiers } from './elationTiers';
export { lossFor } from '../../../tradePortrait';

const foldedEars = { calm: 'calm_watch', loss_dazed: 'loss_dazed_watch', wailing: 'wailing_watch' } as const;
const lines = {
  calm: '두 발은 여기 딱 붙이고.', cold_sweat: '꼬리야, 잠깐만 가만히.',
  loss_dazed: '방금 한 알 굴러갔네.', tail_grip: '꼬리야, 꼭 붙어 있어.',
  deep_loss: '꼬리야, 같이 버티자.', crash: '한 알만 남겨 줘.',
  liq_shock: '이번 판은 여기까지네.', liq_shock_floor: '이번 판은 여기까지네.', liq_down: '이번 판은 여기까지네.',
  sl_flinch: '여기서 주머니를 닫자.', sl_flinch_floor: '여기서 주머니를 닫자.', sl_idle_a: '여기서 주머니를 닫자.', sl_idle_b: '여기서 주머니를 닫자.',
} as const;
const baseNames = Object.keys(lines) as (keyof typeof lines)[];
const names = [...baseNames, 'wailing', 'gain_bounce', 'elation', 'gain_kick', 'gain_spin_solo', 'elation_200', 'elation_300', 'elation_500', ...lossTiers.map(t => t.portrait), ...Object.values(foldedEars), ...elationTiers.map(t => t.portrait)] as const;
export type Portrait = typeof names[number];
// 이전 거래 기록의 표정도 현재 애니메이션과 정지 그림을 함께 사용한다.
const legacyArt: Partial<Record<Portrait, Portrait>> = {
  loss_dazed: 'loss_tail_sweat', loss_dazed_watch: 'loss_tail_sweat', tail_grip: 'loss_gasp',
  deep_loss: 'loss_stagger', crash: 'loss_curl_cry', gain_bounce: 'gain_overhead',
  elation: 'gain_star_jump', gain_kick: 'gain_karaoke', elation_200: 'gain_karaoke',
  gain_spin_solo: 'gain_turn', elation_300: 'gain_turn', elation_500: 'gain_flip_encore',
};
const loops = import.meta.glob<string>('../img/v6/hero/gif/{calm,calm_watch,cold_sweat,gain_*,liq_*,loss_*,sl_*,wailing*}.gif', {
  eager: true, query: '?url', import: 'default',
});
// 복귀가 끝나면 다음 바퀴 첫 장의 지지발로 이어진다.
const landings = import.meta.glob<string>('../img/v6/hero/gif/{gain_hum,gain_overhead,gain_star_jump,gain_karaoke,gain_turn,gain_flip_encore}.gif', {
  eager: true, query: '?loopStart', import: 'default',
});
export const portraits = names.map(name => {
  const art = legacyArt[name] ?? name;
  const expression = Object.entries(foldedEars).find(([, folded]) => folded === name)?.[0] as keyof typeof foldedEars | undefined;
  const base = legacyArt[name] ?? expression ?? name;
  const tier = elationTiers.find(t => t.portrait === base);
  return {
    name, portrait: name, expression: base, tier,
    line: tier?.line ?? lossTiers.find(t => t.portrait === base)?.line ?? (Object.hasOwn(lines, base) ? lines[base as keyof typeof lines] : undefined),
    landing: landings[`../img/v6/hero/gif/${art}.gif`],
    loop: loops[`../img/v6/hero/gif/${art}.gif`],
    still: new URL(`../img/v6/hero/gif/${art}.png`, import.meta.url).href,
  };
});

export const detailsFor = (name: Portrait) => portraits.find(p => p.name === name)!;

type Stage = 'safe' | 'watch' | 'near';
export const stageFor = (danger: number): Stage => danger >= NEAR_GATE_DANGER ? 'near' : danger >= 0.3 ? 'watch' : 'safe';

export function expressionFor(stage: Stage, leverage: number | null, result: ExitKind | undefined, roe: number | null, short: boolean, previous?: PnlPose) {
  if (leverage !== null || result === 'tp' || result === 'close') {
    return detailsFor(scoredPortraitFor(roe, leverage !== null ? previous : undefined));
  }
  if (stage === 'near') return detailsFor('cold_sweat');
  const idle = short ? 'wailing' : 'calm';
  return detailsFor(stage === 'watch' ? foldedEars[idle] : idle);
}
