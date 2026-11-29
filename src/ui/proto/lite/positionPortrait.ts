import type { ExitKind } from '../../../engine/tradeReplay';
import { NEAR_GATE_DANGER } from '../tension';
import { scoredPortraitFor, elationTiers, lossTiers, type PnlPose } from '../../../tradePortrait';
export { lossFor } from '../../../tradePortrait';

const foldedEars = { calm: 'calm_watch', loss_dazed: 'loss_dazed_watch', wailing: 'wailing_watch' } as const;
const lines = {
  calm: '두 발은 여기 딱 붙이고.', cold_sweat: '꼬리야, 잠깐만 가만히.',
  loss_dazed: '방금 한 알 굴러갔네.', tail_grip: '꼬리야, 꼭 붙어 있어.',
  deep_loss: '꼬리야, 같이 버티자.', crash: '한 알만 남겨 줘.',
  liq_shock: '이번 판은 여기까지네.', liq_down: '이번 판은 여기까지네.',
  sl_flinch: '여기서 주머니를 닫자.', sl_idle_a: '여기서 주머니를 닫자.', sl_idle_b: '여기서 주머니를 닫자.',
} as const;
const baseNames = Object.keys(lines) as (keyof typeof lines)[];
const names = [...baseNames, 'wailing', 'elation_200', 'elation_300', 'elation_500', ...lossTiers.map(t => t.portrait), ...Object.values(foldedEars), ...elationTiers.map(t => t.portrait)] as const;
export type Portrait = typeof names[number];
export const portraits = names.map(name => {
  const stillName = name === 'loss_dazed' ? 'dazed' : name === 'loss_dazed_watch' ? 'dazed_watch' : name;
  const expression = Object.entries(foldedEars).find(([, folded]) => folded === name)?.[0] as keyof typeof foldedEars | undefined;
  const base = expression ?? name;
  const tier = elationTiers.find(t => t.portrait === base);
  return {
    name, portrait: name, expression: base, tier,
    line: tier?.line ?? lossTiers.find(t => t.portrait === base)?.line ?? (Object.hasOwn(lines, base) ? lines[base as keyof typeof lines] : undefined),
    loop: name === 'liq_down' || name === 'sl_idle_a' ? undefined : new URL(`../img/v6/hero/gif/${name}.gif`, import.meta.url).href,
    still: new URL(`../img/v6/hero/gif/${stillName}.png`, import.meta.url).href,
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
