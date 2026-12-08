// 이번 생의 사정(재미 확장 2번)의 화면 쪽: 카드 세 장을 언제 내미는가, 카드에 무슨 그림을 붙이는가.
// 규칙과 글은 엔진에 있다(engine/liteTraits.ts, data/traits_lite.json). 여기는 저장하지 않는 화면 상태뿐이다.
import { create } from 'zustand';
import { liteTraitById } from '../../../engine/liteTraits';
import type { RebirthTraitOption, TraitIconKind } from './ExpansionCards';

interface S { /** 새 생이 막 열려 「다시, 어느 날」이 아직 안 끝났다: 카드를 내밀지 않는다 */ hold: boolean }
export const useTraitDeck = create<S>(() => ({ hold: false }));
/** 새 생이 막 열렸다(dev.ts rebirthOverride): 「다시, 어느 날」이 끝날 때까지 카드를 내밀지 않는다. 껐다 켠 살림에는 걸리지 않아 바로 내민다 */
export const holdTraitDeck = (): void => useTraitDeck.setState({ hold: true });
/** 「다시, 어느 날」이 끝났다(liteBeats.ts rebirthSeq): 이제 내민다 */
export const releaseTraitDeck = (): void => useTraitDeck.setState({ hold: false });

/** 카드의 목판화 그림(ExpansionCards.tsx 의 네 가지 가운데 하나): 외줄 = 아슬아슬한 사정, 표 = 누가 끼워 준 조건, 도토리 = 살림, 꼬리 = 다로미 그대로 */
export const TRAIT_ICON: Record<string, TraitIconKind> = {
  broken_phone: 'tightrope', no_seatbelt: 'tightrope', beast_heart: 'tightrope',
  scalper: 'ticket', boss_promo: 'ticket', weasel_vip: 'ticket',
  no_ramen: 'acorn', credit_cut: 'acorn',
  fly_only: 'tail', plain: 'tail',
};
const NUMERAL = ['I', 'II', 'III', 'IV', 'V'];
/** 내민 카드(id 들)를 화면 카드로. 없어진 카드는 건너뛴다 */
export function traitCards(offer: string[]): RebirthTraitOption[] {
  return offer.filter((id) => liteTraitById[id]).map((id, i) => {
    const t = liteTraitById[id];
    return { id, numeral: NUMERAL[i] ?? String(i + 1), icon: TRAIT_ICON[id] ?? 'acorn', title: t.name, benefit: t.perk, risk: t.flaw };
  });
}
