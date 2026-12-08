// 거래소의 이름(숲속 증권, engine/stockFx.ts): 다로미가 FRX 숲거래소의 대주주(지분 51%)면 「다로미 거래소」가 된다.
// 거래소가 보내는 알림과 문자, 수익 인증서가 여기서 이름을 읽는다. 지분을 잃으면 그 자리에서 옛 이름으로 돌아온다.
import { exchangeRename } from '../../engine/stockFx';
import type { RunState } from '../../engine/types';

export const HOUSE = 'FRX 숲거래소';
export const houseName = (run: RunState): string => exchangeRename(run) ?? HOUSE;
const TAG = `[${HOUSE}]`;
/** 거래소가 보낸 글의 머리말(「[FRX 숲거래소] …」)과 보낸 이 이름을 지금 이름으로.
 *  글 가운데에 나오는 같은 이름은 주식(숲속 증권의 FRX 숲거래소)이라 그대로 둔다: 주식 탭의 이름과 어긋나면 안 된다 */
export function houseText(s: string, run: RunState): string {
  const h = exchangeRename(run);
  if (!h) return s;
  if (s === HOUSE) return h;
  return s.includes(TAG) ? s.split(TAG).join(`[${h}]`) : s;
}
