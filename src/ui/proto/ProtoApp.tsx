import '@fontsource/jua/korean-400.css';
import '@fontsource/jua/latin-400.css';
import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto, type Tab } from './protoStore';
import { isNearLiq } from './model';
import { tensionOf, dangerOf } from './tension';
import { awayMoney } from './away';
import { liveHistoryOf } from '../priceHistory';
import { startWatch, say } from './watch';
import { startHistory } from '../priceHistory';
import { useOpenPositions } from './openPositions';
import { PhoneTab } from './Tabs';
import { EndingFlow } from './Ending';
import { CutIn } from './CutIn';
import { endPrologue } from './dev';
import { ProfitPrompt } from './ProfitPrompt';
import { DayNoteSheet } from './NewsSheet';
import { PhoneInbox } from './lite/PhoneInbox';
import { RankBoard, RankUnlockCheer } from './RankingBoard';
import { ForestBoard } from './ForestBoard';
import { NameSign } from './NameSign';
import { startRanking } from './ranking';
import { startPresence } from './presence';
import { dayBars } from './daynote';
import { comma } from '../../engine/util';
import { interestDue } from '../../engine/selectors';
import { inAct2 } from '../../engine/act2';
import { useUI } from '../uiStore';
import { balance } from '../../engine/data';
import { SoundLab, useAudioDirector } from './AudioUi';
import { pdev } from './config';
import { LiteHud } from './lite/LiteHud';
import { LiteLoan } from './lite/LiteLoan';
import { LiteManga } from './lite/LiteManga';
import { MangaCut } from './lite/MangaCut';
import { LiteCuts } from './lite/LiteCuts';
import { LiteSeqHost } from './lite/LiteManga';
import { mangaSeen } from './lite/liteDev';
import { useFx, reduced } from './fx';
import { HomeBurst, HomePops, SecondWind, usePosPops } from './Juice';
import './proto.css';
import { useStockUnlock } from './stockUnlock';
import { StockTab } from './StockTab';
import { StockWatch } from './stockWatch';

/** 마을 장부는 기존 대출 동선의 map 탭을 사용한다. */
const LITE_TABS: { id: Tab; label: string }[] = [
  { id: 'phone', label: '거래' },
  { id: 'map', label: '마을' },
];
/** 증권 탭: 빚을 한 번 다 갚으면 생긴다(stockUnlock.ts). 열린 뒤에는 대출 옆에 붙는다 */
const STOCK_TAB: { id: Tab; label: string } = { id: 'stock', label: '주식' };
/** 집 탭은 없다: 집 탭으로 가라는 말(장면 끝, 고르는 단추 등)은 거래소로(폰이 없으면 대출 탭으로) 바꿔 듣는다 */
// U-63: 'map' 은 대출 탭이다. 지도로 가라는 말(사무소로 간다, 갚으러 간다)은 그대로 대출 탭으로
const liteTab = (t: Tab, futuresOpen: boolean): Tab => (t === 'lot' ? (futuresOpen ? 'phone' : 'map') : t);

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
  const [shake, setShake] = useState<string | null>(null);
  const point = useProto((s) => s.pointTab);
  const stockOpenNow = useStockUnlock((s) => s.open);
  const open = (id: Tab) => id !== 'stock' || stockOpenNow;
  return (
    <nav className="pr-tabs three" aria-label="탭">
      {[...LITE_TABS, STOCK_TAB].map((t) => {
        const ok = open(t.id);
        const on = tab === t.id;
        return (
          <button key={t.id} data-tab={t.id} data-hl={t.id === 'map' ? 'tabMap' : undefined} className={'st' + (on ? ' on' : '') + (ok ? '' : ' lock') + (shake === t.id ? ' no' : '') + (point === t.id && ok && !on ? ' point' : '')} aria-current={on ? 'page' : undefined}
            onClick={() => { if (useProto.getState().scenes.length > 0) return; /* 장면이 떠 있거나 뜨려는 중(U-55): 닫을 때까지 탭은 바뀌지 않는다 */ if (ok) setTab(t.id); else { if (t.id === 'stock') say('잠겨 있습니다.'); setShake(t.id); window.setTimeout(() => setShake(null), 400); } }} aria-label={ok ? t.label : t.id === 'stock' ? '주식 잠김' : '잠긴 탭'}>
            {on && <i className="base" />}
            <span className="c"><LiteTabIcon tab={t.id} locked={!ok} /></span>
            <small>{ok ? t.label : ''}</small>
          </button>
        );
      })}
    </nav>
  );
}

/** 강제 청산: 장면 흔들림 + 붉은 '청산' 도장(대 등급) */
function LiqStamp({ onShake }: { onShake: () => void }) {
  const [hit, setHit] = useState<{ k: number; name: string; lost?: number; lev?: number } | null>(null);
  const legend = useGame((s) => inAct2(s.g)); // 특별판 청산 도장(완납 선물)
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
        {a.left.length > 0 && <p className="sub">나갈 때 열어 둔 포지션: {a.left.join(', ')}{a.stillOpen > 0 ? `. 아직 ${a.stillOpen}개 열려 있다` : ''}</p>}
        {a.rows.length > 0 && (
          <div className="rows">
            {a.rows.map((r) => <div key={r.key} className={'rw ' + r.tone}><span>{r.text}{r.after && <small>{r.after}</small>}</span>{r.amount !== null && <b>{awayMoney(r.amount)}</b>}</div>)}
          </div>
        )}
        {a.rows.length === 0 && <p className="sub">시세만 움직였다.</p>}
        <div className="sum"><span>가진 돈 <b className={a.cashDelta >= 0 ? 'up' : 'dn'}>{awayMoney(a.cashDelta)}</b></span><span>빚 <b className={a.debtDelta > 0 ? 'dn' : 'up'}>{awayMoney(a.debtDelta)}</b></span></div>
        <button className="buy on wide" data-away-ok onClick={close}><span>확인</span></button>
      </div>
    </div>
  );
}

export function ProtoApp() {
  const tab0 = useProto((s) => s.tab);
  const futOpen = useGame((s) => s.g.run.futures.open);
  const tab = liteTab(tab0, futOpen);
  // 집 탭으로 가라는 말이 오면 저장된 탭도 바로 고친다(그 사이 한 번은 위의 liteTab 이 막는다)
  useEffect(() => {
    if (tab === tab0) return;
    useProto.getState().setTab(tab);
  }, [tab, tab0]);
  const toast = useProto((s) => s.toast);
  const prologue = useProto((s) => s.prologue);
  const [skip] = useState(() => mangaSeen());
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
  useEffect(() => { startHistory(); startWatch(); startRanking(); startPresence(); }, []);
  // 자동 플레이 검증용 읽기 전용 창(&e2e=1): 상태를 읽기만 한다. 바꾸는 길은 없다.
  useEffect(() => {
    if (!/[?&]e2e=1/.test(window.location.search)) return;
    (window as unknown as { __fofRead?: () => unknown }).__fofRead = () => {
      const g = useGame.getState().g, r = g.run, P = useProto.getState();
      return { cash: r.cash, settleNo: r.settleNo, settleIn: r.settleIn, speed: useGame.getState().speed, interest: (['bank', 'capital', 'shark1', 'shark2'] as const).reduce((a, id) => a + interestDue(g, id), 0), overdue: r.debts.shark1.overdue, last: r.lastSettlement, over: r.over,
        fut: r.futures, pos: Object.values(r.positions).map((p) => ({ m: p.market, dir: p.dir, lev: p.lev, margin: p.margin0 })), debts: Object.fromEntries(Object.entries(r.debts).map(([k, v]) => [k, v.principal])),
        gen: g.family.generation, estate: g.estate?.step ?? null, lastClose: r.lastClose, tab: P.tab, scene: P.scenes[0]?.id ?? null, prologue: P.prologue, prices: r.prices, stamps: r.stats.stamps ?? 0,
        repaid: r.stats['repaid.shark1'] ?? 0, fruit: g.family.fruit ?? 0, skill: g.family.skill ?? {}, runSkill: r.skill ?? {}, seen: Object.keys(P.seen), marginCall: r.marginCall ?? null, liqs: r.stats.liqCount ?? 0, cause: r.bankruptcy?.cause ?? null, ending: g.pendingEnding?.title ?? null, endingId: g.pendingEnding?.id ?? null, tradeUi: useUI.getState().trade,
        think: P.think?.text ?? null, pointTab: P.pointTab, toast: P.toast, claimWinRun: P.claimWinRun, claimLossRun: P.claimLossRun, cheer: P.cheer, tradeLife: P.tradeLife, claimWins: P.claimWins, paidLife: P.paidLife, dayNote: P.dayNote, day: Object.fromEntries(Object.keys(r.prices).map((k) => { const b = dayBars(k); return [k, [b.length, b[0]?.t ?? 0, b[b.length - 1]?.t ?? 0]]; })), posStops: Object.values(r.positions).map((p) => ({ m: p.market, sl: p.slRoe, tp: p.tpRoe, notional: p.notional, fees: p.feesPaid })), away: P.away, capOverdue: r.debts.capital.overdue, effects: r.effects.map((e) => e.type + ':' + e.multiplier + ':' + e.remaining),  tick: r.tick, burst: P.burst ? { k: P.burst.k, word: P.burst.tier.word, lv: P.burst.tier.lv, how: P.burst.how ?? null, pnl: Math.round(P.burst.pnl) } : null };
    };
  }, []);
  // 흔들림: 감싸개만, 감쇠하는 사인 합(무작위 떨림 아님)
  const shake = () => root.current?.animate(
    [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => { const k = (1 - i / 8) ** 2; return { transform: `translate(${(10 * k * Math.sin(i * 1.7)).toFixed(1)}px, ${(7 * k * Math.sin(i * 2.3)).toFixed(1)}px) rotate(${(1.2 * k * Math.sin(i * 1.1)).toFixed(2)}deg)` }; }),
    { duration: 480, easing: 'linear' },
  );
  return (
    <div ref={root} className={'pr lite' + (dark ? ' dark' : '') + ' tab-' + tab} data-pc={pc} data-danger={vig > 0 ? vig.toFixed(2) : undefined}>
      {vig > 0 && tab !== 'phone' && <i className={'pr-vig' + (danger >= 0.7 ? ' beat' : '')} aria-hidden="true" style={{ ['--v' as string]: vig.toFixed(3) }} />}
      <LiteHud />
      <MangaCut trading={tab === 'phone'} />
      <LiteCuts />
      <ProfitPrompt />
      <main className="pr-main">
        <TabGuard key={tab}>
          {tab === 'map' && <LiteLoan />}
          {tab === 'phone' && <PhoneTab />}
          {tab === 'stock' && <StockTab />}
        </TabGuard>
        {/* 거래소에서는 알림이 차트 안의 말 자리로 간다(PhoneLane, U-46) — 종목 줄을 덮지 않게 */}
        {toast && tab !== 'phone' && <div className="pr-toast" role="status">{toast}</div>}
      </main>
      <TabBar />
      <CutIn />
      {tab !== 'phone' && <LiqStamp onShake={shake} />}
      <LiteSeqHost />
      <SecondWind />
      <HomePops />
      <HomeBurst />
      <EndingFlow />
      <AwayNote />
      <DayNoteSheet />
      <PhoneInbox />
      <StockWatch />
      <RankUnlockCheer />
      <RankBoard />
      <ForestBoard />
      <NameSign />
      {prologue && <LiteManga onDone={endPrologue} canSkip={skip} />}
      {pdev === 'sounds' && <SoundLab />}
    </div>
  );
}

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
