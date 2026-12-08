// 플레이어 행동(액션). 모두 제자리 수정이고 Res 를 돌려준다. 순수 래퍼는 game.ts 의 step.
import { sellEquip } from './equipment';
import { moveTo } from './housing';
import { borrow, rollover, stamp, type Mult } from './loans';
import { sell } from './mining';
import { acceptOffer, declineOffer } from './offers';
import { borrowFriend, stampFriend } from './friends';
import { restoreSavingsSeen } from './liteFruit';
import { pickLiteTrait } from './liteTraits';
import { answerDeal, readDeal } from './inbox';
import { leadAct, readRoom, type LeadOp } from './leadroom';
import { setPaperAd, tradeStock } from './stocks';
import { buyUpgrade } from './upgrades';
import type { CoinId, GameState, LenderId, DebtId, Res, Dir } from './types';
import { eduPage, mockTrade, openAccount, signWaiver } from './progression';
import { endIntro } from './pace';
import { addMargin, addToPosition, closePosition, halfClose, marginCallDone, openPosition, setStops } from './futures';
import { buyNode, callLoanCut, pickNode, setDayLimit } from './skilltree';
import { buyTree, chooseBranch, estateNext, pawn, retire, startNextGeneration, type ChoiceBranch } from './generation';
import { onBackground, onForeground, visit } from './offline';

export type Action =
  | { type: 'liteSavingsSeen'; step: number }
  | { type: 'eduPage' }
  | { type: 'mockTrade' }
  | { type: 'openAccount'; sponsor?: boolean }
  | { type: 'signWaiver' }
  | { type: 'endIntro' }
  | { type: 'open'; market: string; dir: Dir; lev: number; margin?: number; marginPct?: number; sl?: number | null; tp?: number | null; flip?: boolean }
  | { type: 'add'; market: string; margin?: number; marginPct?: number }
  | { type: 'close'; market: string }
  | { type: 'stops'; market: string; sl: number | null; tp: number | null }
  | { type: 'view'; tab: 'village' | 'trade' }
  | { type: 'visit'; place: string }
  | { type: 'background' }
  | { type: 'foreground' }
  | { type: 'tap' }
  | { type: 'ride'; coin: CoinId }
  | { type: 'buyWheel'; coin: CoinId }
  | { type: 'sellWheel'; coin: CoinId }
  | { type: 'buyEquip'; tier: string; coin: CoinId }
  | { type: 'hire'; uid?: string; coin?: CoinId }
  | { type: 'moveEquip'; uid: string; coin: CoinId }
  | { type: 'toggleEquip'; uid: string; on?: boolean }
  | { type: 'toggleWheel'; coin: CoinId; on?: boolean }
  | { type: 'autoSell'; coin: CoinId; on: boolean }
  | { type: 'sellEquip'; uid: string }
  | { type: 'sell'; coin: CoinId; part: 'all' | 'half' }
  | { type: 'upgrade'; track: string; target?: string }
  /** call = 마진콜 전화(B2)를 받는 중에 그 자리에서 빌린다(오소리 대부만, 꼬리만큼 금리 할인) */
  | { type: 'borrow'; lender: LenderId; consent?: boolean; call?: boolean }
  | { type: 'stamp'; lender: DebtId; mult?: Mult }
  | { type: 'rollover'; lender: LenderId }
  | { type: 'borrowFriend'; friend: string }
  | { type: 'stampFriend'; friend: string; mult?: Mult }
  | { type: 'move'; to: number }
  | { type: 'acceptOffer'; id: string }
  | { type: 'declineOffer'; id: string }
  | { type: 'retire' }
  | { type: 'estateNext' }
  | { type: 'inherit'; branch: ChoiceBranch }
  | { type: 'buyTree'; id: string }
  | { type: 'nextGeneration' }
  | { type: 'pawn'; heirloom: string; lender: 'shark1' | 'shark2' }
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
  | { type: 'stockAd'; text: string };

export function act(g: GameState, a: Action): Res {
  switch (a.type) {
    case 'liteSavingsSeen': restoreSavingsSeen(g, a.step); return { ok: true };
    case 'eduPage': return eduPage(g);
    case 'mockTrade': return mockTrade(g);
    case 'openAccount': return openAccount(g, a.sponsor ?? false);
    case 'signWaiver': return signWaiver(g);
    case 'endIntro': return endIntro(g);
    case 'open': return openPosition(g, a);
    case 'add': return addToPosition(g, a);
    case 'close': return closePosition(g, a.market);
    case 'stops': return setStops(g, a.market, a.sl, a.tp);
    case 'view': g.run.view.tab = a.tab; return { ok: true };
    case 'visit': return visit(g, a.place);
    case 'background': return onBackground(g);
    case 'foreground': return onForeground(g);
    case 'tap': case 'ride': case 'buyWheel': case 'sellWheel': case 'hire':
    case 'buyEquip': case 'moveEquip': case 'toggleEquip': case 'toggleWheel': case 'autoSell':
      return { ok: false, code: 'retired' };
    case 'sellEquip': return sellEquip(g, a.uid);
    case 'sell': return sell(g, a.coin, a.part);
    case 'upgrade': return buyUpgrade(g, a.track, a.target);
    case 'borrow': return borrow(g, a.lender, a.consent ?? false, undefined, a.call && a.lender === 'shark1' && g.run.marginCall ? callLoanCut(g.run) : 0);
    case 'stamp': return stamp(g, a.lender, a.mult ?? 1);
    case 'rollover': return rollover(g, a.lender);
    case 'borrowFriend': return borrowFriend(g, a.friend);
    case 'stampFriend': return stampFriend(g, a.friend, a.mult ?? 1);
    case 'move': return moveTo(g, a.to);
    case 'acceptOffer': return acceptOffer(g, a.id);
    case 'declineOffer': return declineOffer(g, a.id);
    case 'retire': return retire(g);
    case 'estateNext': return estateNext(g);
    case 'inherit': return chooseBranch(g, a.branch);
    case 'buyTree': return buyTree(g, a.id);
    case 'nextGeneration': return startNextGeneration(g);
    case 'pawn': return pawn(g, a.heirloom, a.lender);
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
  }
}
