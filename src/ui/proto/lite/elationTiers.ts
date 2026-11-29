// 높은 하한부터 검사한다. portrait는 같은 자세의 GIF와 PNG가 공유하는 파일 이름이다.
export const elationTiers = [
  { minimum: 500, portrait: 'elation_500', effect: 'encore', line: '앗, 도토리 소나기다!' },
  { minimum: 300, portrait: 'elation_300', effect: 'karaoke', line: '내 노래 한 곡 간다!' },
  { minimum: 200, portrait: 'elation_200', effect: 'apricot', line: '꼬리가 먼저 들썩여!' },
  { minimum: 100, portrait: 'elation', effect: 'hop', line: '헤헤, 내 도토리다!' },
] as const;

export function elationTierFor(netRoe: number | null) {
  return netRoe === null ? undefined : elationTiers.find(tier => netRoe >= tier.minimum);
}
