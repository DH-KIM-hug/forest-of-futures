// 코인 셋 길잡이의 걸음표(라이트, 순수). 도토코인·밤더리움·멍도토가 처음 열린 뒤 한 번 돈다.
// 오소리 대부와 다로미가 코인 줄을 짧게 설명하고, 도토코인 칩 하나를 직접 누르게 한다. 판은 열지 않는다(주문은 손님 몫).
// 화면(CoinTutorial.tsx)은 이 표를 읽어 말풍선과 밝힘을 그린다. 거래 화면의 붙은 속성(data-mkt, .pt-coins)을 쓴다.

export type CoinWho = 'boss' | 'hero';
export type CoinTarget = 'coins' | 'coinDtc';
export interface CoinStep { id: string; kind: 'text' | 'act'; who: CoinWho; target?: CoinTarget; line: string; sfx?: string }

/** 비출 곳의 선택자 */
export const COIN_SEL: Record<CoinTarget, string> = {
  coins: '.pt-coins',
  coinDtc: '.pt-coins .pt-ct[data-mkt="DTC"]',
};

/** 행동 걸음이 기다리는 종목 */
export const COIN_ACT_MARKET = 'DTC';

/** 걸음 전부. 적힌 순서가 나오는 순서다 */
export const COIN_STEPS: CoinStep[] = [
  { id: 'hi', kind: 'text', who: 'boss', target: 'coins', line: '코인이 세 개 더 열렸어요. 도토코인, 밤더리움, 멍도토.' },
  { id: 'apart', kind: 'text', who: 'boss', target: 'coins', line: '날다람쥐만 있는 게 아니에요. 코인마다 값이 따로 움직여요.' },
  { id: 'pick', kind: 'act', who: 'boss', target: 'coinDtc', line: '이 줄에서 골라요. 도토코인을 눌러 봐요.' },
  { id: 'one', kind: 'text', who: 'boss', target: 'coins', line: '코인마다 한 거래씩이에요. 같은 코인은 한 거래만 들고, 더 걸 땐 추가 진입으로.' },
  { id: 'many', kind: 'text', who: 'boss', target: 'coins', line: '여러 코인에 한꺼번에 걸 수도 있어요. 거래마다 따로 열리고 따로 청산돼요.' },
  { id: 'poorQ', kind: 'text', who: 'hero', line: '돈이 모자라면요?' },
  { id: 'poorA', kind: 'text', who: 'boss', line: '모자란 거래는 못 열어요. 손에 있는 만큼만 나눠 걸어요.', sfx: '쪼옥' },
  { id: 'bye', kind: 'text', who: 'boss', line: '그럼 골라 봐요.' },
];

/** 이 닫힘에서 처음 열린 것에 코인 셋이 들었고, 날다람쥐 길잡이가 돌고 있지 않을 때만 시작한다 */
export function coinTutStarts(fresh: ReadonlyArray<{ id: string }>, flyTut: string): boolean {
  return flyTut !== 'run' && fresh.some((s) => s.id === 'coins1');
}
