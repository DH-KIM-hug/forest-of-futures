// 시제품 폰 탭 = 주인공의 폰 속 거래 앱 'FRX 숲거래소'(기획 v3.1 §5).
// 읽기 모델(vm/trade)과 엔진 행동(open/add/close/stops)은 기존 거래 화면과 같은 것을 쓴다. 생김새만 새로 만든다.
//   - 차트는 깨끗한 사각형, 가격 꼬리표는 차트 밖 축 띠에.
//   - 손익(ROE)이 화면에서 가장 큰 글자, 바로 옆에 `청산까지`.
//   - 주문 조건은 주문할 때만 올라오는 시트(§5.2). 진입은 두 번 누르면 끝난다.
//   - 정리는 한 번 누르기(U-56 ①). 카드가 막 뜬 0.3초 안의 누름만 흘린다.
import { GIcon } from './icons';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useGame } from '../../store/gameStore';
import { flySecOf } from './flyWind';
import { flySeconds } from '../../engine/feed/fly';
import { WeekGapChip } from './WeekGapChip';
import { useLiteOpen, lockedHint, LITE_FIRST_MARKET } from './lite/liteUnlock';
import { dangerOf, burstTier } from './tension';
import { closedMath, tradeNet, say as toast } from './watch';
import { freeAddOn, levCapNow, waiverAvailable } from '../../engine/futures';
import { traitFeeBase, traitFx, traitLevLocked, traitLockText, traitMarketLocked, type TraitLock } from '../../engine/liteTraits';
import { recentRange } from './tension';
import { PhoneLane } from './Think';
import { forecast, settlementShort } from '../../engine/settlement';
import { balance } from '../../engine/data';
import { useProto } from './protoStore';
import { useUI } from '../uiStore';
import { comma } from '../../engine/util';
import { clone } from '../../engine/game';
import { marketById } from '../../engine/data';
import { marginFromPct } from '../../engine/futures';
import { feeRate } from '../../engine/fees';
import { inAct2 } from '../../engine/act2';
import { price } from '../../engine/selectors';
import type { Position } from '../../engine/types';
import { historyOf, liveHistoryOf, markLive } from '../priceHistory';
import { coinLogo } from './coins';
import { EXIT_PRESETS, acornStops, keepDueMargin, netForRoe, orderCtx, stopLabel, swingCount, type StopCtx } from './stops';
import { closedInThisLife, ctxOfPosition, plans, reapplyPlan } from './exitPlan';
import { swingOf, sessionOf, feeEventChip, SESSIONS, sessionHoursKst } from './market';
import { sparkBoost } from './streak';
import { feeEventLeft, openingEvent } from '../../engine/fees';
import { chartModel, chartWins, fmtPrice, levRuler, marketTabs, MARGIN_PCTS, orderPreview, positionView, type PositionView } from '../vm/trade';
import { fx } from './fx';
import { ChartGlow, TradeMoments } from './fx/surfaces';
import { play, later } from './audio';
import { pushPop } from './popBus';
import { rankOfRun, lookOf } from './frxRank';
import type { FinishPortrait } from '../../tradePortrait';
import type { TradeFinish } from '../../engine/tradeReplay';
import { LitePosition } from './lite/LitePosition';
import { InboxMark } from './lite/PhoneInbox';
import { happyHourLeft } from '../../engine/dealFx';
import { useInbox } from './lite/inboxUi';
import { LITE_TAG_HEIGHT, RANGE_PAD, liteChartRange, placeLiteChartTags } from './lite/chartFit';
import './trade.css';
import './tradeArt.css';
import './tradeManga.css';
import './lite/liteTrade.css';
import { litePerks } from '../../engine/liteFruit';
import coinInfoJson from '../../../data/coin_info.json';
import { CrowdBar, useCrowd, useGuestWatch } from './lite/Crowd';


// 종목 색(§11.3의 바랜 값)과 동전 무늬
const COIN: Record<string, { col: string; glyph: ReactNode }> = {
  DTC: { col: '#B9834F', glyph: <circle cx="10" cy="10" r="3.4" /> },
  BTH: { col: '#8E79B8', glyph: <path d="M12.6 4.6a6 6 0 1 0 2.8 8.6a4.8 4.8 0 0 1-2.8-8.6z" /> },
  MDT: { col: '#E0B84A', glyph: <><circle cx="10" cy="6.4" r="2.3" /><circle cx="13.6" cy="10" r="2.3" /><circle cx="10" cy="13.6" r="2.3" /><circle cx="6.4" cy="10" r="2.3" /></> },
  SMS: { col: '#6C93C4', glyph: <rect x="6.4" y="6.4" width="7.2" height="7.2" rx="1" /> },
  JQQ: { col: '#4FA37A', glyph: <path d="M10 5.2l4.6 8.4H5.4z" /> },
  FLY: { col: '#8E3FE0', glyph: <path d="M4 9l6-3 6 3-6 4z" /> },
};
export function Coin({ id, size = 22 }: { id: string; size?: number }) {
  const c = COIN[id] ?? COIN.DTC;
  const logo = coinLogo(id);
  // 코인 로고(U-40): 실제 로고의 실루엣을 숲 재료로 바꾼 패러디 그림. 그림이 없는 종목만 예전 SVG 동전으로
  if (logo) return <img className="pt-coin logo" data-coin={id} src={logo} width={size} height={size} alt="" draggable={false} />;
  return (
    <svg className="pt-coin" width={size} height={size} viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="8.6" fill={c.col} stroke="#4A4640" strokeWidth="2" />
      <g fill="#FFF8E4" opacity=".92">{c.glyph}</g>
    </svg>
  );
}
/** 오르내림 세모(글자 대신 그린다). */
const Tri = ({ up, size = 10 }: { up: boolean; size?: number }) => (
  <svg className="pt-tri" width={size} height={size} viewBox="0 0 10 10" aria-hidden="true" style={up ? undefined : { transform: 'rotate(180deg)' }}>
    <path d="M5 1.6 9 8.4H1z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
  </svg>
);
const Chev = ({ dir = 'r', size = 12 }: { dir?: 'l' | 'r'; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden="true" style={dir === 'l' ? { transform: 'rotate(180deg)' } : undefined}>
    <path d="M4 2l4.4 4L4 10" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Lock = ({ size = 13 }: { size?: number }) => <GIcon name="lock" size={size + 3} />;

const sign = (x: number) => (x >= 0 ? '+' : '−');
const pctTxt = (x: number) => `${sign(x)}${Math.abs(x).toFixed(Math.abs(x) >= 10 ? 1 : 2)}%`;

// ── 차트 ────────────────────────────────────────────────────────────────
interface Tag { key: string; cls: string; label: string; price: number; edge?: 'up' | 'down' }

/** 깨끗한 사각형 안에는 시세 선과 가로선뿐이다. 가격 꼬리표는 오른쪽 축 띠(차트 밖)에 둔다. */
export function PChart({ market, hist, pos, win = 120, corner = null }: { market: string; hist: number[]; pos: PositionView | null; win?: number; /** 차트 칸 왼쪽 아래 귀퉁이에 얹는 것(차트 창 단추, 완납 선물). 차트 크기는 그대로다 */ corner?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    setH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  const data = hist.slice(-win);
  const n = data.length;
  // 보이는 창 전부로 세로 폭을 센다(5분, 10분, 30분 창에서 2분 밖의 값이 차트 밖으로 삐져나가 기둥처럼 보이던 것)
  const cm = chartModel(data, data.length);
  let lo = cm.dataLo, hi = cm.dataHi;
  if (pos) {
    // 청산가는 늘 화면 안에 있다. 옛 시세가 멀어 포지션 자리(청산가에서 진입가, 지금 값까지)가 납작해지면 세로 배율을 스스로 당긴다. 넘치는 시세 선은 위아래로 잘린다
    const r = liteChartRange(n ? lo : pos.entry, n ? hi : pos.entry, n ? data[n - 1] : pos.entry, pos);
    lo = r.lo; hi = r.hi;
  }
  const pad = (hi - lo) * RANGE_PAD;
  lo -= pad; hi += pad;
  const Y = (p: number) => ((hi - p) / (hi - lo)) * 100;
  const slots = Math.max(n, Math.min(40, win));
  const X = (i: number) => (i / (slots - 1)) * 95;
  const last = n ? data[n - 1] : 0;
  const line = data.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(2)} ${Y(p).toFixed(2)}`).join('');
  const inside = (p: number) => p > lo && p < hi;

  const tags: Tag[] = [];
  if (n) tags.push({ key: 'now', cls: 'now', label: '', price: last });
  if (pos) {
    const t = (key: string, label: string, p: number) => tags.push({ key, cls: key, label, price: p, edge: inside(p) ? undefined : p >= hi ? 'up' : 'down' });
    t('entry', '진입', pos.entry);
    t('liq', '청산', pos.liq);
    if (pos.sl !== null) t('sl', '손절', pos.sl);
    if (pos.tp !== null) t('tp', '익절', pos.tp);
  }
  // 위아래 끝 값은 꼬리표 자리가 넉넉할 때만 적는다
  const lims = h >= 130;
  const project = (price: number) => (Y(price) / 100) * h;
  // 꼬리표는 늘 한 열이다(옆 열을 늘리면 차트가 좁아진다): 겹치면 위아래로 비켜 서고, 비켜 선 꼬리표는 제 가격 높이와 짧은 선으로 잇는다
  const placed = placeLiteChartTags(tags, project, h);
  const shifted = (t: { y: number; at?: number; edge?: 'up' | 'down' }) => !t.edge && t.at !== undefined && Math.abs(t.y - t.at) >= 0.75;
  // 축의 끝 값도 같은 열을 쓴다. 꼬리표가 그 자리에 오면 끝 값만 생략한다.
  const limitFits = (y: number) => placed.every((t) => Math.abs(t.y - y) >= LITE_TAG_HEIGHT / 2 + 8);
  const liqIn = pos && inside(pos.liq);
  const dz = pos && liqIn ? (pos.dir === 1 ? { y: Y(pos.liq), hgt: 100 - Y(pos.liq) } : { y: 0, hgt: Y(pos.liq) }) : null;

  return (
    <div className="pt-chart" data-chart={market} data-hl="chart">
      <div className="plot" ref={box} role="img" aria-label={`${marketById[market].name} 최근 ${win > 120 ? `${Math.round(win / 60)}분` : win >= 120 ? '2분' : '30초'} 시세`}>
        {pos && n >= 1 && <ChartGlow x={X(n - 1)} y={Y(last)} />}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {[25, 50, 75].map((y) => <line key={y} className="grid" x1="0" x2="100" y1={y} y2={y} />)}
          {dz && <rect className="dz" x="0" width="100" y={dz.y} height={dz.hgt} />}
          {n >= 2 && <path className="area" d={`${line}L${X(n - 1).toFixed(2)} 100L0 100Z`} />}
          {pos && inside(pos.entry) && <line className="ln entry" x1="0" x2="100" y1={Y(pos.entry)} y2={Y(pos.entry)} />}
          {pos && pos.tp !== null && inside(pos.tp) && <line className="ln tp" x1="0" x2="100" y1={Y(pos.tp)} y2={Y(pos.tp)} />}
          {pos && pos.sl !== null && inside(pos.sl) && <line className="ln sl" x1="0" x2="100" y1={Y(pos.sl)} y2={Y(pos.sl)} />}
          {pos && liqIn && <line className="ln liq" x1="0" x2="100" y1={Y(pos.liq)} y2={Y(pos.liq)} />}
          {n >= 2 && <path className="px" d={line} />}
        </svg>
        {n >= 1 && <i className="dot" style={{ left: `${X(n - 1)}%`, top: `${Y(last)}%` }} />}
        {n < 12 && <span className="warm">시세를 모으는 중…</span>}
        {corner}
        <PhoneLane />
      </div>
      <div className="axis" aria-hidden="true">
        {lims && limitFits(10) && <span className="lim" style={{ top: 2 }}>{fmtPrice(market, hi)}</span>}
        {lims && limitFits(h - 10) && <span className="lim" style={{ bottom: 2 }}>{fmtPrice(market, lo)}</span>}
        {h > 0 && placed.map((t) => {
          const price = fmtPrice(market, t.price);
          // 컷이 뜨면 차트 높이가 즉시 바뀐다. 선과 같이 높이 비율로 그려 다음 실측 전에도 같은 가격을 가리킨다.
          return (
            <span key={t.key} className={'tag-slot ' + t.cls} data-edge={t.edge} data-shift={shifted(t) ? '' : undefined}
              style={{ top: `${(t.y / h) * 100}%` }} title={t.label + ' ' + price}>
              <span className={'tag ' + t.cls + (t.edge ? ' edge' : '')}>
                {t.edge && <b>{t.edge === 'up' ? '↑' : '↓'}</b>}
                {t.label && <b>{t.label}</b>}<span>{price}</span>
              </span>
            </span>
          );
        })}
        {h > 0 && placed.some(shifted) && (
          <svg className="leads">
            {placed.filter(shifted).map((t) => <line key={t.key} className={'ld ' + t.cls} x1="0" x2="6" y1={`${(t.at! / h) * 100}%`} y2={`${(t.y / h) * 100}%`} />)}
          </svg>
        )}
      </div>
    </div>
  );
}

// ── 화면 ────────────────────────────────────────────────────────────────
/** 한 번 누르기 정리(U-56 ①): 카드나 한곳 정리 판이 뜬 뒤 이 시간 안의 누름은 흘린다(잘못 누름 막기, 확인 단계는 없다) */
export const CLOSE_GUARD_MS = 300;
/** 차트에 보이는 시간(초): 늘 2분. 완납 선물이 열렸으면 창 단추로 30초도 본다(vm/trade.ts chartWins) */
const CHART_SEC = 120;
const winLabel = (w: number): string => (w === 30 ? '30초' : '2분');
/** 방금 닫힌 판(손익 자리에 잠깐 보인다). pnl = 이 거래로 늘거나 준 돈(들어갈 때와 나올 때 수수료 포함) */
interface Result { k: number; tick: number; market: string; kind: 'close' | 'tp' | 'sl' | 'liq'; pnl: number; roe: number; portrait?: FinishPortrait; savePct?: number; talisman?: TradeFinish['talisman'] }

const q = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : new URLSearchParams();
/** 화면 확인용(?pshot=…): up=수익 중, win/loss=방금 청산. 시세 기록도 2분어치 채운다. */
const PSHOT = q.get('pshot');

function devPrepare(market: string): void {
  const st = useGame.getState();
  const px = price(st.g.run, market);
  const hst = historyOf(market);
  if (hst.length < 30) {
    const walk: number[] = [];
    let v = 0, seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
    for (let i = 0; i < 100; i++) { v += rnd() * 0.0011 + Math.sin(i / 9) * 0.00012; walk.push(v); }
    const end = walk[walk.length - 1];
    const k = PSHOT === 'win' || PSHOT === 'up' ? 1 : -1; // 수익 장면은 오르는 길, 나머지는 내리는 길
    const fill = walk.map((w) => px * (1 + (w - end) * k * 0.9));
    hst.splice(0, hst.length, ...fill, px);
  }
  markLive(market);
  const p = st.g.run.positions[market];
  if (p) {
    const g = clone(st.g);
    const near = p.lev < 50; // pdev=near 장면
    const move = PSHOT === 'up' || PSHOT === 'win' ? 0.0041 : near ? -0.031 : -0.0062;
    g.run.positions[market].entry = px * (1 - move * g.run.positions[market].dir);
    st.setGame(g);
  }
}

export function ProtoTrade() {
  const g = useGame((s) => s.g);
  const act = useGame((s) => s.act);
  const net = useGame((s) => s.net);
  const tr = useUI((s) => s.trade);
  const afterTradeAt = useUI(s => s.afterTradeAt);
  const setTrade = useUI((s) => s.setTrade);
  const run = g.run;
  const market = tr.market;
  const m = marketById[market];
  const gen = g.family.generation;

  const [direction, setDirection] = useState<1 | -1>(1);
  // 리딩방의 픽 카드에서 따라 탈지 반대로 탈지 골랐다: 방향 단추가 그쪽으로 맞춰진다(판은 직접 연다)
  const pickSide = useInbox((s) => s.side);
  useEffect(() => { if (pickSide) { setDirection(pickSide.dir); useInbox.setState({ side: null }); } }, [pickSide]);
  const [waiver, setWaiver] = useState<number | null>(null);
  const flyGuide = useProto((s) => s.flyTut === 'run');
  const [note, setNote] = useState<{ text: string; bad: boolean; k: number } | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [entered, setEntered] = useState(0);
  // 완납 선물(U-90): 가문이 처음 빚을 다 갚으면 열리는 도구들(반 익절, 뒤집기, 물타기, 쪼개 넣기, 하루 한도, 차트 창). 시세, 청산 공식은 건드리지 않는다
  const kitOn = inAct2(g);
  // 완납 영수증을 받은 그 순간(watch.ts 가 seen.kitNew 를 켠다): 이 화면이 새 단추를 한 번 반짝이고 표시를 끈다. 다시 그리면 반짝이지 않는다
  const kitNewSeen = useProto((s0) => !!s0.seen.kitNew);
  const [kitFlash, setKitFlash] = useState(false);
  useEffect(() => {
    if (!kitNewSeen) return;
    setKitFlash(true);
    const P = useProto.getState();
    P.patch({ seen: { ...P.seen, kitNew: false } });
  }, [kitNewSeen]);
  // 반짝임은 2초로 끝낸다: 화면이 떠 있는 동안 나중에 나타나는 단추(판을 열고 닫을 때마다)가 다시 반짝이지 않게.
  // 위 효과 안에 두지 않는다: 그 효과의 seen.kitNew 끄기가 효과를 다시 돌려 정리 함수가 시계를 걷는다
  useEffect(() => {
    if (!kitFlash) return;
    const t = window.setTimeout(() => setKitFlash(false), 2000);
    return () => window.clearTimeout(t);
  }, [kitFlash]);
  const kitCls = kitFlash ? 'kit-new' : undefined;
  /** 차트 창의 차례(2분 ⇄ 30초) 가운데 지금 몇 번째 */
  const [winAt, setWinAt] = useState(0);
  /** 종목 소개 카드(보기만 한다): 시세 줄의 종목 이름, 또는 이미 고른 종목 꼬리표를 한 번 더 누르면 */
  const [info, setInfo] = useState<string | null>(null);
  useEffect(() => {
    if (!info) return;
    // 카드 밖을 누르면 닫히고, 그 누름은 그대로 아래 단추에 간다(거래를 막지 않는다)
    const f = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest?.('.pt-coininfo')) setInfo(null); };
    const t = window.setTimeout(() => document.addEventListener('pointerdown', f, true), 0);
    return () => { window.clearTimeout(t); document.removeEventListener('pointerdown', f, true); };
  }, [info]);
  /** 들고 있는 동안 증거금 칩은 접어 둔다: [추가 진입]을 한 번 누르면 펴지고, 한 번 더 누르면 들어간다(U-43: 차트에 자리를 준다) */
  const [addOpen, setAddOpen] = useState(false);
  const [split, setSplit] = useState(false);
  /** 이긴 판의 상자(store.burst, watch.ts 가 띄운다)는 이 화면에 없다: 쌓이지 않게 바로 비운다 */
  const burst = useProto((s0) => s0.burst);
  useEffect(() => {
    if (burst) useProto.getState().patch({ burst: null });
  }, [burst]);
  /** FRX 회원 등급(U-65): 예탁금과 거래액으로(오른 등급은 이번 생 동안 지킨다) */
  const frxBest = useProto((s0) => s0.frxBest);
  const rk = rankOfRun(run, frxBest);
  /** 등급의 폰(U-53): 케이스 색. 꾸밈뿐 */
  // 도감 20개의 덤(U-62): 새싹 등급의 청록 케이스 대신 만화 먹선 케이스
  const inkCase = useGame((s0) => litePerks(s0.g.family.liteBook).inkCase);
  const look0 = lookOf(rk.r);
  const look = inkCase && look0.case === 'teal' ? { ...look0, case: 'ink', caseName: '먹선 만화' } : look0;
  const splitT = useRef<number[]>([]);
  const noteT = useRef<number | undefined>(undefined);
  const plRef = useRef<HTMLDivElement>(null);
  const seen = useRef<{ p: Position; market: string; tick: number; gen: number } | null>(null);
  const say = (text: string, bad = true) => {
    setNote((x) => ({ text, bad, k: (x?.k ?? 0) + 1 }));
    window.clearTimeout(noteT.current);
    noteT.current = window.setTimeout(() => setNote(null), 3200);
  };
  useEffect(() => () => { window.clearTimeout(noteT.current); splitT.current.forEach((t) => window.clearTimeout(t)); }, []);


  // 화면 확인용 준비(주소에 pshot 이 있을 때만). 첫 시세가 들어온 뒤(틱 +2)에 기록을 채우고, 틱 +4 에 정리한다.
  const dev = useRef({ t0: run.tick, step: 1 });
  useEffect(() => {
    if (!PSHOT) return;
    const d = dev.current;
    const dt = run.tick - d.t0;
    if (d.step === 1 && dt >= 2) { d.step = 2; devPrepare(market); }
    if (d.step === 2 && dt >= 4 && (PSHOT === 'win' || PSHOT === 'loss')) { d.step = 3; act({ type: 'close', market }); }
  }, [run.tick, market, act]);

  const hist = historyOf(market);
  const px = price(run, market);
  const pos = positionView(g, market);
  const tabs = marketTabs(g);
  // 지금 가장 출렁이는 종목(지난 1분 폭이 가장 큰 것)에 표시 — 잔잔한 장에서 어디가 움직이는지 보이게(U-39 ①)
  // 출렁임은 초 단위 실시간 값으로만 잰다(시작할 때 받아 온 분 봉은 섞지 않는다, U-40). 종목마다 꼬리표에 적는다 — 어느 종목에 걸지가 고를 거리가 되게
  const ranges = tabs.map((t) => ({ id: t.id, r: recentRange(liveHistoryOf(t.id)) }));
  const rangeOf = (id: string): number | null => ranges.find((x) => x.id === id)?.r ?? null;
  // 라이트 첫 경험(U-68): 아직 안 열린 종목은 잠긴 칩. 「출렁」, 더 빠른 곳, 지금 출렁이는 곳은 열린 종목만 가리킨다
  const lk = useLiteOpen();
  // 이번 생의 사정(재미 확장 2번): 카드가 막은 종목(외길 인생)도 잠긴 칩이다. 카드가 잠근 단추는 누르면 카드의 짧은 한 줄을 말한다
  const tfx = traitFx(run);
  const coinOpen = (id: string) => lk.coin(id) && !traitMarketLocked(run, id);
  const traitSay = (what: TraitLock) => () => { play('insufficient'); say(traitLockText(run, what), false); };
  useEffect(() => { if (!coinOpen(market)) setTrade({ market: tfx.onlyMarket ?? LITE_FIRST_MARKET }); }, [market, lk.trades, run.traitId]);
  // 날다람쥐코인의 시각: 시세 함수와 같은 씨앗에서 센다
  const flySec = marketById.FLY?.tradable ? flySecOf(run) : null;
  const now = new Date();
  const evLeft = feeEventLeft(run);
  /** 지금 넣는 주문이 무료인가: 새 판은 무료 거래가 남았을 때, 추가 진입은 무료로 연 판이고 아직 반 익절을 하지 않았을 때(엔진 addToPosition 과 같은 셈) */
  const addFree = run.positions[market] ? !!openingEvent() && freeAddOn(run.positions[market]) : evLeft > 0;
  /** 이번 생의 사정으로 이 주문에 거래소 수수료가 없다(고장 난 폰의 100배 위, 외길 인생의 날다람쥐코인): 무료 거래를 다 쓴 뒤에도 수수료 칸에 그렇게 적는다 */
  const traitFree = traitFeeBase(run, 1, run.positions[market]?.lev ?? tr.lev ?? run.futures.defaultLev, market) === 0;
  const tab = tabs.find((t) => t.id === market)!;
  const lev = pos ? pos.lev : tr.lev ?? run.futures.defaultLev;
  const lev0 = lev;
  const fc = forecast(g);
  const dueAll = fc.interest + fc.living;
  // 정산 빼고 전부(U-42 ③): 다음 정산에 낼 돈(이자 + 생활비)은 손에 남기고 나머지를 건다. 엔진에는 그만큼의 비율을 넘긴다
  const keepM = keepDueMargin({ cash: run.cash, due: dueAll, lev, feeRate: feeRate(g, lev) });
  const keepOn = !!tr.keep;
  const pct = keepOn ? (run.cash > 0 && keepM > 0 ? Math.min(99.99, ((keepM + 0.5) / run.cash) * 100) : 0) : tr.pct;
  const prev = orderPreview(g, market, pos ? pos.dir : direction, lev, pct);
  const ruler = levRuler(g);
  const offline = net.source === 'server' && net.conn !== 'open';
  const status =
    run.marketStatus === 'halted' ? '시장이 멈췄습니다. 포지션도 멈춰 있습니다'
    : run.marketStatus === 'delayed' ? '시세가 늦어져 새 거래를 열 수 없습니다'
    : offline ? '시장에 연결할 수 없습니다' : null;
  const rawPos = run.positions[market];
  /** 지금 정리하면 넣은 돈(증거금)에 더해지거나 빠지는 돈. 넣은 돈 + 이 값 = 돌려받는 돈(closeBack). 결과 카드도 같은 셈이다. */
  const netNow = pos && rawPos ? tradeNet(rawPos, pos.back) : 0;
  // 큰 숫자 = 이 거래로 지금까지 늘거나 준 돈의 비율(수수료 포함). 그 아래에 왜 그 숫자인지(시세 · 수수료)
  const netRoe = pos && rawPos ? (netNow / Math.max(1, rawPos.margin0)) * 100 : 0;
  const posKey = rawPos ? market + ':' + rawPos.openTick : '';
  const danger = pos ? dangerOf(pos.liqDistPct, pos.lev, balance.trading.maintenanceRate as number) : 0;

  // ── 출구 칩(U-67, 사용자: "이자 한 번 치는 빼 걍"): 익절 · 손절을 넣은 돈의 %(ROE)로 건다. 칩 아래는 그 돈. 엔진에는 그 돈이 되는 ROE 를 넘긴다 ──
  const maint = balance.trading.maintenanceRate as number;
  const sctx: StopCtx | null = rawPos
    ? ctxOfPosition(run, rawPos)
    : prev.margin >= 1 ? orderCtx({ margin: prev.margin, lev, feeRate: feeRate(g, lev), maint }) : null;
  // 「이자 한 번 걸기」(한 번 누르기 출구, U-41 · U-42 ①)는 뺐다(U-46 사용자: "이자 한 번 걸기는 제외"). 출구는 시트에서 % 나 도토리로 건다
  const tpK = tr.tpK ?? null, slK = tr.slK ?? null;
  /** 칩의 돈이 기대는 넣은 돈: 들고 있으면 그 판의 증거금, 아니면 다음 주문의 증거금 */
  const baseM = rawPos ? rawPos.margin0 : prev.margin;
  const acOrder = !pos && sctx ? acornStops(sctx, tpK !== null ? tpK * baseM : null, slK !== null ? slK * baseM : null) : null;
  /** 다음 진입에 걸릴 출구(ROE %): 도토리로 정한 것이 있으면 그것이 먼저다 */
  const ordSl = slK !== null ? acOrder?.sl ?? null : tr.sl;
  const ordTp = tpK !== null ? acOrder?.tp ?? null : tr.tp;
  /** 열린 포지션에 도토리로 건 출구(추가 진입 뒤에 같은 돈으로 다시 건다) */
  const plan = { current: plans }; // exitPlan.ts: 거래소 탭을 떠나 있어도 남는다(정산의 펀딩비 뒤에 watch.ts 가 다시 건다)

  // 포지션이 사라지면(정리·손절·익절·청산) 결과를 손익 줄 자리에 잠깐 보여 준다.
  const raw = run.positions[market];
  useEffect(() => {
    const was = seen.current;
    // 지난 생에서 든 판은 새 생의 첫 화면에 결과로 남지 않는다(gen: 기억할 때의 생, exitPlan.ts closedInThisLife)
    if (!raw && closedInThisLife(was, market, gen)) {
      // 이 거래로 늘거나 준 돈: 돌려받은 돈 − 넣은 돈 − 들어갈 때 낸 수수료. 왜 그 숫자인지(시세 · 수수료)를 같이 보여 준다(U-38). 셈은 세상의 반응과 같은 것을 쓴다(watch.ts closedMath)
      const cm0 = closedMath(run, was.p);
      const liq = cm0.kind === 'liq';
      const { pnl } = cm0;
      const finish = run.recentFinishes?.[was.p.market];
      const portrait = !was.p.tut && finish?.openTick === was.p.openTick ? finish.portrait : undefined;
      const savePct = !was.p.tut && finish?.openTick === was.p.openTick ? finish.savePct : undefined;
      const talisman = !was.p.tut && finish?.openTick === was.p.openTick ? finish.talisman : undefined;
      // 카드의 큰 숫자는 부적 줄을 뺀 돈이다(큰 숫자 + 부적 줄 = 현금에 생긴 일). 청산 손익에는 액막이부가 돌려준 돈이 들어 있어 카드에서만 뺀다(세상의 반응은 pnl 그대로)
      const cardPnl = pnl - (talisman?.ward ?? 0);
      setResult((r) => ({ portrait, savePct, talisman, k: (r?.k ?? 0) + 1, tick: run.tick, market: was.p.market, kind: cm0.kind, pnl: cardPnl, roe: (cardPnl / Math.max(1, was.p.margin0)) * 100 }));
      // 청산 소리와 이긴 판의 등급 소리는 watch.ts 가 낸다(U-49: 어느 탭에서든)
      if (!liq && !burstTier(pnl, was.p.margin0)) play(pnl > 0 ? 'close_profit' : 'close_loss');
      // 닫힌 판의 속마음은 지나간 일이다(U-48: 닫은 뒤에도 "지금 닫으면 …"이 남아 있던 것)
      if (useProto.getState().think) useProto.getState().patch({ think: null });
      // 이긴 판의 등급(U-48)은 watch.ts 가 store.burst 로 띄운다(U-49: 집에서 닫혀도 터진다)
    }
    if (raw && (!was || was.market !== market)) { setResult(null); }
    seen.current = raw ? { p: raw, market, tick: run.tick, gen } : null;
  });
  useEffect(() => { setResult(null); setAddOpen(false); setWaiver(null); setEntered(0); }, [market]);
  // 새 생이 열리면 지난 생의 결과 카드(손절, 청산 줄)는 걷는다
  useEffect(() => { setResult(null); }, [gen]);
  /** 포지션 카드가 뜬 때(U-56 ①: 한 번 누르기 정리의 0.3초 가드) */
  const posAt = useRef(0);
  const posOpenKey = run.positions[market] ? `${market}:${run.positions[market].openTick}` : '';
  useEffect(() => { if (posOpenKey) posAt.current = Date.now(); }, [posOpenKey]);
  // 결과 카드는 장면(추심원의 말 등)이 지나간 뒤에도 6.5초 남는다(U-48)
  const talkingNow = useProto((st0) => st0.scenes.length > 0);
  useEffect(() => { if (!result || talkingNow) return; const t = window.setTimeout(() => setResult(null), 6500); return () => window.clearTimeout(t); }, [result?.k, talkingNow]);
  useEffect(() => { if (!pos) setAddOpen(false); }, [!!pos]);
  // 고장 난 폰(이번 생의 사정): 골라 둔 배율이 잠긴 눈금이면 열린 가장 낮은 눈금으로 옮긴다. 확인서를 아직 안 찍은 생이면 그 배율의 확인서를 내민다
  useEffect(() => {
    if (pos || !traitLevLocked(run, lev)) return;
    const want = tfx.levMin!;
    if (want <= levCapNow(run)) setTrade({ lev: want });
    else if (waiverAvailable(run)) setWaiver(want);
  }, [run.traitId, lev, !!pos]);

  /** 도토리로 건 출구를 지금 포지션의 크기 · 수수료에 맞춰 다시 건다(진입 직후 · 추가 진입 뒤) */
  const reapply = () => {
    reapplyPlan(market);
  };
  /** 50배 위의 칸을 처음 눌렀다(U-47): 위험 고지 확인서를 내민다. [발도장 찍기] 한 번이면 이번 생 내내 200배까지 열린다 */
  const askWaiver = (want: number) => {
    play('ui_tap');
    setWaiver(want);
  };
  const doOpen = (dir: 1 | -1) => {
    const lev = lev0;
    // 쪼개 넣기(완납 선물): 고른 증거금을 셋으로 나눠, 지금 한 번 + 2초 간격으로 두 번 더 넣는다. 평균 단가는 엔진이 낸다.
    const part = kitOn && split ? Math.floor(marginFromPct(run.cash, lev, pct, feeRate(g, lev)) / 3) : 0;
    const r = part > 0 ? act({ type: 'open', market, dir, lev, margin: part, sl: ordSl, tp: ordTp }) : act({ type: 'open', market, dir, lev, marginPct: pct, sl: ordSl, tp: ordTp });
    if (!r.ok) { say(r.msg ?? '주문할 수 없어요'); play('insufficient'); return; }
    // 걸어 둔 익절 폭이 지난 기록에 한 번도 없었다(조용한 장): 이번 생에 한 번, 오소리 대부가 있는 그대로 말한다 — 기다리는 동안에도 정산은 온다(U-41 ⑩)
    if (tpK !== null && acOrder?.tpMove != null && hist.length >= 60 && swingCount(hist, acOrder.tpMove) === 0 && !useProto.getState().seen.farTp) {
      useProto.getState().patch({ seen: { ...useProto.getState().seen, farTp: true } });
      window.setTimeout(() => toast('오소리 대부: 익절 값까지 아직 멀어요. 기다리는 동안에도 정산은 와요.', 6000), 1200);
    }
    // 도토리로 건 출구: 실제로 들어간 크기(쪼개 넣기면 셋 가운데 하나)에 맞춰 다시 건다
    if ((tpK !== null || slK !== null) && !tfx.noStops) { plan.current[market] = { tp: tpK !== null ? tpK * baseM : null, sl: slK !== null ? slK * baseM : null }; reapply(); }
    else delete plan.current[market];
    if (part > 0) {
      splitT.current.forEach((t) => window.clearTimeout(t));
      splitT.current = [1, 2].map((k) => window.setTimeout(() => {
        const cur = useGame.getState().g.run.positions[market];
        if (!cur || cur.dir !== dir) return; // 그 사이 정리·청산됐으면 더 넣지 않는다
        const a = useGame.getState().act({ type: 'add', market, margin: part });
        if (a.ok) { play(dir === 1 ? 'order_long' : 'order_short'); say(`쪼개 넣기 ${k + 1}/3`, false); reapply(); }
        else { say(a.msg ?? '주문할 수 없어요'); play('insufficient'); } // 남은 몫을 못 넣었으면 말한다(손에 든 돈이 그 사이 줄었다)
      }, 2000 * k));
      say('쪼개 넣기 1/3', false);
    }
    play(dir === 1 ? 'order_long' : 'order_short');
    setResult(null);
    setEntered((k) => k + 1);
  };
  const doAdd = () => {
    const r = act({ type: 'add', market, marginPct: pct });
    if (!r.ok) { say(r.msg ?? '더 넣을 수 없습니다'); play('insufficient'); return; }
    play(pos?.dir === -1 ? 'order_short' : 'order_long');
    reapply();
    setEntered((k) => k + 1);
  };
  const doClose = () => {
    if (!pos) return;
    // 한 번 누르면 바로 정리(U-56 ①, 사용자 결정: 200배의 두 번 누르기 사이에 이익이 날아갔다). 카드가 막 뜬 0.3초 안의 누름만 흘린다(잘못 누름 막기)
    if (Date.now() - posAt.current < CLOSE_GUARD_MS) return;
    const r = act({ type: 'close', market });
    if (!r.ok) say(r.msg ?? '청산할 수 없습니다');
    else if (r.code === 'reserved') say('시세 지연. 요청은 받아 뒀어요. 시세가 돌아오면 청산해요.', false);
  };
  /** 반 익절(완납 선물, U-51): 이익 중인 포지션의 절반을 지금 닫는다. 돈은 바로 손에, 나머지 절반은 같은 진입가, 같은 청산가로 계속 간다 */
  const doHalf = () => {
    if (!pos || !rawPos) return;
    const r = act({ type: 'half', market });
    if (!r.ok) { say(r.msg ?? '나눠 청산할 수 없습니다'); play('insufficient'); return; }
    const got = Math.round(r.amount ?? 0);
    pushPop(`반 익절 +${comma(got)}`, 'half', market, () => { play('win_coins'); later(160, () => play('buy')); }, '나머지 반은 그대로 든다');
    fx.emit({ kind: 'profit', roe: netRoe });
  };
  /** 뒤집기(완납 선물): 정리하고 같은 배율, 같은 증거금 비율로 반대쪽에 들어간다(수수료는 두 번 낸다) */
  const doFlip = () => {
    // 배율 상한(오소리와의 약속)보다 높게 든 판은 닫히기만 하고 반대쪽을 못 연다: 뒤집지 않는다
    if (!pos || pos.lev > levCapNow(g.run)) return;
    const dir = (pos.dir === 1 ? -1 : 1) as 1 | -1, lv = pos.lev;
    const c = act({ type: 'close', market });
    if (!c.ok || c.code === 'reserved') { say(c.msg ?? '뒤집을 수 없습니다'); return; }
    const r = act({ type: 'open', market, dir, lev: lv, marginPct: pct, sl: ordSl, tp: ordTp });
    if (!r.ok) { say(r.msg ?? '반대쪽에 주문할 수 없어요'); return; }
    play(dir === 1 ? 'order_long' : 'order_short');
    setEntered((k) => k + 1);
  };
  /** 물타기(완납 선물): 포지션은 그대로 두고 증거금만 더 넣는다. 청산가가 멀어지고, 걸린 돈이 커진다. */
  const waterAmt = Math.floor((run.cash * pct) / 100);
  const doWater = () => {
    const r = act({ type: 'addMargin', market, amount: waterAmt });
    if (!r.ok) { say(r.msg ?? '더 넣을 수 없습니다'); play('insufficient'); return; }
    play('buy'); say(`증거금 +${comma(waterAmt)}. 청산가가 멀어졌다.`, false);
  };
  const dayLim = run.dayLossLimit ?? null;
  const DAY_OPTS: (number | null)[] = [null, 10000, 30000, 50000, 100000];
  const stepOf = (opts: (number | null)[], cur: number | null, d: 1 | -1) => opts[(opts.indexOf(cur) + d + opts.length) % opts.length];
  const curSl = pos ? pos.slRoe : ordSl;
  const curTp = pos ? pos.tpRoe : ordTp;
  const applyPos = (sl: number | null, tp: number | null) => {
    const r = act({ type: 'stops', market, sl, tp });
    if (!r.ok) say(r.msg ?? '바꿀 수 없습니다');
    else if (r.code === 'reserved') say('시세 지연. 요청은 받아 뒀어요. 시세가 돌아오면 적용해요.', false);
  };
  /** % 로 고르기(예전 그대로): 고른 쪽의 도토리 출구는 풀린다 */
  const setRoe = (kind: 'sl' | 'tp', v: number | null) => {
    if (pos) { const pl = plan.current[market]; if (pl) pl[kind] = null; applyPos(kind === 'sl' ? v : pos.slRoe, kind === 'tp' ? v : pos.tpRoe); }
    else setTrade(kind === 'sl' ? { sl: v, slK: null } : { tp: v, tpK: null });
  };
  const slWhyText = (why: 'liq' | 'fee' | null, amt: number) => (why === 'liq' ? `손절 −${comma(Math.round(amt))}보다 청산이 먼저 온다. 증거금이 그보다 작다.` : `수수료만으로 이미 −${comma(Math.round(amt))}를 넘는다.`);
  /** 칩으로 고르기: k = 넣은 돈의 몇 배(0.5 = +50%). null = 없음 */
  const setAcorn = (kind: 'sl' | 'tp', k: number | null): boolean => {
    const amt = k !== null ? k * baseM : null;
    if (!sctx) return false;
    const a = acornStops(sctx, kind === 'tp' ? amt : null, kind === 'sl' ? amt : null);
    if (kind === 'sl' && amt !== null && a.sl === null) { say(slWhyText(a.slWhy, amt)); return false; }
    if (pos) {
      plan.current[market] = { ...(plan.current[market] ?? { tp: null, sl: null }), [kind]: amt };
      applyPos(kind === 'sl' ? a.sl : pos.slRoe, kind === 'tp' ? a.tp : pos.tpRoe);
    } else setTrade(kind === 'sl' ? { slK: k, sl: null } : { tpK: k, tp: null });
    return true;
  };
  /** 지금 걸린 출구가 그 칩(넣은 돈의 k배)인가(포지션이면 건 값을 돈으로 되읽어 견준다) */
  const acIs = (kind: 'sl' | 'tp', k: number): boolean => {
    if (!pos) return (kind === 'sl' ? slK : tpK) === k;
    const roe = kind === 'sl' ? pos.slRoe : pos.tpRoe;
    if (roe === null || !sctx || !(baseM > 0)) return false;
    return Math.abs(Math.abs(netForRoe(roe, sctx)) - k * baseM) <= Math.max(3, baseM * 0.01);
  };
  // 따라오는 손절(완납 선물, U-50): 손절이 올라온 판이면 그렇다고 적는다
  const slTxt = stopLabel(curSl, sctx, 'sl') + (rawPos?.trailed ? ' 따라감' : '');
  const tpTxt = stopLabel(curTp, sctx, 'tp');
  const pctOf = (v: number | null) => (v === null ? '' : `${v >= 0 ? '+' : '−'}${Math.abs(v) >= 100 ? Math.abs(v).toFixed(0) : Math.abs(v).toFixed(Math.abs(v) % 1 > 0.04 ? 1 : 0)}%`);

  const frame = (body: ReactNode, cls = '') => (
    <div className="pt-wrap lite-trade">
      <TradeMoments />
      <div className={'pt' + cls} data-pc={g.settings.priceColors} data-case={look.case}>{body}</div>
    </div>
  );

  const coinGuide = useProto((s) => s.coinTut === 'run');


  const unlockedTabs = tabs.filter((t) => lk.coin(t.id));
  const canOpenCoinInfo = !(flyGuide || coinGuide);
  const toggleCoinInfo = () => {
    if (!canOpenCoinInfo) return;
    play('ui_tap');
    setInfo((id) => id === market ? null : market);
  };
  const coins = (
    <><div className="pt-coins" data-hl="coins" role="tablist" aria-label="종목">
      {(unlockedTabs.length === 1 ? unlockedTabs : tabs).map((t) => {
        const r = rangeOf(t.id), sw = swingOf(r);
        const ss = SESSIONS[t.id] ? sessionOf(t.id, now, r) : null;
        // 이번 생의 사정(외길 인생)이 막은 종목: 열려 있던 종목도 잠긴 칩이 된다. 누르면 카드의 한 줄
        if (lk.coin(t.id) && traitMarketLocked(run, t.id)) return (
          <button key={t.id} role="tab" aria-selected={false} aria-disabled="true" className="pt-ct locked" data-locked={t.id} data-trait-lock="market" aria-label={`${marketById[t.id].name}, 잠김`} onClick={() => { play('insufficient'); toast(`${marketById[t.id].name}: ${traitLockText(run, 'market')}`, 3500); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          </button>
        );
        if (!lk.coin(t.id)) return (
          <button key={t.id} role="tab" aria-selected={false} aria-disabled="true" className="pt-ct locked" data-locked={t.id} aria-label={`${marketById[t.id].name}, 잠김`} onClick={() => { play('insufficient'); toast(`${marketById[t.id].name}: ${lockedHint(t.id, lk.trades)}`, 3500); }}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          </button>
        );
        return (
        <button key={t.id} role="tab" aria-selected={t.id === market} className={'pt-ct sw-' + sw + (t.id === market ? ' on' : '') + (ss?.badge ? ' shut' : '')} data-mkt={t.id} data-posdir={t.posDir ?? undefined} aria-label={marketById[t.id].name} data-swing={sw} data-session={ss?.state} onClick={() => {
          if (t.id === market) {
            toggleCoinInfo();
            return;
          }
          setTrade({ market: t.id });
          // 날다람쥐코인(FLY)을 처음 열었다: 숲 신문 한 줄(생마다 한 번)
          if (marketById[t.id].synthetic && !useProto.getState().seen.flyNews) { useProto.getState().patch({ seen: { ...useProto.getState().seen, flyNews: true } }); toast(`[도토리일보] ${marketById[t.id].name} 상장. 숲이 들썩인다.`, 6000); }
        }}>
          <Coin id={t.id} size={22} />
          {t.id === market && <span className="nm">{marketById[t.id].name}</span>}
        </button>
        );
      })}
    </div>
    {canOpenCoinInfo && info && <CoinInfoCard id={info} now={now} onClose={() => setInfo(null)} />}
    </>
  );
  const quote = (
    <div className="pt-quote">
      <button type="button" className="qn" data-coininfo-open aria-label={`${m.name} 소개 보기`} aria-haspopup="dialog" disabled={!canOpenCoinInfo} onClick={toggleCoinInfo}>
        {m.name}{canOpenCoinInfo && <i className="inf" aria-hidden="true">i</i>}
      </button>
      {/* 폰 문자함: 볼 것이 있을 때만 이 자리에 작은 봉투가 선다(새 칸을 늘리지 않는다) */}
      <InboxMark keep={!!status}>{status ?? '현재가'}</InboxMark>
      <div className="px"><span className={tab.pct >= 0 ? 'up' : 'down'}><Tri up={tab.pct >= 0} />{pctTxt(tab.pct).slice(1)}</span><b>{fmtPrice(market, px)}</b></div>
    </div>
  );
  // 날다람쥐코인은 값이 시각의 함수라 지난 값을 언제든 다시 셀 수 있다(U-57): 차트를 함수 값으로 그린다
  const flyChart = marketById[market].synthetic && flySec !== null;
  const wins = chartWins(g);
  const win = wins[winAt % wins.length];
  const chartHist = flyChart ? flySeconds(flySec!, Math.max(win, CHART_SEC)) : hist;
  // 차트 창(완납 선물): 누를 때마다 다음 창. 차트 칸 귀퉁이에 얹어 차트를 줄이지 않는다
  const winBtn = wins.length > 1 ? (
    <button className={'pt-zoom' + (kitFlash ? ' kit-new' : '')} data-zoom={win} aria-label={`차트 창 바꾸기, 지금 ${winLabel(win)}`} onClick={() => { play('ui_tap'); setWinAt((i) => (i + 1) % wins.length); }}>{winLabel(win)} ⇄</button>
  ) : null;
  const chart = <PChart market={market} hist={chartHist} pos={pos} win={win} corner={winBtn} />;


  const akName = (kind: 'tp' | 'sl', k: number) => `${kind === 'tp' ? '+' : '−'}${Math.round(k * 100)}%`;
  const marginChips = (
    <div className="pt-mg k6" data-hl="mg" role="radiogroup" aria-label="증거금">
      {MARGIN_PCTS.filter((p) => p < 100).map((p) => (
        <button key={p} role="radio" aria-checked={!keepOn && pct === p} className={'pt-chip' + (!keepOn && pct === p ? ' on' : '')} onClick={() => setTrade({ pct: p, keep: false })}>
          <b>{`${p}%`}</b><small>{comma(marginFromPct(run.cash, lev, p, feeRate(g, lev)))}</small>
        </button>
      ))}
      {/* 정산 빼고 전부(U-42 ③): 다음 정산에 낼 돈은 손에 남긴다 — 정산을 굶기지 않고 판을 키우는 길 */}
      <button role="radio" aria-checked={keepOn} className={'pt-chip keep' + (keepOn ? ' on' : '')} data-keep={keepM} onClick={() => { setTrade({ keep: true }); if (keepM < 1) say(`다음 정산에 낼 ${comma(Math.round(dueAll))}도 모자란다.`); }}
        aria-label={`정산 빼고 전부: ${comma(Math.round(dueAll))}은 남기고 ${comma(keepM)}`}>
        <b>정산 빼고</b><small>{keepM > 0 ? comma(keepM) : '걸 돈 없음'}</small>
      </button>
      <button role="radio" aria-checked={!keepOn && pct === 100} className={'pt-chip' + (!keepOn && pct === 100 ? ' on' : '')} onClick={() => setTrade({ pct: 100, keep: false })}>
        <b>전부</b><small>{comma(marginFromPct(run.cash, lev, 100, feeRate(g, lev)))}</small>
      </button>
    </div>
  );
  const chooseLeverage = (nt: (typeof ruler)[number]) => {
    if (nt.seal) askWaiver(nt.lev);
    else if (nt.locked) say(nt.lockText!, false);
    else setTrade({ lev: nt.lev });
  };
  const leverageRuler = (
    <div className="pt-ruler" data-hl="ruler" role="radiogroup" aria-label="배율">
      {ruler.map((nt) => (
        <button key={nt.lev} role="radio" aria-checked={nt.lev === lev} aria-label={`${nt.lev}배${nt.locked ? ' 잠김' : ''}`}
          className={'nt' + (nt.lev === lev ? ' on' : '') + (nt.hot ? ' hot' : '') + (nt.locked && !nt.seal ? ' locked' : '') + (nt.seal ? ' seal' : '')} data-lev={nt.lev}
          onClick={() => chooseLeverage(nt)}>
          {nt.locked && !nt.seal && <i><Lock size={12} /></i>}
          <b>{nt.lev}</b>
        </button>
      ))}
    </div>
  );
  const canHalf = netNow > 0 && !!rawPos && rawPos.margin0 / 2 >= (balance.trading.minMargin as number) && !rawPos.buf && run.marketStatus === 'open';
  const closed = !pos && result?.market === market ? result : null;
  const side = pos?.dir ?? direction;
  const stopRow = (kind: 'tp' | 'sl') => {
    const label = kind === 'tp' ? '익절' : '손절';
    const choices = [null, ...EXIT_PRESETS[kind]];
    const current = choices.find((k) => k !== null && acIs(kind, k)) ?? null;
    const roe = kind === 'tp' ? curTp : curSl;
    const caption = current !== null ? akName(kind, current)
      : roe === null ? '없음' : sctx ? stopLabel(roe, sctx, kind) + ' 도토리' : pctOf(roe);
    const adjust = (d: 1 | -1) => {
      const next = stepOf(choices, current, d);
      return <button aria-label={label + (d === 1 ? ' 높이기' : ' 낮추기')} data-stop={kind} data-ak={kind + (next ?? 0)} disabled={next !== null && !sctx}
        onClick={() => { if (next === null) setRoe(kind, null); else setAcorn(kind, next); }}><Chev dir={d === 1 ? 'r' : 'l'} /></button>;
    };
    return <div className="lt-setting" data-stop={kind} role="group" aria-label={label}><span>{label}</span>{adjust(-1)}<b>{caption}</b>{adjust(1)}</div>;
  };
  const signWaiver = () => {
    if (waiver === null) return;
    const r = act({ type: 'signWaiver' });
    if (r.ok) { play('paw_stamp'); setTrade({ lev: waiver }); }
    else say(r.msg ?? '찍을 수 없습니다');
    setWaiver(null);
  };
  return frame(<>
    {coins}
    <section className="lt-market" data-liqdir={pos ? (side === 1 ? 'down' : 'up') : undefined}
      style={pos ? { '--danger': danger.toFixed(3) } as CSSProperties : undefined}>
      {quote}{chart}
      <LitePosition key={gen + '/' + market} positionKey={posKey} idle={tr.afterTrade} filledAt={afterTradeAt}
        amount={closed?.pnl ?? (pos ? netNow : Math.floor(run.cash))}
        roe={pos ? netRoe : closed?.roe ?? null}
        label={closed ? { liq: '강제 청산', close: '포지션 청산 완료', tp: '익절', sl: '손절' }[closed.kind] : pos ? '평가 손익' : '주문 가능 금액'}
        leverage={pos?.lev ?? null} result={closed?.kind} finishPortrait={closed?.portrait} savePct={closed?.savePct} talisman={closed?.talisman} spark={sparkBoost(run.winStreak)} winStreak={run.winStreak} settlementShort={settlementShort(g, fc)}
        danger={danger} direction={side}
        liquidation={fmtPrice(market, pos?.liq ?? prev.liq)} panelRef={plRef}
        executionKey={closed ? 'close-' + closed.tick : pos && entered ? 'open-' + entered : ''} />
    </section>
    <section className="pt-order lt-settings" aria-label="주문 설정">
      <div className="lt-scale-row lt-leverage">
        {waiver !== null && !pos ? <div className="lt-consent"><span>{waiver}배 위험 고지<br />시세가 반대로 움직이면 증거금을 모두 잃을 수 있습니다.</span>
          <button onClick={() => setWaiver(null)}>취소</button><button onClick={signWaiver}>발도장 찍기</button></div> : <>
          <div className="lt-setting-label"><span>레버리지</span><b>{lev}배</b></div>
          {!pos && leverageRuler}
        </>}
      </div>
      <div className="lt-scale-row">
        <div className="lt-setting-label"><span>{addOpen ? '추가 증거금' : '증거금'}</span><b>{comma(Math.round(addOpen || !rawPos ? prev.margin : rawPos.margin0))} 도토리</b>
          {(!pos || addOpen) && (prev.fee > 0 ? <span className="lt-fee">수수료 {comma(prev.fee)} 도토리</span>
            // 첫 10거래 무료(2026-12-08): 수수료 칸이 비는 대신 남은 무료 거래 수를 적는다. 무료로 연 판은 반 익절 전까지 추가 진입도 무료다(수는 줄지 않는다). 길잡이 판은 세지 않는다
            : !flyGuide && addFree ? <span key={pos ? 'add' : 'free-' + evLeft} className="lt-fee" data-fee-free={pos ? 'add' : evLeft}>{pos ? '수수료 무료' : feeEventChip(evLeft, 0).text}</span>
            : !flyGuide && traitFree ? <span className="lt-fee" data-fee-free="trait">수수료 무료</span>
            // 문자함의 번개 해피아워(2분): 그동안 여는 판은 수수료가 없다
            : !flyGuide && happyHourLeft(run) > 0 ? <span className="lt-fee" data-fee-free="happy">수수료 무료</span> : null)}</div>
        {(!pos || addOpen) && marginChips}
        {pos && addOpen && <button className="lt-add" onClick={() => setAddOpen(false)}>취소</button>}
        {pos && !flyGuide && <button className="lt-add" data-add={addOpen ? 'open' : 'shut'} disabled={addOpen && !!prev.reason}
          onClick={() => { if (addOpen) doAdd(); setAddOpen(!addOpen); }}>{addOpen ? '추가로 넣기' : '추가 진입'}</button>}
      </div>
      {/* 뜯긴 안전벨트(이번 생의 사정): 출구 칸은 펼쳐지지 않고, 누르면 카드의 한 줄을 말한다 */}
      <details className="pt-sheet lt-stops" data-hl="cond" aria-label="출구" data-trait-lock={tfx.noStops ? 'stops' : undefined}
        onToggle={tfx.noStops ? (e) => { if (e.currentTarget.open) e.currentTarget.open = false; } : undefined}>
        <summary aria-disabled={tfx.noStops || undefined} onClick={tfx.noStops ? (e) => { e.preventDefault(); traitSay('stops')(); } : undefined}><span>익절 <b>{tfx.noStops ? '없음' : tpTxt}</b></span> <span>손절 <b>{tfx.noStops ? '없음' : slTxt}</b></span><Chev /></summary>
        {!tfx.noStops && stopRow('tp')}{!tfx.noStops && stopRow('sl')}
      </details>
      {kitOn && <div className="lt-tools">
        {!pos && <button className={kitCls} data-split aria-pressed={split} onClick={() => setSplit(!split)}>쪼개 넣기</button>}
        {pos && (tfx.noWater ? <button className={kitCls} data-water data-trait-lock="water" aria-disabled="true" onClick={traitSay('water')}>물타기</button>
          : <button className={kitCls} data-water disabled={waterAmt < 1} onClick={doWater}>물타기</button>)}
        {pos && pos.lev <= levCapNow(g.run) && <button className={kitCls} data-flip onClick={doFlip}>뒤집기</button>}
        {pos && (tfx.noHalf ? <button className={kitCls} data-half="off" data-trait-lock="half" aria-disabled="true" onClick={traitSay('half')}>반 익절</button>
          : <button className={kitCls} data-half={canHalf ? 'on' : 'off'} disabled={!canHalf} onClick={doHalf}>반 익절</button>)}
        <button className={kitCls} data-daylimit onClick={() => act({ type: 'setDayLimit', value: stepOf(DAY_OPTS, dayLim, 1) })}>하루 한도 {dayLim === null ? '없음' : comma(dayLim)}</button>
      </div>}
      {!pos && <WeekGapChip />}
    </section>
    <div className="pt-orders lt-actions" data-hl={pos ? undefined : 'orders'}>
      <div className="lt-directions">
        {([1, -1] as const).map((dir) => <button key={dir} className={'pt-btn ' + (dir === 1 ? 'long' : 'short')}
          disabled={!!pos} aria-pressed={side === dir}
          onClick={() => setDirection(dir)}><Tri up={dir === 1} />{dir === 1 ? '롱' : '숏'}</button>)}
      </div>
      <div className="lt-execute">
        {(note || ((!pos || addOpen) && prev.reason)) && <span className="lt-feedback" role="status">{note?.text ?? prev.reason}</span>}
        <button className={'pt-btn lt-submit' + (pos ? ' close' : '')} data-hl={pos ? 'closeBtn' : undefined}
          data-tray-close={pos ? market : undefined} disabled={!pos && (!!prev.reason || waiver !== null)}
          onClick={() => pos ? doClose() : doOpen(direction)}>{pos ? '포지션 청산' : '거래하기'}</button>
      </div>
    </div>
  </>, pos ? ' lt-held' : '');
}

const COIN_INFO = (coinInfoJson as { coins: Record<string, { lore: string; rumor: string }> }).coins;
const COIN_KIND: Record<string, string> = { DTC: '코인', BTH: '코인', MDT: '밈코인', SMS: '주식', JQQ: '지수', FLY: '밈코인' };
/** 종목 소개 카드(보기만 한다) */
function CoinInfoCard({ id, now, onClose }: { id: string; now: Date; onClose: () => void }) {
  // 숲 단타방의 쏠림: 이 종목에 지금 실제로 열린 판이 셋 이상일 때만 한 줄(카드를 연 동안만 읽는다)
  useGuestWatch();
  const crowd = useCrowd(id);
  const m = marketById[id];
  const t = COIN_INFO[id];
  if (!m || !t) return null;
  const ses = SESSIONS[id] ? sessionOf(id, now, null) : null;
  const hours = SESSIONS[id] ? `평일 본장 ${sessionHoursKst(id, now)} (한국 시간)` : '24시간, 주말에도 쉬지 않는다';
  const nowTxt = ses ? (ses.state === 'open' ? '지금 장중' : ses.state === 'after' ? '지금 본장 마감, 그래도 조금 움직인다' : ses.state === 'holiday' ? '장중인데 조용함, 휴장인 듯' : '지금 본장 마감') : '지금 열려 있음';
  return (
    <section className="pt-coininfo" data-coininfo={id} role="dialog" aria-label={`${m.name} 소개`}>
      <header className="lt-info-head">
        <Coin id={id} size={40} />
        <div><small>{COIN_KIND[id] ?? '종목'}</small><h2>{m.name}</h2></div>
        <button type="button" className="lt-info-close" onClick={onClose}>닫기</button>
      </header>
      <dl className="lt-info-rows">
        <div><dt>소개</dt><dd>{t.lore}</dd></div>
        <div><dt>숲의 소문</dt><dd>{t.rumor}</dd></div>
        <div><dt>거래 시간</dt><dd>{ses ? hours : '매일 24시간'}</dd></div>
        {ses && <div><dt>장 상태</dt><dd>{nowTxt}</dd></div>}
        {crowd && <div data-coin-crowd><dt>지금 손님</dt><dd><CrowdBar market={id} /></dd></div>}
      </dl>
    </section>
  );
}
