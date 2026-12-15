// 플레이어 행동(액션). 모두 제자리 수정이고 Res 를 돌려준다. 순수 래퍼는 game.ts 의 step.
import { borrow, stamp, type Mult } from './loans';
import { restoreSavingsSeen } from './liteFruit';
import { pickLiteTrait } from './liteTraits';
import { answerDeal, readDeal } from './inbox';
import { leadAct, readRoom, type LeadOp } from './leadroom';
import { setPaperAd, stocksDay, tradeStock } from './stocks';
import type { GameState, LenderId, DebtId, Res, Dir } from './types';
import { openAccount, signWaiver } from './progression';
import { addMargin, addToPosition, closePosition, halfClose, marginCallDone, openPosition, setStops } from './futures';
import { buyNode, pickNode } from './skilltree';
import { setDayLimit } from './kit';
import { drawTalisman } from './talisman';
import { chooseBranch, estateNext, startNextGeneration, type ChoiceBranch } from './generation';

export type Action =
  | { type: 'liteSavingsSeen'; step: number }
  | { type: 'openAccount' }
  | { type: 'signWaiver' }
  | { type: 'open'; market: string; dir: Dir; lev: number; margin?: number; marginPct?: number; sl?: number | null; tp?: number | null; flip?: boolean }
  | { type: 'add'; market: string; margin?: number; marginPct?: number }
  | { type: 'close'; market: string }
  | { type: 'stops'; market: string; sl: number | null; tp: number | null }
  | { type: 'borrow'; lender: LenderId }
  | { type: 'stamp'; lender: DebtId; mult?: Mult }
  | { type: 'estateNext' }
  | { type: 'inherit'; branch: ChoiceBranch }
  | { type: 'nextGeneration' }
  // 영구 스킬트리(거래 한 갈래): 사고 고르는 것은 환생 화면에서만
  | { type: 'treeBuy'; id: string }
  | { type: 'treePick'; id: string }
  | { type: 'addMargin'; market: string; amount: number }
  | { type: 'half'; market: string }
  | { type: 'marginCallDone' }
  | { type: 'setDayLimit'; value: number | null }
  /** FRX 회원 등급(U-56 ③): 수수료 할인의 단계. 0 이상의 정수 */
  | { type: 'setFeeTier'; tier: number }
  /** 이번 생의 사정(재미 확장 2번): 환생 때 내민 카드 가운데 하나를 고른다(생에 한 번) */
  | { type: 'pickTrait'; id: string }
  /** 폰 문자함의 돌발 딜(재미 확장 6번, engine/inbox.ts): 와 있는 딜을 받거나 거절한다 */
  | { type: 'deal'; id: string; accept: boolean }
  | { type: 'inboxRead'; what: 'deal' | 'room' }
  /** 리딩방의 단추(재미 확장 1번, engine/leadroom.ts): 특약 가입, 성공 보수 내기, 먹튀하고 차단, 원금 50% 환불 요청 */
  | { type: 'leadroom'; op: LeadOp }
  /** 숲속 증권(stocks.ts): 주식을 사고판다, 신문에 실을 한 줄을 적는다 */
  | { type: 'stock'; op: 'buy' | 'sell'; id: string; qty: number }
  | { type: 'stockAd'; text: string }
  /** 실적 발표(U-87): 화면이 그날의 전광판 날짜를 넣는다 */
  | { type: 'stockDay'; date: string }
  /** 두꺼비 점집(talisman.ts): 복채를 내고 한 장, 큰 부적 표로 보라 한 장, 공짜 뽑기 한 번 */
  | { type: 'talismanDraw' }
  | { type: 'talismanBig' }
  | { type: 'talismanFree' };

export function act(g: GameState, a: Action): Res {
  switch (a.type) {
    case 'liteSavingsSeen': restoreSavingsSeen(g, a.step); return { ok: true };
    case 'openAccount': return openAccount(g);
    case 'signWaiver': return signWaiver(g);
    case 'open': return openPosition(g, a);
    case 'add': return addToPosition(g, a);
    case 'close': return closePosition(g, a.market);
    case 'stops': return setStops(g, a.market, a.sl, a.tp);
    case 'borrow': return borrow(g, a.lender);
    case 'stamp': return stamp(g, a.lender, a.mult ?? 1);
    case 'estateNext': return estateNext(g);
    case 'inherit': return chooseBranch(g, a.branch);
    case 'nextGeneration': return startNextGeneration(g);
    case 'treeBuy': return g.estate ? buyNode(g, a.id) : { ok: false, code: 'step', msg: '나무는 환생할 때만 키울 수 있습니다.' };
    case 'treePick': return g.estate ? pickNode(g, a.id) : { ok: false, code: 'step', msg: '나무는 환생할 때만 고를 수 있습니다.' };
    case 'addMargin': return addMargin(g, a.market, a.amount);
    case 'half': return halfClose(g, a.market);
    case 'marginCallDone': return marginCallDone(g);
    case 'setDayLimit': return setDayLimit(g, a.value);
    case 'setFeeTier': { const t = Math.max(0, Math.floor(a.tier) || 0); g.run.feeTier = t; return { ok: true } as Res; }
    case 'pickTrait': return pickLiteTrait(g, a.id);
    case 'deal': return answerDeal(g, a.id, a.accept);
    case 'inboxRead': return a.what === 'deal' ? readDeal(g) : readRoom(g);
    case 'leadroom': return leadAct(g, a.op);
    case 'stock': return tradeStock(g, a.op, a.id, a.qty);
    case 'stockAd': return setPaperAd(g, a.text);
    case 'stockDay': return stocksDay(g, a.date);
    case 'talismanDraw': return drawTalisman(g, 'paid');
    case 'talismanBig': return drawTalisman(g, 'big');
    case 'talismanFree': return drawTalisman(g, 'free');
  }
}
