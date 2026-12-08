// 판을 켜고(저장 이어 가기, 새 판), 도입 만화를 닫고, 다음 생을 여는 곳. 장면 건너뛰기(&pdev=<장면>)는 lite/liteDev.ts 가 조립한다(엔진 규칙은 건드리지 않는다).
import { useGame, persistFlag } from '../../store/gameStore';
import { useProto, type Tab } from './protoStore';
import { clone, newRun } from '../../engine/game';
import { netWorth } from '../../engine/selectors';
import { balance } from '../../engine/data';
import { pdev } from './config';
import { createLiteGame, liteAfterLoan, liteStartRun } from '../../engine/lite';
import { applyLiteText } from './lite/liteText';
import { afterTradeFor } from './lite/afterTrade';
import { liteBoot, liteScene, mangaWanted, markMangaSeen } from './lite/liteDev';
import { rebirthSeq } from './lite/liteBeats';
import { holdTraitDeck } from './lite/traitDeck';
import { resetGuide, setGuideOff } from './guide';
import { applyBirth } from '../../engine/skilltree';
import type { GameState } from '../../engine/types';
import { useUI } from '../uiStore';
import { protoSaveKey } from './protoSave';
import { restoreProto, startAutosave } from './protoPersist';

const q = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
/** 도입 만화를 보여 줄까: 처음 실행이면 보여 준다(lite/liteDev.ts mangaWanted) */
export const wantPrologue = (): boolean => mangaWanted();

/** 첫 생의 새 판. 정산 간격 덮어쓰기는 이 앞에서 끝나 있어야 한다.
 *  도입 만화가 첫 대출까지 보여 준다(컷 7). 판은 그 뒤에서 열린다: 손에 10만, 빚 40만, FRX 앱 */
export function freshGame(): GameState {
  const st = useGame.getState();
  const g = createLiteGame({ seed: (Date.now() & 0xffff) | 1, prices: st.g.run.prices });
  liteAfterLoan(g);
  g.settings.prologueSeen = true;
  return g;
}

/** 시제품을 켠다: 저장(U-55, protoPersist.ts)이 있으면 그 생을 이어 가고, 없으면 새 게임. 장면 건너뛰기 · 다시 보기 · 치트는 저장을 읽지도 쓰지도 않는다(protoSaveKey). */
export function bootProto(): void {
  persistFlag.on = false;
  const st = useGame.getState();
  applyLiteText();
  // Register before autosave so each fill and its idle pose share the same save.
  useGame.subscribe((next, prev) => {
    if (prev.g === next.g) return;
    const { trade, setAfterTrade } = useUI.getState();
    const pose = afterTradeFor(trade.afterTrade, trade.market, prev.g, next.g);
    if (pose !== trade.afterTrade) setAfterTrade(pose);
  });
  // 튜토리얼 설명(guide.ts): &prologue=1 이나 &guide=1 이면 처음부터 다시, &guide=0 이나 장면 건너뛰기(pdev)에서는 끈다
  if (q.get('prologue') === '1' || q.get('guide') === '1') resetGuide();
  setGuideOff(q.get('guide') === '0' || (!!pdev && q.get('guide') !== '1'));
  const key = typeof window !== 'undefined' ? protoSaveKey(window.location.search) : null;
  if (key) {
    const r = restoreProto(key);
    if (r.notice) { const n = r.notice; window.setTimeout(() => void import('./watch').then((m) => m.say(n, 5000)), 1800); }
    startAutosave(key);
    if (r.restored) return;
  }
  let g = freshGame();
  liteBoot();
  // U-59 &pdev=rank_clear: 빚이 1만 남은 판(lite_clear 와 같다). 장면 건너뛰기는 전광판이 잠긴 채로 열려, [전부 갚기]를 누르면 첫 완납 축하가 뜬다
  const pd = pdev === 'rank_clear' || pdev === 'lite_rank_clear' ? 'lite_clear' : pdev;
  if (pd) g = liteScene(pd, g);
  if (wantPrologue()) { useProto.getState().patch({ prologue: true }); st.setSpeed(0); }
  st.setGame(g);
  const t = q.get('ptab');
  if (t) useProto.getState().setTab(t as Tab);
}

/** 도입 만화가 끝났다: 판을 새로 깔고(만화 동안 흐른 시세와 시계를 버린다) 시계를 돌린다. 만화가 끝나면 거래소다 */
export function endPrologue(): void {
  const st = useGame.getState();
  st.setGame(freshGame());
  useProto.getState().patch({ prologue: false });
  st.setSpeed(1);
  markMangaSeen();
  liteBoot(true);
}

/** 환생(T-1, T-3): 엔진은 아직 상속(상속포기 갈래)으로 다음 판을 만든다. 그 판을 첫 생과 같은 새 판(코인 빚 30만에서 첫 대출을 받은 자리: 빚 40만, 손에 10만, FRX 열림)으로 덮는다.
 *  남기는 것: 가문 기록(황금 도토코인, 엔딩 장부, 세대 번호)과 시세, 시계. 지우는 것: 상속의 흔적(빚, 원한, 기질). */
export function rebirthOverride(): void {
  const st = useGame.getState();
  const g = clone(st.g);
  const old = g.run;
  const run = newRun(old.seed, old.prices);
  run.refPrice = { ...old.refPrice };
  run.prices = { ...old.prices };
  run.tick = old.tick; run.startTick = old.tick; run.lastSeenTick = old.lastSeenTick; run.marketStatus = old.marketStatus; run.mkt = old.mkt; run.uidSeq = old.uidSeq;
  run.settleIn = balance.settlement.intervalSec;
  g.run = run;
  g.family.traits = []; g.family.deepBlood = false; g.family.lenderRelations = {};
  liteStartRun(run); // 코인 빚 30만에서
  applyBirth(g); // 스킬트리: 지난 생까지 산 노드가 이번 생에 켜진다
  liteAfterLoan(g); // 첫 대출을 받은 자리(빚 40만, 손에 10만, FRX 열림)
  // 장면 E: 다시, 어느 날. 이번 생의 사정 카드(재미 확장 2번)는 그 만화가 끝난 뒤에 내민다
  holdTraitDeck();
  window.setTimeout(rebirthSeq, 300);
  run.peakNetWorth = netWorth(run);
  st.setGame(g);
}
