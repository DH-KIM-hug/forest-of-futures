// 거래 탭·시간표의 읽기 모델. 화면은 이것만 읽는다(시험: tests/ui/m8_trade.test.ts).
import { balance, marketById, marketDefs, tipsData } from '../../engine/data';
import {
  closeBackNow, entryFee, freeAddOn, levCapNow, liqPrice, marginFromPct, MAX_POSITIONS, pnlOf, roePct, shortInsurance, stopPrice, waiverAvailable,
} from '../../engine/futures';
import { dealLevCap } from '../../engine/dealFx';
import { traitLevLocked, traitLockText, traitMarketLocked } from '../../engine/liteTraits';
import { futuresGate, tradeGate } from '../../engine/progression';
import { addFeeMul, effectiveLevCaps, feeRate, openingEvent, paidFeeRate } from '../../engine/skilltree';
import { price, refPrice } from '../../engine/selectors';
import { comma } from '../../engine/util';
import type { AwayReport, GameState, Position } from '../../engine/types';

const T = balance.trading;
export const LEV_OPTIONS = T.leverageOptions as number[];
export const MARGIN_PCTS = T.marginPctOptions as number[];
export const SL_OPTIONS = T.slRoeOptions as (number | null)[];
export const TP_OPTIONS = T.tpRoeOptions as (number | null)[];
export const CHART_SECONDS = 120;

export const fmtPrice = (market: string, p: number): string => {
  const d = marketById[market]?.decimals ?? 0;
  return p.toLocaleString('ko-KR', { minimumFractionDigits: d, maximumFractionDigits: d });
};

// ── 차트 눈금 (AC-v2-145) ───────────────────────────────────────────────
export interface ChartModel {
  lo: number; // 여백을 더한 세로축
  hi: number;
  dataLo: number;
  dataHi: number;
  spanPct: number; // 화면 전체(세로축 길이) ÷ 가운데 값 × 100
  label: string; // '화면 전체 0.06%'
  n: number;
}
/** 최근 가격 열의 범위에 세로축을 맞춘다. 여백은 위아래 각 4%, 범위가 0이면 가격의 0.02%를 최소 폭으로 쓴다. */
/** span = 세로 폭을 셀 최근 값의 수(기본 2분). 긴 창의 차트는 보이는 값 전부로 센다 */
export function chartModel(prices: number[], span = CHART_SECONDS): ChartModel {
  const data = prices.slice(-span);
  if (data.length === 0) return { lo: 0, hi: 1, dataLo: 0, dataHi: 1, spanPct: 0, label: '', n: 0 };
  let dLo = Math.min(...data);
  let dHi = Math.max(...data);
  const mid0 = (dLo + dHi) / 2;
  const minSpan = mid0 * 0.0002;
  if (dHi - dLo < minSpan) {
    dLo = mid0 - minSpan / 2;
    dHi = mid0 + minSpan / 2;
  }
  const pad = (dHi - dLo) * 0.04;
  const lo = dLo - pad;
  const hi = dHi + pad;
  const spanPct = ((hi - lo) / ((hi + lo) / 2)) * 100;
  return { lo, hi, dataLo: dLo, dataHi: dHi, spanPct, label: `차트 세로 폭 ${spanPct.toFixed(2)}%`, n: data.length };
}

/** 지금 장: 최근 60초의 움직임을 '평소'(정산 봉 폭)와 비교. */
export function marketMood(g: GameState, market: string, hist: number[]): '잔잔함' | '보통' | '격동' {
  const h = hist.slice(-60);
  if (h.length < 10) return '보통';
  const mean = h.reduce((a, b) => a + b, 0) / h.length;
  const range = (Math.max(...h) - Math.min(...h)) / mean;
  const avg = g.run.mkt.avg[market]?.range180 ?? tipsData.defaultAvg[market]?.range180 ?? 0.0021;
  const usual = avg * Math.sqrt(60 / 180);
  const r = range / usual;
  return r < 0.7 ? '잔잔함' : r > 1.6 ? '격동' : '보통';
}

// ── 종목 꼬리표 ─────────────────────────────────────────────────────────
export interface MarketTab { id: string; name: string; pct: number; hasPos: boolean; posRoe: number | null; /** 포지션 방향(없으면 null) */ posDir: 1 | -1 | null; /** 지금 정리하면 늘거나 주는 돈(수수료 포함). 없으면 null */ posNet: number | null }
export function marketTabs(g: GameState): MarketTab[] {
  const run = g.run;
  return marketDefs.filter((m) => m.tradable).map((m) => {
    const p = run.positions[m.id];
    const net = p ? closeBackNow(run, p, price(run, m.id)) - p.margin0 - p.feesPaid : null; // 이번 생의 사정(나올 때 수수료, 환급)까지 든 엔진의 셈
    return { id: m.id, name: m.name, pct: (price(run, m.id) / refPrice(run, m.id) - 1) * 100, hasPos: !!p, posRoe: p ? roePct(p, price(run, m.id)) : null, posDir: p ? p.dir : null, posNet: net };
  });
}

// ── 주문 미리보기 ───────────────────────────────────────────────────────
export interface OrderPreview {
  margin: number;
  fee: number;
  liq: number;
  liqPct: number; // 지금 가격 대비 청산가(%)
  info: string;
  reason: string | null; // 지금 못 들어가는 이유
}
export function orderPreview(g: GameState, market: string, dir: 1 | -1, lev: number, pct: number): OrderPreview {
  const run = g.run;
  const p = price(run, market);
  // 스킬트리 할인·보험료가 든 수수료율. 든 판이 있으면 추가 진입이다: 엔진 addToPosition 과 같은 셈
  // (오픈 기념이 있는 판: 무료로 연 판은 반 익절 전까지 추가 진입도 무료. 반 익절을 한 판과 수수료를 내고 연 판은 그 판의 수수료율과 내는 수수료율 가운데 큰 쪽)
  const held = run.positions[market];
  const heldRate = held ? held.feeRate ?? T.feeRate : 0;
  const rate = held ? (!openingEvent() || freeAddOn(held) ? heldRate : Math.max(heldRate, paidFeeRate(g, held.lev, { market }))) * addFeeMul(run) : feeRate(g, lev, { allIn: pct >= 100, market });
  const margin = marginFromPct(run.cash, lev, pct, rate);
  const fee = entryFee(margin * lev, rate);
  const liq = dir === 1 ? p * (1 - 1 / lev + T.maintenanceRate) : p * (1 + 1 / lev - T.maintenanceRate);
  const liqPct = (liq / p - 1) * 100;
  let reason: string | null = null;
  if (run.marketStatus === 'delayed') reason = '시세 지연 중에는 진입할 수 없습니다';
  else if (run.marketStatus === 'halted') reason = '시장이 정지되어 있습니다';
  // 이번 생의 사정(liteTraits.ts)이 새 판을 막은 종목, 배율: 카드의 짧은 한 줄
  else if (!held && traitMarketLocked(run, market)) reason = traitLockText(run, 'market');
  else if (!held && traitLevLocked(run, lev)) reason = traitLockText(run, 'lev');
  else if (margin < T.minMargin) reason = '증거금이 모자랍니다';
  else if (margin + fee > run.cash) reason = '현금 부족';
  else if (lev > levCapNow(run)) reason = levLockText(g, lev);
  else if (!run.positions[market] && Object.keys(run.positions).length >= MAX_POSITIONS) reason = `포지션은 종목마다 하나, 최대 ${MAX_POSITIONS}개입니다`;
  const lp = `${liqPct >= 0 ? '+' : '−'}${Math.abs(liqPct).toFixed(1)}%`;
  return { margin, fee, liq, liqPct, info: `증거금 ${comma(margin)} · 수수료 ${comma(fee)} · 청산가 ${fmtPrice(market, liq)}(${lp})`, reason };
}

// ── 배율 눈금자 ─────────────────────────────────────────────────────────
/** 오소리와 한 약속(문자함의 「얌전히 살기」)이 그 눈금을 묶고 있나 */
const sworn = (g: GameState, lev: number): boolean => { const oath = dealLevCap(g.run); return oath !== null && lev > oath; };
export function levLockText(g: GameState, lev: number): string {
  // 약속으로 묶인 눈금은 확인서로도 거래 수로도 열리지 않는다: 약속이 끝나야 열린다
  if (sworn(g, lev)) return `오소리와 약속했다. 정산 ${g.run.levCapOverride?.settlesLeft ?? 1}번은 ${dealLevCap(g.run)}배까지만.`;
  const f = g.run.futures;
  const caps = effectiveLevCaps(g);
  const step = caps.find((c) => c.cap >= lev && c.cap > f.levCap) ?? caps[caps.length - 1];
  const need = step.closedTrades ?? 0;
  if (step.waiver && f.closedTrades >= need) return `${step.cap}배까지: 위험 고지 확인서에 발도장을 찍으면 바로 열립니다`;
  return `끝난 거래 ${need}건 뒤 ${step.cap}배 (지금 ${f.closedTrades}건)`;
}
/** seal = 막힌 것이 아니라 확인서 한 장이 남은 칸(U-47: 처음부터 200배, 생마다 한 번 발도장) */
export interface Notch { lev: number; locked: boolean; hot: boolean; lockText: string | null; seal: boolean }
export function levRuler(g: GameState): Notch[] {
  const cap = levCapNow(g.run);
  const seal = waiverAvailable(g.run);
  // 이번 생의 사정(고장 난 폰)이 잠근 눈금은 확인서로도 열리지 않는다: 카드의 한 줄을 이유로 낸다
  return LEV_OPTIONS.map((lev) => {
    const broken = traitLevLocked(g.run, lev);
    return { lev, locked: broken || lev > cap, hot: lev >= 100, lockText: broken ? traitLockText(g.run, 'lev') : lev > cap ? levLockText(g, lev) : null, seal: !broken && !sworn(g, lev) && lev > cap && seal };
  });
}

// ── 포지션 줄 ───────────────────────────────────────────────────────────
const TIP_LABEL: Record<string, string> = {
  wire_break: '속보', wire_flow: '속보', wire_vol: '속보', weasel: '창구 너구리', bear: '곰 형', viper: '독사 대부', leadroom: '리딩방 전단지',
  'friend:fox': '여우 선배', 'friend:raccoon': '절친 너구리', 'friend:bear': '곰 형', 'friend:rabbit': '이웃 토끼', 'friend:squirrel': '단짝 다람쥐',
};
const FUND_LABEL: Record<string, string> = { bank: '조합', capital: '캐피탈', shark1: '오소리', shark2: '독사', friend: '친구', tax: '세무서' };
export interface PositionView {
  market: string; name: string; dir: 1 | -1; dirText: string; lev: number; roe: number; pnl: number; margin: number;
  entry: number; liq: number; sl: number | null; tp: number | null; slRoe: number | null; tpRoe: number | null;
  tags: string[]; liqDistPct: number; back: number; reserved: boolean;
}
export function positionView(g: GameState, market: string): PositionView | null {
  const run = g.run;
  const p: Position | undefined = run.positions[market];
  if (!p) return null;
  const px = price(run, market);
  const tags: string[] = [];
  if (p.tipSource) tags.push(`출처 ${TIP_LABEL[p.tipSource] ?? p.tipSource}`);
  if (p.fundedBy) tags.push(`${FUND_LABEL[p.fundedBy] ?? p.fundedBy}에서 빌린 돈`);
  return {
    market, name: marketById[market].name, dir: p.dir, dirText: p.dir === 1 ? '롱' : '숏', lev: p.lev, roe: roePct(p, px), pnl: pnlOf(p, px), margin: p.margin,
    entry: p.entry, liq: liqPrice(p), sl: p.slRoe !== null ? stopPrice(p, p.slRoe) : null, tp: p.tpRoe !== null ? stopPrice(p, p.tpRoe) : null,
    slRoe: p.slRoe, tpRoe: p.tpRoe, tags, liqDistPct: (Math.abs(px - liqPrice(p)) / px) * 100, back: closeBackNow(run, p, px), reserved: p.closeReserved,
  };
}

/** `지갑 도토코인 12,400어치 — 숏으로 지킨 비율 0%` (채굴 종목만). */
export function shortLine(g: GameState, market: string): string | null {
  if (!marketById[market]?.minable) return null;
  const s = shortInsurance(g.run, market);
  if (s.walletValue <= 0 && s.shortNotional <= 0) return null;
  return `지갑 ${marketById[market].name} ${comma(Math.floor(s.walletValue))}어치 — 숏으로 지킨 비율 ${s.ratioPct}%`;
}

// ── 잠금 3단계 (AC-v2-24) ───────────────────────────────────────────────
export interface GateLine { id: string; ok: boolean; text: string }
export function gateLines(g: GameState): GateLine[] {
  const gate = futuresGate(g);
  const t = (id: string) => gate.conditions.find((c) => c.id === id)!;
  const d = t('deposit');
  const e = t('edu');
  return [
    { id: 'edu', ok: e.met, text: `캐피탈에서 사전교육·모의거래${e.met ? '' : ` (${e.current}/${e.need})`}` },
    { id: 'deposit', ok: d.met, text: `예탁금 ${comma(d.need)} 확인` },
  ];
}
export function tradeMode(g: GameState) {
  const gate = tradeGate(g);
  const lines = gate.mode === 'readonly' ? gateLines(g) : [];
  return { mode: gate.mode, text: gate.text, lines, ready: lines.length > 0 && lines.every((l) => l.ok), cap: levCapNow(g.run), waiver: waiverAvailable(g.run) };
}

// ── 처음 세 번의 거래 설명(차트 밖 다로미 말) ───────────────────────────
const TUT = [
  '배율을 올리면 이길 때도 질 때도 그만큼 커집니다.',
  '청산가에 닿으면 증거금을 전부 잃습니다. 손절은 그 앞에 걸어 두는 선입니다.',
  '숏은 내릴 때 버는 거래입니다. 오르면 같은 만큼 잃습니다.',
];
export const tutorialLine = (g: GameState): string | null => (g.run.futures.open && g.run.futures.closedTrades < 3 ? TUT[g.run.futures.closedTrades] : null);

// ── 자리를 비운 사이 (8.6) ──────────────────────────────────────────────
const pad2 = (n: number) => String(n).padStart(2, '0');
export const clock = (ms: number): string => `${pad2(new Date(ms).getHours())}:${pad2(new Date(ms).getMinutes())}`;
export function awayDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d}일 ${h % 24}시간`;
  if (h >= 1) return `${h}시간 ${m % 60}분`;
  return `${m}분`;
}
export interface AwayRow { time: string; text: string; amount: number | null; sinceLeave: string | null; tone: 'plain' | 'loss' | 'gain' }
export interface AwayModel {
  title: string;
  rows: AwayRow[];
  footer: string | null;
  openAtLeave: string[];
  bankrupt: boolean;
  closes: number[];
  marks: number[]; // 차트 위 사건 위치(0~1)
}
export function awayModel(r: AwayReport, nowMs: number, closes: number[] = []): AwayModel {
  const leave = nowMs - r.awaySec * 1000;
  const entries = (r.entries ?? []).filter((e) => !['away', 'back', 'bankrupt'].includes(e.kind));
  const rows = entries.map((e): AwayRow => {
    const t = leave + (e.tick - r.fromTick) * 1000;
    const since = e.tick - r.fromTick;
    const isEnd = /liq|sl|tp|close/.test(e.kind);
    return {
      time: clock(t), text: e.text, amount: e.amount ?? null, sinceLeave: isEnd ? `나간 지 ${awayDuration(Math.max(0, since))}` : null,
      tone: e.kind.includes('liq') || (e.amount !== undefined && e.amount < 0) ? 'loss' : e.kind.includes('tp') && (e.amount ?? 0) > 0 ? 'gain' : 'plain',
    };
  });
  const s = r.settlementSummary;
  const footer = r.economySettlements > 0
    ? `정산은 ${r.economySettlements}회 진행됐습니다. 이자 −${comma(s.interest)}`
    : null;
  const span = Math.max(1, r.toTick - r.fromTick);
  return {
    title: `자리를 비운 사이 — ${awayDuration(r.awaySec)}`, rows, footer,
    openAtLeave: r.openAtLeave.map((p) => `${marketById[p.market]?.name ?? p.market} ${p.dir === 1 ? '롱' : '숏'} ${p.lev}배 (증거금 ${comma(p.margin)})`),
    bankrupt: r.bankrupt, closes,
    marks: entries.map((e) => Math.min(1, Math.max(0, (e.tick - r.fromTick) / span))),
  };
}
