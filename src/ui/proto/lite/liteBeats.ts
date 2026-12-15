// 라이트 모드의 만화 시퀀스를 거는 곳: 대부에게 처음 빌리는 순간(빚의 유혹), 파산(엔딩 카드 뒤 절망의 표제지). 숫자는 엔진 값 그대로.
import { useGame } from '../../../store/gameStore';
import { lenderById } from '../../../engine/data';
import { lenderRate, lenderLimit, totalDebt, upfrontBase } from '../../../engine/selectors';
import { comma } from '../../../engine/util';
import { interestMul } from '../../../engine/talisman';
import { forecast } from '../../../engine/settlement';
import { lifeNo } from '../model';
import { pushSeq } from './liteStore';
import { releaseTraitDeck } from './traitDeck';
import { useUI } from '../../uiStore';
import { useProto } from '../protoStore';
import { CROW_WELCOME } from '../text';
import { inAct2 } from '../../../engine/act2';
import { temptPanels, despairPanel, rebirthPanels } from './manga';
import type { GameState, LenderId, SettlementReport } from '../../../engine/types';

/** 장부에 적힌 돈 unit 에 정산마다 붙는 이자. 이자막이부(두꺼비 점집 부적)는 엔진처럼 금리로 센 이자에 마지막으로 곱한다(selectors.ts interestDue): 옆의 대출 칸 숫자와 같게 */
function perSettleOf(g: GameState, unit: number, rate: number): number {
  const due = Math.ceil(unit * rate - 1e-9);
  const im = interestMul(g);
  return im === 1 ? due : Math.ceil(due * im - 1e-9);
}

/** 빌리기 직전의 판으로 그 대출의 숫자를 센다(빌린 뒤에 부른다). 이번 생 처음 빌리는 곳이면 유혹의 만화 */
export function temptOnBorrow(before: GameState, id: LenderId, got: number): void {
  if (id === 'bank') return;
  const first = ((before.run.stats[`borrow.${id}`] as number | undefined) ?? 0) === 0;
  if (!first) return;
  const l = lenderById[id];
  const unit = Math.min(l.borrowUnit!, Math.max(0, lenderLimit(before, id) - before.run.debts[id].principal));
  const rate = lenderRate(before, id); // 돈줄마다 금리 하나(U-65)
  pushSeq({ id: 'tempt_' + id, label: '빚의 유혹', panels: temptPanels({ lender: id, unit, got: got || Math.floor(unit * (1 - upfrontBase(before, id))), perSettle: perSettleOf(before, unit, rate), ratePct: Math.round(rate * 1000) / 10 }) });
}

/** 소개로 처음 빌린 곳(U-65): 캐피탈이면 너구리의 유혹, 까마귀면 인증 사진. 숫자는 소개 장부 그대로 */
export function temptOnRefer(g: GameState, ref: NonNullable<SettlementReport['refer']>[number]): void {
  if (!ref.first) return;
  const rate = lenderRate(g, ref.to);
  pushSeq({ id: 'tempt_' + ref.to, label: ref.to === 'shark2' ? '인증 사진' : '빚의 유혹', panels: temptPanels({ lender: ref.to, unit: ref.signed, got: ref.paid, perSettle: perSettleOf(g, ref.signed, rate), ratePct: Math.round(rate * 1000) / 10 }) });
}

/** 파산한 생(사용자 결정 2026-11-28): 엔딩 카드를 먼저 보이고, 그다음 절망의 표제지(진짜 숫자)에서 [환생하기] */
export function despairThenRebirth(g: GameState, rebirth: () => void): void {
  const run = g.run;
  if (!run.bankruptcy) { rebirth(); return; }
  // 장면 D: 프롤로그 4쪽(절망의 표제지)을 진짜 숫자와 함께. 숫자 상자 = 빚(지금 빚 전부) / 남은 돈(손의 돈)
  const nar: [string, string] = [`빚 ${comma(Math.round(totalDebt(run)))}`, `남은 돈 ${comma(Math.max(0, Math.floor(run.cash)))}`];
  pushSeq({ id: 'broke', label: '파산', panels: [despairPanel({ sub: `제${lifeNo(g)}화 파산`, nar })], endBtn: '환생하기', onEnd: rebirth });
}

/** 장면 E: 새 생이 열리면 「다시, 어느 날」 */
export function rebirthSeq(): void {
  const g = useGame.getState().g;
  // 이자 말은 정산 줄(LiteHud 의 forecast)과 같은 값: 새 생의 실제 빚으로 센다
  // 이 만화가 끝난 자리에서 이번 생의 사정 카드를 내민다(재미 확장 2번, LiteTraitPick.tsx)
  // 2막(U-89)의 빚 없는 생: 만화 뒤에 까마귀 문자 한 줄, 그 문자를 닫으면 사정 카드(카드와 문자가 겹치지 않게)
  const act2 = inAct2(g);
  const crow = (): void => useProto.getState().pushScene({ id: 'crowWelcome', again: true, lines: [{ who: 'sms', text: CROW_WELCOME }], onEnd: releaseTraitDeck });
  pushSeq({ id: 'reborn', label: '다시, 어느 날', panels: rebirthPanels(forecast(g).interest, act2), onEnd: act2 ? crow : releaseTraitDeck });
  useUI.getState().setTrade({ market: 'FLY' }); // 새 생도 날다람쥐코인부터
}
