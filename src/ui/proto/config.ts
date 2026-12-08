// 게임 설정. 주소 값을 한 번 읽는다. 게임은 라이트 하나다(U-75): 옛 메인 게임(?proto=0), 옛 클리커 판(&classic=1), 디버그 화면(?debug=1)은 없다.
//   &fast=1             정산 20초(튜토리얼 뒤에도. 튜토리얼 동안은 원래 20초)
//   &cheat=1            저장과 전광판을 끈다(개발용)
//   &feed=sim|server    시세 출처(feed 가 없으면 hl)
//   &pdev=<장면>        장면 건너뛰기(lite/liteDev.ts)
import { balance } from '../../engine/data';

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
export const isFast = q.get('fast') === '1';
export const isCheat = q.get('cheat') === '1';
export const FAST_INTERVAL = 20;

/** 불러온 balance 값을 덮어쓴다(data/*.json 파일은 그대로). 게임을 만들기 전에 불러야 한다. */
export function applyFastOverride(): void {
  if (isFast) (balance as any).settlement.intervalSec = FAST_INTERVAL;
  // 인맥이 없다(U-29): 친구 규칙(연락처 추심, 절교, 친구 파산)을 끈다(U-38). 오픈 기념 수수료(첫 10거래 무료)도 이 값으로 켜진다
  (balance as any).act1 = { friends: false };
}
export const pdev = q.get('pdev');
