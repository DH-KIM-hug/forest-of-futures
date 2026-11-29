// 숲 단타방, 등급 수수료(U-56)를 게임 시계에 붙이는 곳. watch.ts 가 부른다.
import { useGame } from '../../store/gameStore';
import { useProto } from './protoStore';
import { marketById } from '../../engine/data';
import { liveHistoryOf } from '../priceHistory';
import { sessionOpen, SESSIONS } from './market';
import { closedRealOf, rankOfRun, tierAlertOk, whyOf, whyText } from './frxRank';
import { newRivals, rivalById, stepRivals, type RivalEvent } from './rivals';
import { play, later } from './audio';
import { comma } from '../../engine/util';
import type { GameState } from '../../engine/types';
import { isLite } from './config';
import { featureOpen, liteTrades } from './lite/liteUnlock';
import { isBigLoss, isBigWin } from './react';

type Say = (text: string, ms?: number, keep?: boolean) => void;
const gen = (g: GameState): number => g.family.generation ?? 1;
let tierQueued = false;
/** 직전 틱까지 닫은 실제 판 수. 승급 알림은 이 수가 늘어난 틱에만(판을 든 채 닫아도). null = 아직 모른다(생이 바뀐 뒤, 켠 직후는 현재 값으로 맞춘다) */
let closedSeen: number | null = null;
const st = { liqSaidAt: -9999, oppSaidAt: -9999 };
const dirWord = (d: 1 | -1) => (d === 1 ? '롱' : '숏');
const mName = (id: string) => marketById[id]?.short ?? marketById[id]?.name ?? id;

/** 생이 바뀌면 단타방의 기억을 지운다(watch 가 부른다) */
export function forestNewLife(): void { closedSeen = null; }

/** 틱마다: 등급 수수료 맞추기, 단타방 시작, 라이벌의 판 */
export function forestTick(g: GameState, say: Say): void {
  const run = g.run;
  const P = useProto.getState();
  // FRX 회원 등급(U-65): 예탁금과 거래액으로 셈한 등급. 오르면 지킨다(이번 생 가장 높은 등급), 수수료는 그 등급으로
  const rk = rankOfRun(run, P.frxBest);
  // 승급 알림은 실제 판이 새로 닫힌 틱에만 띄운다(판을 열어 거래액이 오른 것, 판을 든 채인 것만으로는 알리지 않는다). 튜토리얼 중(길잡이 포함)에 닫은 판은 여기서 셈만 맞추고 알리지 않는다
  const closedNow = closedRealOf(run);
  const closedUp = closedSeen !== null && closedNow > closedSeen;
  closedSeen = closedNow;
  const alertOk = tierAlertOk({ tutorial: P.tutorial !== 'done' || P.flyTut === 'run' || !!run.tutTrade, closedUp });
  if (rk.r > P.frxBest && alertOk && !run.over) {
    const w = whyOf(rk.r, rk.dep, rk.vol);
    P.patch({ frxBest: rk.r, rankUp: { k: (P.rankUp?.k ?? 0) + 1, r: rk.r, name: rk.name, why: whyText(w) } });
    // 승급 한 줄은 거래소 밖에서만(거래소에서는 승급 카드가 같은 말을 한다)
    if (P.tab !== 'phone') later(700, () => { play('win_fanfare'); say(`[FRX 숲거래소] ${whyText(w)}. ${rk.name} 회원이 되셨어요 ♥ 수수료를 깎아 드릴게요.`, 5500, true); });
  }
  const tier = Math.max(P.frxBest, rk.r);
  // 지켜보는 중에 엔진을 바로 바꾸면 같은 틱이 한 번 더 지켜진다(닫힌 판을 두 번 센다): 지켜보기가 끝난 뒤에 넣는다
  if ((run.feeTier ?? 0) !== tier && !run.over && !tierQueued) { tierQueued = true; window.setTimeout(() => { tierQueued = false; const g2 = useGame.getState().g; const t2 = Math.max(useProto.getState().frxBest, rankOfRun(g2.run, useProto.getState().frxBest).r); if (!g2.run.over && (g2.run.feeTier ?? 0) !== t2) useGame.getState().act({ type: 'setFeeTier', tier: t2 }); }, 0); }
  if (P.tutorial !== 'done' || run.over || !run.futures.open) return;
  // 라이트 첫 경험(U-68): 단타방은 세 판을 닫은 뒤에 붙는다
  if (isLite && !featureOpen('rivals', liteTrades())) return;
  const seed = ((run.seed ?? 1) * 31 + gen(g)) >>> 0;
  // 숲 단타방
  if (!P.rivals) { useProto.getState().patch({ rivals: newRivals(seed, run.tick) }); return; }
  let rv = P.rivals;
  if (run.tick <= rv.t) { if (run.tick < rv.t - 5) useProto.getState().patch({ rivals: { ...rv, t: run.tick } }); return; }
  const now = new Date();
  const markets = Object.values(marketById).filter((m) => m.tradable && run.prices[m.id] > 0 && (m.synthetic || !SESSIONS[m.id] || !!sessionOpen(m.id, now))).map((m) => m.id);
  const moves: Record<string, number> = {};
  for (const id of markets) { const h = liveHistoryOf(id).slice(-30); moves[id] = h.length >= 10 ? Math.sign(h[h.length - 1] - h[0]) : 0; }
  const out = stepRivals(rv, run.tick, run.prices, moves, markets);
  rv = out.state;
  const log = out.events.length ? [...out.events, ...P.rivalLog].slice(0, 12) : P.rivalLog;
  useProto.getState().patch({ rivals: rv, rivalLog: log });
  for (const e of out.events) rivalSay(e, g, say);
}

function rivalSay(e: RivalEvent, g: GameState, say: Say): void {
  const P = useProto.getState();
  const d = rivalById[e.id];
  const run = g.run;
  if (e.kind === 'bust') {
    if (P.scenes.length === 0) say(`[숲 단타방] ${d.name} 파산. 「${e.line}」`, 5000);
    return;
  }
  if (P.scenes.length > 0 || P.tab !== 'phone') return;
  const mine = run.positions[e.market];
  // 내 판의 반대편에 들어왔다
  if (e.kind === 'open' && mine && mine.dir !== e.dir && run.tick - st.oppSaidAt >= 30) {
    st.oppSaidAt = run.tick;
    say(`[숲 단타방] ${d.name}, 네 반대편에 ${mName(e.market)} ${dirWord(e.dir)} ${e.lev}배. 「${e.line}」 둘 중 하나는 운다.`, 5500);
    return;
  }
  // 라이벌의 청산(75초에 한 번)
  if (e.kind === 'liq' && run.tick - st.liqSaidAt >= 75) {
    st.liqSaidAt = run.tick;
    say(`[숲 단타방] ${d.name} ${mName(e.market)} ${e.lev}배 ${dirWord(e.dir)} 청산 −${comma(Math.abs(e.pnl))}. 「${e.line}」`, 4500);
  }
}

/** 내 판이 닫힌 뒤 라이벌 한 명이 한마디(이긴 판, 진 판 가운데 크게 움직인 것만: 넣은 돈만큼 넘게 땄거나 반 넘게 잃었다, 11-28 결정). 결과 카드 밑에 */
export function rivalTaunt(pnl: number, roe: number, tick: number): string | null {
  const P = useProto.getState();
  if (!P.rivals || !(pnl > 0 ? isBigWin(roe) : isBigLoss(roe))) return null;
  const ids = Object.keys(P.rivals.r);
  const d = rivalById[ids[tick % ids.length]];
  const xs = pnl > 0 ? d.lines.vsWin : d.lines.vsLoss;
  return `${d.name}: ${xs[tick % xs.length]}`;
}
