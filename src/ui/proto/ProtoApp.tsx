import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto, type Tab } from './protoStore';
import { homeSummary, currentGoal, goalAt, perSettle, debtLine, GOAL_COUNT, isNearLiq, perSec, rateTxt, lifeNo, hamsterMath } from './model';
import { tensionOf, dangerOf } from './tension';
import { awayMoney } from './away';
import { liveHistoryOf } from '../priceHistory';
import { startWatch, SAVINGS_STEPS, savingsStep, say } from './watch';
import { FORCE_NUDGE } from './roll';
import { startHistory } from '../priceHistory';
import { Lot, useOpenPositions } from './Lot';
import { MapTab, PhoneTab } from './Tabs';
import { EndingFlow } from './Ending';
import { CutIn } from './CutIn';
import { Money } from './Money';
import { Prologue, prologueSeen } from './Prologue';
import { endPrologue } from './dev';
import { ProfitPrompt } from './ProfitPrompt';
import { WalletSheet } from './Wallet';
import { DayNoteSheet } from './NewsSheet';
import { RankBoard, RankUnlockCheer } from './RankingBoard';
import { ForestBoard } from './ForestBoard';
import { NameSign } from './NameSign';
import { startRanking } from './ranking';
import { dayBars } from './daynote';
import { tutorialEnd } from './tutorial';
import { isFast, isCheat } from './config';
import { clone } from '../../engine/game';
import { comma } from '../../engine/util';
import { interestDue, lenderDebtTotal, ownedCoins, walletValue } from '../../engine/selectors';
import { ledgerGoal } from './ledger';
import { has } from '../../engine/skilltree';
import { useUI } from '../uiStore';
import { forecast } from '../../engine/settlement';
import { balance, DEBT_IDS } from '../../engine/data';
import { Acorn, RowIcon } from './art';
import { LiveBadge } from '../../net/hlDirect/LiveBadge';
import { SoundBtn, SoundLab, useAudioDirector } from './AudioUi';
import { pdev, isLite } from './config';
import { LiteHud } from './lite/LiteHud';
import { LiteLoan } from './lite/LiteLoan';
import { LiteManga } from './lite/LiteManga';
import { MangaCut } from './lite/MangaCut';
import { LiteCuts } from './lite/LiteCuts';
import { LiteSeqHost } from './lite/LiteManga';
import { mangaSeen } from './lite/liteDev';
import { clockText, useClock, useCountUp, useFx, reduced } from './fx';
import { guideStep, allowedEl, type Guide } from './guided';
import { nextTierCost } from '../../engine/equipment';
import { EXTRA_WHEEL } from './model';
import { HomeBurst, HomePops, SecondWind, usePosPops } from './Juice';
import './proto.css';
import { useStockUnlock } from './stockUnlock';
import { StockTab } from './StockTab';

const TABS: { id: Tab; label: string; col: string }[] = [
  // 탭 셋(U-29·U-30): 집이 가운데(늘 한 단 높다). 지도와 거래소는 이야기 사건으로 열린다.
  { id: 'map', label: '지도', col: '#F3E7C6' },
  { id: 'lot', label: '집', col: '#E9C99A' },
  { id: 'phone', label: '거래소', col: '#9AD0C2' },
];
/** 마을 장부는 기존 대출 동선의 map 탭을 사용한다. */
const LITE_TABS: { id: Tab; label: string; col: string }[] = [
  { id: 'phone', label: '거래', col: '#9AD0C2' },
  { id: 'map', label: '마을', col: '#F3E7C6' },
];
/** 증권 탭(라이트): 빚을 한 번 다 갚으면 생긴다(stockUnlock.ts). 열린 뒤에는 대출 옆에 붙는다 */
const STOCK_TAB: { id: Tab; label: string; col: string } = { id: 'stock', label: '주식', col: '#C9DDF2' };
/** 탭 그림(GPT, docs/art/v5/ui/pair_icons.png): 지도와 거래소. 집은 아직 코드 그림 */
/** 라이트에서 집 탭으로 가라는 말(장면 끝, 고르는 단추 등)은 거래소로(폰이 없으면 지도로) 바꿔 듣는다 */
// U-63: 라이트의 'map' 은 대출 탭이다. 지도로 가라는 말(사무소로 간다, 갚으러 간다)은 그대로 대출 탭으로
const liteTab = (t: Tab, futuresOpen: boolean): Tab => (isLite && t === 'lot' ? (futuresOpen ? 'phone' : 'map') : t);
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function Hud() {
  const g = useGame((s) => s.g);
  const tab = useProto((s) => s.tab);
  const goalIdx = useProto((s) => s.goalIdx);
  const everOpened = useProto((s) => s.everOpened);
  const waiting = useProto((s) => s.waiting);
  const loanTaken = useProto((s) => s.loanTaken);
  const flags = { everOpened, waiting, loanTaken };
  const now = useClock();
  const run = g.run;
  const ps = perSettle(g);
  const gi = currentGoal(g, goalIdx, flags);
  const fc0 = forecast(g);
  // 빚이 0 이면 남은 튜토리얼 목표(첫 포지션 · 첫 상환)는 뜻이 없다: 장부가 깨끗하다고만 적는다(U-39 ⑧)
  const goal0 = gi < GOAL_COUNT && lenderDebtTotal(run) > 0 ? goalAt(g, gi, flags) : null;
  // 튜토리얼 목표가 끝나면 오소리 장부가 목표다(U-38): 5만을 갚을 때마다 금박 도장 하나, 이자가 얼마 주는지도 같이
  const lg = goal0 ? null : ledgerGoal(g);
  const seenP = useProto((st) => st.seen);
  // 빚 없는 생을 이어 가는 동안([계속한다], U-40): 모은 돈의 다음 고비가 목표다. 다 넘으면 언제든 닫을 수 있다고만 적는다
  const sv = seenP.continued && lenderDebtTotal(run) === 0 ? savingsStep(seenP) : -1;
  const goalSave = sv >= 0 && sv < SAVINGS_STEPS.length ? { label: '빚 없이 모은 돈', cur: Math.min(Math.floor(run.cash), SAVINGS_STEPS[sv]), need: SAVINGS_STEPS[sv] } : null;
  const otherDebt = lenderDebtTotal(run) - run.debts.shark1.principal;
  const goal: { label: string; cur: number; need: number; sub?: string } | null = goal0 ?? (lg ? { label: lg.label, cur: lg.cur, need: lg.need, sub: `이자 −${comma(lg.cut)}` } : goalSave);
  // 손에 든 돈으로 지금 갚으면 금박 도장 막대가 어디까지 차는가(U-41): 다음 정산에 낼 돈은 남겨 두고 센다. 거래로 딴 돈이 장부에 얼마나 가까운지가 집에서 보인다
  const spare = lg ? Math.max(0, Math.min(lg.need - lg.cur, Math.floor(run.cash - (fc0.interest + fc0.living + fc0.wages)))) : 0;
  const ghost = lg && spare >= 1000 ? Math.min(1, (lg.cur + spare) / lg.need) : null;
  const goalEnd = sv >= SAVINGS_STEPS.length ? '100만 도토리 달성, 사무소에서 언제든 은퇴할 수 있어요' : otherDebt > 0 ? `오소리 완납, 다른 빚 ${comma(otherDebt)}` : '남은 빚 0, 완납';
  const interest = (['bank', 'capital', 'shark1', 'shark2'] as const).reduce((a, id) => a + interestDue(g, id), 0);
  const lot = tab === 'lot';
  // 열린 포지션 전부의 손익(U-47): 지금 정리하면 늘거나 줄 돈의 합. 거래소 밖에서도 머리에 보인다
  const openPs = useOpenPositions();
  const openSum = openPs.reduce((a, p) => a + p.net, 0);
  const [brk, setBrk] = useState(() => pdev === 'wallet' && /pbrk=1/.test(window.location.search));
  const fc = forecast(g);
  const rd = (n: number) => comma(Math.round(n));
  const sec = (n: number) => rateTxt(perSec(n, run));
  const hasWheel = ownedCoins(run).length > 0;
  const rate = run.effects.find((e) => e.type === 'rateMultiplier') ?? null;
  // 알바를 들인 순간(U-43 사용자: "알바 고용하고 하면 초당 얼마 버는지 시각화 제대로 좀"): 초당 칩 옆에 "초당 +0 → +n"(알바 한 마리가 1초에 남기는 돈 = 캐서 판 돈 − 일당, 판의 칸과 같은 엔진 값)
  const staffedN = (run.coinWheels.DTC?.staffed ? 1 : 0) + run.equipment.filter((u) => u.staffed).length;
  const prevStaffed = useRef(staffedN);
  const prevGen = useRef(g.family.generation);
  const [hire, setHire] = useState<{ k: number; t: string } | null>(null);
  useEffect(() => {
    const was = prevStaffed.current;
    prevStaffed.current = staffedN;
    // 새 생이 알바 둘을 데리고 시작할 때(U-46)는 "알바를 들였다"가 아니다
    const newLife = prevGen.current !== g.family.generation; prevGen.current = g.family.generation;
    if (newLife || staffedN <= was) return;
    // 초당 칩은 들어오는 돈만 센다(U-46): 알바 한 마리만큼 오른다
    const one = perSec(hamsterMath(g).sold, g.run);
    setHire((h) => ({ k: (h?.k ?? 0) + 1, t: `초당 +${rateTxt(one * was)} → +${rateTxt(one * staffedN)}` }));
    const t = window.setTimeout(() => setHire(null), 2400);
    return () => window.clearTimeout(t);
  }, [staffedN, g.family.generation]);
  return (
    <header className={'pr-hud' + (lot ? ' over' : '') + (tab === 'phone' ? ' tight' : '')}>
      <div className="r1">
        <div className="lt">
          <div className="clock">{clockText(now)} <SoundBtn /><LiveBadge /></div>
          {debtLine(g) > 0 && <div className="debt" data-hl="debt"><b>빚 {comma(debtLine(g))}</b><span key={interest} className={'int' + (run.settleNo > 0 || loanTaken ? ' bumped' : '')}>정산마다 이자 {comma(interest)}</span>{rate && <span className="hike">변동금리 {rate.multiplier}배, {rate.remaining}회 남음{run.debts.shark1.inherited > 0 ? ' (엄마 빚 빼고)' : ''}</span>}{fc.living > 0 && <span>생활비 {rd(fc.living)}</span>}</div>}
        </div>
        <DevBar />
        <div className="acorn">
          <div className="n" data-hl="acorn"><Money value={run.cash} perSec={perSec(fc.mined, run)} /><i id="pr-acorn-ic"><Acorn size={26} /></i></div>
          {/* 초당 칩(U-46 사용자: "초당 −275란 말 이상하네… 정산은 20초마다니까"): 1초마다 실제로 들어오는 돈만. 나가는 돈은 정산 때 한 번에 — 정산 막대 옆 「정산 때 −Y」. 한 정산에 버는 돈이 낼 돈에 못 미치면 붉게 */}
          <button className={'ps' + (ps < 0 ? ' neg' : '') + (brk ? ' open' : '')} aria-expanded={brk} data-ps data-hl="ps" onClick={() => setBrk((b) => !b)}>초당 +{rateTxt(perSec(homeSummary(g).mined, run))} <i>{brk ? '▴\uFE0E' : '▾\uFE0E'}</i>{hire && <b key={hire.k} className="hireburst" data-hireburst>{hire.t}</b>}</button>
 {openPs.length > 0 && tab !== 'phone' && <button className={'hpos ' + (openSum >= 0 ? 'up' : 'down')} data-hudpos={Math.round(openSum)} onClick={() => useProto.getState().setTab('phone')} aria-label={`열린 포지션 ${openPs.length}개 손익 합계, 거래소로`}>포지션 {openPs.length > 1 ? `${openPs.length}개 ` : ''}{openSum >= 0 ? '+' : '−'}{comma(Math.abs(Math.round(openSum)))}</button>}
          {hasWheel && <button className="walbtn" data-hl="wallet" onClick={() => useProto.getState().patch({ wallet: true })} aria-label="콜드월렛 열기"><Acorn size={15} />지갑 {comma(Math.round(walletValue(run)))}</button>}
        </div>
      </div>
      {brk && (
        <div className="brk" role="status"><i>초당</i> 알바 채굴 <b className="up">+{sec(fc.mined)}</b><br /><i>정산 때</i> 이자 {rd(fc.interest)} + 생활비 {rd(fc.living)}{fc.wages > 0 ? <> + 일당 {staffedN}마리 {rd(fc.wages)}</> : null} = <b className="dn">−{rd(fc.interest + fc.living + fc.wages)}</b></div>
      )}
      {lot && (
        <>
          <div key={'g' + gi + (lg ? ':' + Math.floor(lg.cur / lg.need) : '')} className="goal" data-hl="goal" role="progressbar" aria-valuenow={goal?.cur ?? 1} aria-valuemax={goal?.need ?? 1} aria-label="목표">
            {ghost !== null && <div className="fill ghost" data-ghost style={{ width: `${ghost * 100}%` }} />}
            <div className="fill" style={{ width: goal ? `${(goal.cur / goal.need) * 100}%` : '100%' }} />
            <span><small>목표</small> {goal ? goal.label : goalEnd}</span>{goal && <em>{ghost !== null ? <i className="gsub gh">{ghost >= 1 ? '갚으면 황금 도토코인' : `손에 +${comma(spare)}`}</i> : goal.sub && <i className="gsub">{goal.sub}</i>}{comma(goal.cur)}/{comma(goal.need)}</em>}
          </div>
          {/* 정산 읽기는 하나(U-48): 집 판의 정산 막대(U-47)가 "다음 수금 0:42"와 낼 돈을 말한다. 머리의 옛 「정산 때 −Y  0:39」 띠는 뺐다 */}
        </>
      )}
    </header>
  );
}

function LiteTabIcon({ tab, locked }: { tab: Tab; locked: boolean }) {
  return (
    <svg width={locked ? 20 : 24} height={locked ? 20 : 24} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {locked ? <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>
        : tab === 'map' ? <path d="m2 11 10-8 10 8M5 10v10h14V10M10 20v-6h4v6M15 6V3h3v5" />
        : tab === 'stock' ? <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M6 9h5m-5 5h3m5-1 2 2 3-5" /></>
        : <path d="M5 3h14v18l-3-2-4 2-4-2-3 2zM8 8h8m-8 4h5" />}
    </svg>
  );
}

function TabBar() {
  const tab = useProto((s) => s.tab);
  const setTab = useProto((s) => s.setTab);
  const un = useProto((s) => s.everUnlocked);
  const visited = useProto((s) => s.visited);
  const g = useGame((s) => s.g);
  const waiting = useProto((s) => s.waiting);
  const cheer = useProto((s) => !!s.cheer);
  const pos = useOpenPositions();
  const [shake, setShake] = useState<string | null>(null);
  const point = useProto((s) => s.pointTab);
  const force = useProto((s) => s.forceTrade);
  const stockOpenNow = useStockUnlock((s) => s.open);
  const open = (id: Tab) => (id === 'stock' ? stockOpenNow : id === 'lot' || isLite || !!un[id]);
  const near = pos.find((p) => isNearLiq(p));
  const overdue = DEBT_IDS.some((id) => g.run.debts[id].overdue > 0);
  const badge = (id: Tab): { t: string; hot: boolean } | null => {
    // 방금 크게 땄다(U-41): 집이 들썩이는 동안 집 탭에 꼬리표
    if (id === 'lot' && tab !== 'lot' && cheer) return { t: '잔치 중', hot: false };
    if (id === 'lot' && tab !== 'lot') return { t: mmss(Math.max(0, g.run.settleIn)), hot: g.run.settleIn <= 10 };
    if (id === 'phone' && near) return { t: `▼청산 ${near.liqDistPct.toFixed(1)}%`, hot: true };
    // 청산이 지난 1분 폭의 세 배 안으로 들어오면 탭 꼬리표가 붉어진다(U-39 ①). 여러 종목을 들면(U-47) 가장 급한 것으로 재고, 꼬리표는 손익 합
    const tight = pos.some((p) => ['tight', 'edge'].includes(tensionOf(p.liqDistPct, liveHistoryOf(p.market)).reach));
    if (id === 'phone' && pos.length > 1) { const sum = pos.reduce((a, p) => a + p.net, 0); const a = Math.abs(sum); return { t: `${sum >= 0 ? '▲+' : '▼−'}${a >= 10000 ? `${+(a / 10000).toFixed(1)}만` : comma(Math.round(a))}${tight ? ' !' : ''}`, hot: tight }; }
    if (id === 'phone' && pos.length && tight) return { t: `${pos[0].netRoe >= 0 ? '▲+' : '▼−'}${Math.abs(pos[0].netRoe).toFixed(0)}% !`, hot: true };
    if (id === 'phone' && pos.length) return { t: `${pos[0].netRoe >= 0 ? '▲+' : '▼−'}${Math.abs(pos[0].netRoe).toFixed(0)}%`, hot: false };
    if (id === 'map' && waiting) return { t: '사무소', hot: true };
    if (id === 'map' && overdue) return { t: '연체', hot: true };
    return null;
  };
  return (
    <nav className={'pr-tabs' + (isLite ? ' three' : '')} aria-label="탭">
      {(isLite ? [...LITE_TABS, STOCK_TAB] : TABS).map((t) => {
        const ok = open(t.id);
        const on = tab === t.id;
        const b = ok && !isLite ? badge(t.id) : null;
        return (
          <button key={t.id} data-tab={t.id} data-hl={t.id === 'map' ? 'tabMap' : undefined} className={'st' + (t.id === 'lot' ? ' home' : '') + (on ? ' on' : '') + (ok ? '' : ' lock') + (shake === t.id ? ' no' : '') + (point === t.id && ok && !on ? ' point' : '') + (force && t.id === 'map' ? ' dim' : '')} aria-current={on ? 'page' : undefined}
            onClick={() => { if (useProto.getState().scenes.length > 0) return; /* 장면이 떠 있거나 뜨려는 중(U-55): 닫을 때까지 탭은 바뀌지 않는다 */ if (ok && force && t.id === 'map') { say(FORCE_NUDGE); setShake(t.id); window.setTimeout(() => setShake(null), 400); return; } if (ok) setTab(t.id); else { if (t.id === 'stock') say('잠겨 있습니다.'); setShake(t.id); window.setTimeout(() => setShake(null), 400); } }} aria-label={ok ? t.label : t.id === 'stock' ? '주식 잠김' : '잠긴 탭'}>
            {on && <i className="base" />}
            <span className="c" style={ok && !isLite ? { background: t.col } : undefined}>{isLite
              ? <LiteTabIcon tab={t.id} locked={!ok} />
              : ok ? <RowIcon kind={t.id as 'lot' | 'phone' | 'map'} size={t.id === 'lot' ? 44 : on ? 38 : 32} /> : '?'}</span>
            <small>{ok ? t.label : ''}</small>
            {!isLite && ok && !visited[t.id] && <i className="dot" />}
            {b && <i className={'bdg' + (b.hot ? ' hot' : '')}>{b.t}</i>}
          </button>
        );
      })}
    </nav>
  );
}

/** 강제 청산: 장면 흔들림 + 붉은 '청산' 도장(대 등급) */
function LiqStamp({ onShake }: { onShake: () => void }) {
  const [hit, setHit] = useState<{ k: number; name: string; lost?: number; lev?: number } | null>(null);
  const legend = useGame((s) => has(s.g, 'B4'));
  // 같은 순간 이긴 판의 상자가 떠 있으면(U-55) 도장은 상자 밑으로 내려 찍는다: 상자는 위(30%), 도장은 아래 — 둘 다 읽힌다
  const both = useProto((s) => !!s.burst);
  useFx((e) => {
    if (e.kind !== 'liq') return;
    setHit((h) => ({ k: (h?.k ?? 0) + 1, name: e.market, lost: e.lost, lev: e.lev }));
    if (!reduced()) onShake();
    window.setTimeout(() => setHit(null), 1800);
  });
  if (!hit) return null;
  return (
    <div key={hit.k} className={'pr-liq' + (both ? ' low' : '')} data-liq-low={both ? 1 : undefined} aria-live="assertive">
      <div className={'stamp' + (legend ? ' legend' : '')}>청산</div>
      {hit.lost !== undefined && hit.lost > 0 && <b className="lost" data-liq-lost={hit.lost}>−{comma(hit.lost)}</b>}
      <p>{legend ? `${hit.name} ${hit.lev ? `${hit.lev}배 ` : ""}청산이 전설로 남았다` : `${hit.name}${hit.lev ? ` ${hit.lev}배` : ''} 포지션이 강제로 청산됐다`}</p>
    </div>
  );
}

function DevBar() {
  const setGame = useGame((s) => s.setGame);
  if (!isCheat) return null;
  const mut = (f: (g: ReturnType<typeof clone<ReturnType<typeof useGame.getState>['g']>>) => void) => { const g = clone(useGame.getState().g); f(g); setGame(g); };
  return (
    <div className="pr-dev" aria-label="개발 단추">
      <b>FAST {balance.settlement.intervalSec}s</b>
      <span>
        <button onClick={() => mut((g) => { g.run.cash += 100000; g.run.minedValue += 100000; })}>+10만</button>
        <button onClick={() => mut((g) => { g.run.settleIn = 1; })}>정산</button>
      </span>
    </div>
  );
}

/** 알림 장의 바깥(어두운 자리)을 눌러도 닫힌다(U-46): 뜬 지 0.6초 안의 탭은 받지 않는다(연타하던 손가락이 닫아 버리지 않게) */
let noticeAt = 0;
const backdropOk = (): boolean => performance.now() - noticeAt > 600;
function useNoticeShown(on: boolean): void { useEffect(() => { if (on) noticeAt = performance.now(); }, [on]); }

/** 자리를 비운 사이(U-39 ④): 돌아왔을 때 한 장. 엔진이 따라잡은 기록(포지션은 전부, 정산은 2번까지)을 그대로 읽는다. */
function AwayNote() {
  const a = useProto((s) => s.away);
  const scene = useProto((s) => s.scenes.length > 0);
  const over = useGame((s) => s.g.run.over);
  // 청산 임박 게이트(watch.ts): 판이 청산 쪽으로 가는 동안에는 보고서를 미룬다(거래 단추를 가린다)
  const near = useProto((s) => s.nearLiq);
  useNoticeShown(!!a && !scene && !over && !near);
  if (!a || scene || over || near) return null;
  const close = () => { useProto.getState().patch({ away: null }); useGame.setState((s) => ({ net: { ...s.net, away: null } })); };
  return (
    <div className="pr-notice pr-away" role="dialog" aria-label="자리를 비운 사이" data-away onClick={(e) => { if (e.target === e.currentTarget && backdropOk()) close(); }}>
      <div className="box">
        <h3>{a.title}</h3>
        {a.note && <p className="col"><b>추심원의 쪽지</b>「{a.note}」</p>}
        {a.left.length > 0 && <p className="sub">나갈 때 열어 둔 포지션: {a.left.join(', ')}{a.stillOpen > 0 ? `. 아직 ${a.stillOpen}개 열려 있다` : ''}</p>}
        {a.rows.length > 0 && (
          <div className="rows">
            {a.rows.map((r) => <div key={r.key} className={'rw ' + r.tone}><span>{r.text}{r.after && <small>{r.after}</small>}</span>{r.amount !== null && <b>{awayMoney(r.amount)}</b>}</div>)}
          </div>
        )}
        {a.rows.length === 0 && !a.note && <p className="sub">시세만 움직였다.</p>}
        <div className="sum"><span>가진 돈 <b className={a.cashDelta >= 0 ? 'up' : 'dn'}>{awayMoney(a.cashDelta)}</b></span><span>빚 <b className={a.debtDelta > 0 ? 'dn' : 'up'}>{awayMoney(a.debtDelta)}</b></span></div>
        <button className="buy on wide" data-away-ok onClick={close}><span>확인</span></button>
      </div>
    </div>
  );
}

/** 첫 주문 전표의 뒷면(U-31 → U-44): 튜토리얼 끝을 게임 밖 알림 대신 세상 안의 전표로 말한다. 방금 그 시세는 체험용으로 짜 둔 것이었고, 다음 주문부터는 실제 시세다. */
function TutorialNotice() {
  const on = useProto((s) => s.tutorial === 'notice');
  const scene = useProto((s) => s.scenes.length > 0);
  const net = useGame((s) => s.net);
  useNoticeShown(on && !scene);
  if (!on || scene) return null;
  const live = net.source === 'hl' && !net.fallback;
  return (
    <div className="pr-notice" role="dialog" aria-label="첫 주문 전표 뒷면" data-notice onClick={(e) => { if (e.target === e.currentTarget && backdropOk()) tutorialEnd(); }}>
      <div className="box rcpt">
        <h3>첫 주문 전표 <small>뒷면</small></h3>
        {/* U-46 사용자: "재생 종료라는 말은 대체 뭐임." — 쉬운 말로 그대로 적는다 */}
        <p><b>첫 주문용 시세였습니다.</b></p>
        <p>롱에는 내리는 시세를, 숏에는 오르는 시세를 붙였습니다.</p>
        <i className="rstamp" aria-hidden="true">첫 주문용</i>
        <p className="sub">{live ? <>다음 주문부터 실제 시세로 움직입니다.</> : <>다음 주문부터 연습 시세로 움직입니다.<br />실제 시세가 안 들어오고 있습니다.</>}</p>
        <button className="buy on wide" data-notice-ok onClick={tutorialEnd}><span>전표를 넣는다</span></button>
      </div>
    </div>
  );
}

/** 이끄는 길(U-46, guided.ts): 지금 걸음. 첫 생의 튜토리얼이 끝나면 null */
function useGuide(): Guide | null {
  const g = useGame((s) => s.g);
  const P = { prologue: useProto((s) => s.prologue), tutorial: useProto((s) => s.tutorial), tab: useProto((s) => s.tab), waiting: useProto((s) => s.waiting), loanTaken: useProto((s) => s.loanTaken), forceTrade: useProto((s) => s.forceTrade), panelOpen: useProto((s) => s.panelOpen) };
  const r = g.run;
  const extras = r.equipment.filter((u) => u.tier === EXTRA_WHEEL);
  // 라이트: 이끄는 길은 첫 대출 한 걸음뿐(추심원 → 사무소 → 빌리기). 그 뒤 첫 판은 날다람쥐 길잡이가 맞춰 준다(FRX 첫 실전 카드는 U-68 에 뺐다)
  if (isLite) return P.loanTaken || P.prologue || !P.waiting ? null : { step: 'borrow', allow: ['[data-borrow="shark1"]', '[data-choice="go"]', '[data-tab="map"]', '[data-loan]'] };
  return guideStep({ life: lifeNo(g), ...P, momStaffed: !!r.coinWheels.DTC?.staffed, extras: extras.length, extrasStaffed: extras.filter((u) => u.staffed).length, canPlace: r.cash >= nextTierCost(r, EXTRA_WHEEL) });
}

export function ProtoApp() {
  const tab0 = useProto((s) => s.tab);
  const futOpen = useGame((s) => s.g.run.futures.open);
  const tab = liteTab(tab0, futOpen);
  // 라이트: 집 탭으로 가라는 말이 오면 저장된 탭도 바로 고친다(그 사이 한 번은 위의 liteTab 이 막는다)
  useEffect(() => {
    if (tab === tab0) return;
    useProto.getState().setTab(tab);
  }, [tab, tab0]);
  const toast = useProto((s) => s.toast);
  const prologue = useProto((s) => s.prologue);
  const [skip] = useState(() => (isLite ? mangaSeen() : prologueSeen()));
  const openPos = useOpenPositions();
  const pc = useGame((s) => s.g.settings.priceColors);
  const dark = openPos.some((p) => isNearLiq(p));
  // 심장 소리: 청산 임박, 또는 청산이 지난 1분 폭의 세 배 안으로 들어왔을 때(U-39 ①)
  const tense = openPos.some((p) => ['tight', 'edge'].includes(tensionOf(p.liqDistPct, liveHistoryOf(p.market)).reach));
  // 청산까지 얼마나 왔나(U-48): 가장 급한 포지션 기준. 0.3 을 넘으면 화면 가장자리가 붉어지고, 0.7 을 넘으면 박동한다(어느 탭에서든)
  const danger = openPos.reduce((a, p) => Math.max(a, dangerOf(p.liqDistPct, p.lev, balance.trading.maintenanceRate as number)), 0);
  // 심장 소리는 청산이 가까울수록 빨라진다(U-49)
  useAudioDirector(dark || tense, danger);
  usePosPops();
  const vig = danger > 0.3 ? Math.min(1, (danger - 0.3) / 0.6) : 0;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { startHistory(); startWatch(); startRanking(); }, []);
  // 이끄는 길(U-46): 열린 한 가지 말고는 눌러도 아무 일이 없다(그 대신 열린 쪽이 한 번 반짝인다). 누르기 · 끌기 · 클릭을 잡는 쪽(capture)에서 막는다
  const guide = useGuide();
  const guideRef = useRef<Guide | null>(guide);
  guideRef.current = guide;
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let pulseT: number | undefined;
    const block = (e: Event) => {
      const gd = guideRef.current;
      if (!gd || allowedEl(e.target as Element, gd)) return;
      e.stopPropagation(); e.preventDefault();
      if (e.type !== 'click') return;
      for (const t of Array.from(el.querySelectorAll(gd.allow.join(',')))) { t.classList.remove('g-pulse'); void (t as HTMLElement).offsetWidth; t.classList.add('g-pulse'); }
      window.clearTimeout(pulseT);
      pulseT = window.setTimeout(() => el.querySelectorAll('.g-pulse').forEach((t) => t.classList.remove('g-pulse')), 700);
      if (gd.step === 'phone' && useProto.getState().forceTrade) say(FORCE_NUDGE);
    };
    const kinds = ['pointerdown', 'pointerup', 'click'] as const;
    for (const k of kinds) el.addEventListener(k, block, { capture: true });
    return () => { for (const k of kinds) el.removeEventListener(k, block, { capture: true }); };
  }, []);
  // 열린 것에 표시(g-ok): 흐리게 하는 규칙에서 빠진다
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mark = () => { el.querySelectorAll('.g-ok').forEach((t) => t.classList.remove('g-ok')); const gd = guideRef.current; if (gd) el.querySelectorAll(gd.allow.join(',')).forEach((t) => t.classList.add('g-ok')); };
    mark();
    const t = window.setInterval(mark, 250);
    return () => window.clearInterval(t);
  }, []);
  // 자동 플레이 검증용 읽기 전용 창(&e2e=1): 상태를 읽기만 한다. 바꾸는 길은 없다.
  useEffect(() => {
    if (!/[?&]e2e=1/.test(window.location.search)) return;
    (window as unknown as { __fofRead?: () => unknown }).__fofRead = () => {
      const g = useGame.getState().g, r = g.run, P = useProto.getState();
      return { cash: r.cash, settleNo: r.settleNo, settleIn: r.settleIn, mined: r.minedValue, taps: r.stats.laborTaps ?? 0, wheels: Object.keys(r.coinWheels), equip: r.equipment.map((u) => u.tier), staffed: (r.coinWheels.DTC?.staffed ? 1 : 0) + r.equipment.filter((u) => u.staffed).length, speed: useGame.getState().speed, waiting: P.waiting, loanTaken: P.loanTaken, tutorial: P.tutorial, interest: (['bank', 'capital', 'shark1', 'shark2'] as const).reduce((a, id) => a + interestDue(g, id), 0), overdue: r.debts.shark1.overdue, wheelTag: r.coinWheels.DTC?.tagBy ?? null, last: r.lastSettlement, over: r.over,
        fut: r.futures, pos: Object.values(r.positions).map((p) => ({ m: p.market, dir: p.dir, lev: p.lev, margin: p.margin0 })), debts: Object.fromEntries(Object.entries(r.debts).map(([k, v]) => [k, v.principal])), friend: r.friends.squirrel.debt,
        gen: g.family.generation, han: g.family.han, estate: g.estate?.step ?? null, lastClose: r.lastClose, tab: P.tab, unlocked: P.everUnlocked, scene: P.scenes[0]?.id ?? null, prologue: P.prologue, prices: r.prices, stamps: r.stats.stamps ?? 0, walletOn: P.wallet,
        repaid: r.stats['repaid.shark1'] ?? 0, gold: g.family.gold ?? 0, skill: g.family.skill ?? {}, runSkill: r.skill ?? {}, seen: Object.keys(P.seen), marginCall: r.marginCall ?? null, liqs: r.stats.liqCount ?? 0, cause: r.bankruptcy?.cause ?? null, ending: g.pendingEnding?.title ?? null, endingId: g.pendingEnding?.id ?? null, tradeUi: useUI.getState().trade,
        think: P.think?.text ?? null, forceTrade: P.forceTrade, pointTab: P.pointTab, toast: P.toast, rolled: P.rolled, rolledTaps: P.rolledTaps, claimWinRun: P.claimWinRun, claimLossRun: P.claimLossRun, cheer: P.cheer, tradeLife: P.tradeLife, claimWins: P.claimWins, paidLife: P.paidLife, dayNote: P.dayNote, day: Object.fromEntries(Object.keys(r.prices).map((k) => { const b = dayBars(k); return [k, [b.length, b[0]?.t ?? 0, b[b.length - 1]?.t ?? 0]]; })), posStops: Object.values(r.positions).map((p) => ({ m: p.market, sl: p.slRoe, tp: p.tpRoe, notional: p.notional, fees: p.feesPaid })), away: P.away, capOverdue: r.debts.capital.overdue, effects: r.effects.map((e) => e.type + ':' + e.multiplier + ':' + e.remaining), ledger: Object.keys(g.family.ledger), tick: r.tick, burst: P.burst ? { k: P.burst.k, word: P.burst.tier.word, lv: P.burst.tier.lv, how: P.burst.how ?? null, pnl: Math.round(P.burst.pnl) } : null };
    };
  }, []);
  // 흔들림: 감싸개만, 감쇠하는 사인 합(무작위 떨림 아님)
  const shake = () => root.current?.animate(
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const k = (1 - i / 8) ** 2; return { transform: `translate(${(10 * k * Math.sin(i * 1.7)).toFixed(1)}px, ${(7 * k * Math.sin(i * 2.3)).toFixed(1)}px) rotate(${(1.2 * k * Math.sin(i * 1.1)).toFixed(2)}deg)` }; }),
    { duration: 480, easing: 'linear' },
  );
  return (
    <div ref={root} className={'pr' + (isLite ? ' lite' : '') + (dark ? ' dark' : '') + ' tab-' + tab} data-pc={pc} data-guided={guide?.step ?? undefined} data-danger={vig > 0 ? vig.toFixed(2) : undefined}>
      {vig > 0 && !(isLite && tab === 'phone') && <i className={'pr-vig' + (danger >= 0.7 ? ' beat' : '')} aria-hidden="true" style={{ ['--v' as string]: vig.toFixed(3) }} />}
      {isLite ? <LiteHud /> : <Hud />}
      <main className="pr-main">
        <TabGuard key={tab}>
          {tab === 'lot' && !isLite && <Lot />}
          {tab === 'map' && (isLite ? <LiteLoan /> : <MapTab />)}
          {tab === 'phone' && <PhoneTab />}
          {tab === 'stock' && <StockTab />}
        </TabGuard>
        {/* 거래소에서는 알림이 차트 안의 말 자리로 간다(PhoneLane, U-46) — 종목 줄을 덮지 않게 */}
        {toast && tab !== 'phone' && <div className="pr-toast" role="status">{toast}</div>}
      </main>
      <TabBar />
      <CutIn />
      {(!isLite || tab !== 'phone') && <LiqStamp onShake={shake} />}
      {isLite && tab !== 'phone' && <MangaCut />}
      {isLite && <LiteCuts />}
      {isLite && <LiteSeqHost />}
      <SecondWind />
      <HomePops />
      <HomeBurst />
      <EndingFlow />
      <ProfitPrompt />
      <WalletSheet />
      <TutorialNotice />
      <AwayNote />
      <DayNoteSheet />
      <RankUnlockCheer />
      <RankBoard />
      <ForestBoard />
      <NameSign />
      {prologue && (isLite ? <LiteManga onDone={endPrologue} canSkip={skip} /> : <Prologue onDone={endPrologue} canSkip={skip} />)}
      {pdev === 'sounds' && <SoundLab />}
    </div>
  );
}

/** 라이트: 파산한 생은 엔딩 카드 앞에 절망의 표제지(lite/liteBeats.ts) */

/** 한 탭의 화면이 그리다 넘어져도 게임 전체가 까맣게 꺼지지 않게(회차 13: 거래소가 넘어지면 화면이 통째로 꺼졌다).
 *  넘어지면 그 자리에 한 줄과 [다시 켜기]. 탭을 바꾸면 새로 그린다(key). 돈과 포지션은 엔진에 있어 그대로다 */
class TabGuard extends Component<{ children: ReactNode }, { down: number }> {
  state = { down: 0 };
  static getDerivedStateFromError() { return { down: 1 }; }
  componentDidCatch(e: unknown) { console.error('tab', e); }
  render() {
    if (!this.state.down) return this.props.children;
    return (
      <div className="pr-tabdown" role="alert">
        <p>화면이 잠깐 멈췄다. 돈과 포지션은 그대로다.</p>
        <button onClick={() => this.setState({ down: 0 })}>다시 켜기</button>
      </div>
    );
  }
}
