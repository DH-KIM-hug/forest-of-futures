// 날다람쥐코인 길잡이(라이트, 프롤로그 바로 뒤): 오소리 대부가 빨대를 물고 자기 거래소를 보여 준다. 걸음표는 flyTutSteps.ts.
// 말만 하는 걸음은 아무 데나 누르면 넘어가고, 행동 걸음은 비춘 단추를 진짜로 눌러야 넘어간다(그 밖은 눌리지 않는다).
// 거래 화면(Trade.tsx)은 건드리지 않는다: 이미 붙은 data 속성과 class 로 단추를 찾아 그 둘레만 뚫어 둔다.
// 말풍선은 비춘 단추, 종목 줄, [정리하기]를 덮지 않는 자리에 뜬다. 장면(컷인)이 뜨면 잠깐 비켜 준다.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useGame } from '../../../store/gameStore';
import { useUI } from '../../uiStore';
import { useProto } from '../protoStore';
import { balance } from '../../../engine/data';
import { forecast } from '../../../engine/settlement';
import { flySeconds } from '../../../engine/feed/fly';
import { flySecOf } from '../flyWind';
import { chartModel, fmtPrice, marketTabs } from '../../vm/trade';
import { closedMath } from '../watch';
import { sprite } from '../sprites';
import { play } from '../audio';
import { reduced } from '../fx';
import { isLite, pdev } from '../config';
import { markTip } from '../guide';
import { clearTutorialStops } from '../tutorial';
import { setTutTrade } from '../tutTrade';
import { FT_STEPS, FT_LEV, FT_PCT, FT_SHOW_LEV, ftActDone, ftNext, ftJump, ftResume, ftSeenBefore, markFtSeen, type FtCtx, type FtStep, type FtTarget } from './flyTutSteps';
import type { Position } from '../../../engine/types';
import faceThink from '../img/manga/face_think.webp';
import faceHappy from '../img/manga/face_happy.webp';
import { useLiteSignOn } from '../NameSign';
import { useSpeech, Typed } from '../speech';
import './flyTutorial.css';

const MR = balance.trading.maintenanceRate as number;
export const LITE_CLOSE_SELECTOR = '.lt-submit[data-hl="closeBtn"]';
/** 비출 곳 → 화면 조각. 거래 화면에 원래 붙은 속성과 class 를 쓴다 */
const TARGETS: Record<FtTarget, string | (() => Element | null)> = {
  flyTab: '.pt-coins .pt-ct.on',
  quote: '.pt-quote',
  wind: () => document.querySelector('.pt-wind') ?? document.querySelector('.pt-chart'),
  chart: '.pt-chart',
  orders: '.pt-orders .lt-directions',
  lev50: `.pt-ruler [data-lev="${FT_LEV}"]`,
  lev200: `.pt-ruler [data-lev="${FT_SHOW_LEV}"]`,
  mg25: () => Array.from(document.querySelectorAll('.pt-mg button')).find((b) => b.querySelector('b')?.textContent?.trim() === `${FT_PCT}%`) ?? null,
  tpArrows: '.lt-stops [data-stop="tp"]',
  slArrows: '.lt-stops [data-stop="sl"]',
  orderBtns: '.pt-orders',
  posNet: '.lt-position [data-hl="posNet"]',
  posLiq: '.lt-position [data-hl="posLiq"]',
  close: LITE_CLOSE_SELECTOR,
  settle: '.pr-hud [data-lite-settle]',
  loan: '.pr-tabs [data-tab="map"]', // 아래 대출 탭(U-63)
};
const find = (t: FtTarget | undefined): Element | null => {
  if (!t) return null;
  const s = TARGETS[t];
  return typeof s === 'string' ? document.querySelector(s) : s();
};

export interface Box { x: number; y: number; w: number; h: number }
export interface Layout { W: number; H: number; target: Box | null; coins: Box | null; close: Box | null; plot: Box | null; dotY: number | null; /** 차트(.pt-chart) 전체 */ chart: Box | null }
export const boxOf = (el: Element | null, o: DOMRect): Box | null => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  return { x: r.left - o.left, y: r.top - o.top, w: r.width, h: r.height };
};
const hit = (a: Box, b: Box | null, pad = 0) => !!b && a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
export const PAD = 6;
/** 구멍 뚫린 덮개(evenodd): 겉 사각형 + 구멍들 */
export const holePath = (W: number, H: number, holes: Box[]) => `path(evenodd, 'M0 0H${W}V${H}H0Z${holes.map((b) => `M${b.x - PAD} ${b.y - PAD}h${b.w + PAD * 2}v${b.h + PAD * 2}h${-(b.w + PAD * 2)}Z`).join('')}')`;

/** 말풍선 자리: 비춘 곳, 종목 줄, [정리하기]를 덮지 않고 비춘 곳에 가장 가까운 높이 */
export function placeBubble(L: Pick<Layout, 'W' | 'H' | 'target' | 'coins' | 'close'> & { chart?: Box | null }, bh: number): { top: number; below: boolean } {
  // 차트를 밝혀 둘 때(주문 뒤)는 말풍선이 차트 위에 얹히지 않게 한다
  const avoid = [L.target, L.coins, L.close, L.chart ?? null].filter(Boolean) as Box[];
  const t = L.target;
  const want = t ? t.y + t.h / 2 : L.H * 0.56;
  let best: { top: number; d: number } | null = null;
  for (let top = 8; top + bh <= L.H - 8; top += 4) {
    const b = { x: 10, y: top, w: L.W - 20, h: bh };
    if (avoid.some((a) => hit(b, a, PAD + 4))) continue;
    const d = t ? Math.min(Math.abs(top - (t.y + t.h)), Math.abs(top + bh - t.y)) : Math.abs(top + bh / 2 - want);
    if (!best || d < best.d) best = { top, d };
  }
  const top = best?.top ?? Math.max(8, L.H - bh - 110);
  return { top, below: !!t && top >= t.y + t.h / 2 };
}

/** 어디를 밝히고 어디를 누르게 하나(순수). 행동 걸음은 비춘 단추만 눌리고, 들고 있는 동안은 [정리하기]도 눌린다.
 *  주문 뒤(들고 있는 동안)는 차트를 밝혀 둔다(사용자: 결과를 기다리는 동안 차트를 지켜보게). 기다리는 걸음은 그 차트에 얇은 테두리를 둘러 자리를 알린다 */
export function spotsOf(step: Pick<FtStep, 'kind' | 'phase' | 'target'>, L: Pick<Layout, 'target' | 'close' | 'chart'>): { pass: Box[]; lit: Box[]; chart: Box | null; watch: Box | null } {
  const tgt = L.target;
  const isAct = step.kind !== 'text';
  const pass: Box[] = [];
  if (isAct && tgt) pass.push(tgt);
  if (step.phase === 'hold' && L.close && !(isAct && tgt && step.target === 'close')) pass.push(L.close);
  const chart = step.phase === 'hold' ? L.chart : null;
  const base = tgt ? [tgt, ...pass.filter((b) => b !== tgt)] : pass;
  return { pass, lit: chart ? [...base, chart] : base, chart, watch: step.kind === 'wait' ? chart : null };
}

export function FlyTutorial() {
  const st = useProto((s) => s.flyTut);
  if (!isLite || st !== 'run') return null;
  return <FlyTutorialOn />;
}

function FlyTutorialOn() {
  const g = useGame((s) => s.g);
  const tr = useUI((s) => s.trade);
  const scenes = useProto((s) => s.scenes.length);
  const tab = useProto((s) => s.tab);
  const prologue = useProto((s) => s.prologue);
  // 차용증(이름 적기)이 먼저: 찍을 때까지 길잡이는 숨어 기다린다
  const signing = useLiteSignOn();
  const run = g.run;
  const rawPos = run.positions.FLY as Position | undefined;
  const [root, setRoot] = useState<HTMLElement | null>(null);
  // 화면 확인용(&pdev=lite_tut&pftat=loan): 그 걸음부터
  const [i, setI] = useState(() => { const at = pdev ? new URLSearchParams(window.location.search).get('pftat') : null; const j = at ? FT_STEPS.findIndex((x) => x.id === at) : -1; return j >= 0 ? j : ftResume(!!rawPos); });
  const [canSkip] = useState(ftSeenBefore);
  const [L, setL] = useState<Layout | null>(null);
  const [bh, setBh] = useState(118);
  const [pulse, setPulse] = useState(0);
  const tapped = useRef(false);
  const at = useRef(performance.now());
  const bub = useRef<HTMLDivElement>(null);
  /** 들고 있던 판(닫힌 뒤 손익을 센다) · 닫힌 판 · 시작할 때 정산 번호 */
  const lastPos = useRef<Position | null>(rawPos ?? null);
  const [closed, setClosed] = useState<FtCtx['closed']>(null);
  const settle0 = useRef(run.settleNo);
  const step = FT_STEPS[i];
  const hidden = scenes > 0 || prologue || signing || tab !== 'phone';
  const guidingStops = !hidden && (step?.target === 'tpArrows' || step?.target === 'slArrows');

  useLayoutEffect(() => {
    if (!guidingStops) return;
    const fold = root?.querySelector<HTMLDetailsElement>('details.lt-stops');
    if (!fold) return;
    const wasOpen = fold.open;
    const keepOpen = () => { if (!fold.open) fold.open = true; };
    keepOpen();
    fold.addEventListener('toggle', keepOpen);
    return () => {
      fold.removeEventListener('toggle', keepOpen);
      fold.open = wasOpen;
    };
  }, [root, guidingStops]);

  useEffect(() => { setRoot(document.querySelector('.pr') as HTMLElement | null); }, []);
  // 오픈 기념 문자가 길잡이와 같은 때 떴으면 내려 두었다가 끝난 뒤에 다시 뜨게 한다(seen.ftHeldSms)
  useEffect(() => {
    const P = useProto.getState();
    if (!P.scenes.some((x) => x.id === 'feeEventSms')) return;
    P.patch({ scenes: P.scenes.filter((x) => x.id !== 'feeEventSms'), seen: { ...P.seen, feeEventSms: true, ftHeldSms: true } });
  }, [scenes]);
  // 길잡이가 도는 동안 여기서 여는 판은 튜토리얼 판(거래액과 승급 셈에서 뺀다). 끝날 때 끈다(finish)
  useEffect(() => { setTutTrade(true); }, []);
  // 시작할 때: 거래소를 날다람쥐로. 첫 정산 장면은 이 길잡이가 대신 말한다. 오픈 기념 문자는 끝난 뒤로 미룬다
  useEffect(() => {
    const P = useProto.getState();
    const seen = { ...P.seen };
    if (!seen.feeEventSms) { seen.feeEventSms = true; seen.ftHeldSms = true; }
    P.patch({ tab: 'phone', firstTry: Math.max(1, P.firstTry), cutCount: Math.max(1, P.cutCount), seen });
    useUI.getState().setTrade({ market: 'FLY' });
    // 손익과 청산까지는 이 길잡이가 말한다: 다음 판에 같은 설명 컷인(guide.ts pos.net, pos.liq)이 또 뜨지 않게
    markTip('pos.net'); markTip('pos.liq');
  }, []);
  // 판이 열려 있는 동안 마지막 모습을 들고 있다가, 닫히면 엔진의 거래 기록으로 손익을 센다
  useEffect(() => {
    if (rawPos) { lastPos.current = rawPos; return; }
    const p = lastPos.current;
    if (p && !closed) {
      const c = closedMath(run, p);
      setClosed({ kind: c.kind, pnl: Math.round(c.pnl) });
    }
  }, [rawPos, run, closed]);
  // 걸음이 바뀌면: 누름 기록을 지우고, 비출 곳이 보이게 굴린다
  useEffect(() => {
    tapped.current = false;
    at.current = performance.now();
    const el = find(step?.target);
    if (el && step?.target !== 'settle' && step?.target !== 'loan') (el as HTMLElement).scrollIntoView?.({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  }, [i]);

  // 자리 재기: 비춘 곳, 종목 줄, 정리하기, 차트(청산선 미리 보기)
  useEffect(() => {
    if (!root) return;
    let raf = 0, last = '';
    const loop = () => {
      const o = root.getBoundingClientRect();
      const dot = document.querySelector('.pt-chart .dot');
      const lay: Layout = {
        W: o.width, H: o.height,
        target: boxOf(find(step?.target), o),
        coins: boxOf(document.querySelector('.pt-coins'), o),
        close: boxOf(find('close'), o),
        chart: boxOf(document.querySelector('.pt-chart'), o),
        plot: step?.ghostLiq ? boxOf(document.querySelector('.pt-chart .plot'), o) : null,
        dotY: step?.ghostLiq && dot ? (() => { const r = dot.getBoundingClientRect(); return r.top + r.height / 2 - o.top; })() : null,
      };
      const k = JSON.stringify(lay);
      if (k !== last) { last = k; setL(lay); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [root, i]);
  useLayoutEffect(() => { const h = bub.current?.offsetHeight; if (h && Math.abs(h - bh) > 2) setBh(h); });

  // 대사 값
  const ctx: FtCtx = useMemo(() => {
    const fc = forecast(g);
    const t = marketTabs(g).find((x) => x.id === 'FLY');
    const net = t?.posNet ?? null;
    return {
      lev: FT_LEV, liqPct: (1 / FT_LEV - MR) * 100, interest: Math.round(fc.interest), living: Math.round(fc.living),
      up: t ? t.pct >= 0 : null, pc: 'kr',
      candles: !!document.querySelector('.pt-chart [data-candle], .pt-chart .candle'),
      net: net === null ? null : Math.round(net), closed, settled: run.settleNo > settle0.current,
    };
  }, [g, closed]);

  // 목소리(U-36 웅얼거림): 대사가 한 글자씩 나오며 소리가 난다. 걸음의 첫 글을 말한다. 같은 걸음 안에서 숫자가 바뀌어도 다시 말하지 않고, 글만 최신으로 보인다
  const lineAtStep = useMemo(() => (step ? step.line(ctx) : ''), [i]); // eslint-disable-line react-hooks/exhaustive-deps
  const sp = useSpeech(lineAtStep, step?.who ?? 'boss', { id: i, active: !!root && !!step && !hidden, delay: 0.2 });
  const liveLine = step ? step.line(ctx) : '';
  const shownLine = liveLine === lineAtStep ? <Typed text={liveLine} shown={sp.shown} /> : liveLine;

  const finish = (how: 'done' | 'skip') => {
    const P = useProto.getState();
    const seen = { ...P.seen };
    if (seen.ftHeldSms) { seen.feeEventSms = false; delete seen.ftHeldSms; }
    if (how === 'done') markFtSeen();
    // 길잡이가 건 익절과 손절(익절 +50%, 손절 −25%)은 길잡이의 판에만 쓴다. 뒤의 첫 실전 주문에 넘어가지 않게 지운다
    clearTutorialStops();
    setTutTrade(false);
    P.patch({ flyTut: how, seen });
  };
  const go = (to: number) => {
    if (to < 0) { play('paw_stamp'); finish('done'); return; }
    setI(to);
  };

  // 판이 닫히면 들고 있던 걸음에서 결과로
  useEffect(() => { const j = ftJump(i, !!closed); if (j !== i) setI(j); }, [closed, i]);
  // 행동 걸음: 비춘 단추를 누른 결과가 화면에 들어오면 다음
  const ui = { lev: tr.lev ?? null, pct: tr.pct, keep: !!tr.keep, tpK: tr.tpK ?? null, slK: tr.slK ?? null, hasPos: !!rawPos, closed: !!closed };
  useEffect(() => {
    if (!step || step.kind === 'text') return;
    if (ftActDone(step.id, ui, tapped.current)) { const t = window.setTimeout(() => go(ftNext(i, !!closed)), step.kind === 'wait' ? 500 : 260); return () => window.clearTimeout(t); }
  });
  // 비춘 단추를 누른 순간을 잡는다(누름은 그대로 단추에 간다)
  useEffect(() => {
    if (!step || step.kind === 'text' || !step.target) return;
    const on = (e: Event) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (button && find(step.target)?.contains(button)) tapped.current = true;
    };
    document.addEventListener('click', on, true);
    return () => document.removeEventListener('click', on, true);
  }, [i]);

  if (!root || !step || hidden) return null;
  const W = L?.W ?? 390, H = L?.H ?? 844;
  const tgt = L?.target ?? null;
  // 눌러도 되는 구멍과 밝힐 곳(spotsOf): 행동 걸음은 비춘 단추, 들고 있는 동안은 늘 [정리하기], 주문 뒤에는 차트를 밝혀 둔다
  const isAct = step.kind !== 'text';
  const actMissing = isAct && !tgt;
  const spots = spotsOf(step, L ?? { target: null, close: null, chart: null });
  const pass = spots.pass;
  const onCatch = () => {
    if (performance.now() - at.current < 380) return; // 연타가 대사를 건너뛰지 않게
    if (sp.typing) { sp.finish(); return; } // 글이 나오는 중이면 다 보이고, 다시 누르면 넘어간다
    if (isAct && !actMissing) { play('insufficient'); setPulse((x) => x + 1); return; }
    play('ui_tap');
    go(ftNext(i, !!closed));
  };
  const pl = L ? placeBubble({ ...L, chart: spots.chart }, bh) : { top: H * 0.5, below: false };
  // 대부는 빨대 컵을 든 반신, 다로미는 만화 얼굴(이긴 판 뒤에는 웃는 얼굴)
  const face = step.who === 'boss' ? sprite('boss') : { src: step.phase === 'post' && (closed?.pnl ?? 0) > 0 ? faceHappy : faceThink };
  const tailX = tgt ? Math.max(40, Math.min(W - 40, tgt.x + tgt.w / 2)) - 10 : null;
  const hint = isAct && !actMissing ? (step.kind === 'wait' ? '기다리거나, 포지션 청산' : '반짝이는 곳을 눌러요') : '눌러서 계속';

  return createPortal(
    <div className="ft" data-ft={step.id} data-ft-kind={step.kind} aria-live="polite">
      <div className="ft-dim" style={{ clipPath: holePath(W, H, spots.lit) }} aria-hidden="true" />
      <div className="ft-catch" style={{ clipPath: holePath(W, H, actMissing ? [] : pass) }} onClick={onCatch} />
      {tgt && <i key={'r' + pulse} className={'ft-ring' + (isAct ? ' act' : '') + (pulse ? ' no' : '')} style={{ left: tgt.x - PAD, top: tgt.y - PAD, width: tgt.w + PAD * 2, height: tgt.h + PAD * 2 }} aria-hidden="true" />}
      {spots.watch && <i className="ft-ring watch" style={{ left: spots.watch.x - PAD, top: spots.watch.y - PAD, width: spots.watch.w + PAD * 2, height: spots.watch.h + PAD * 2 }} aria-hidden="true" />}
      {step.ghostLiq && L?.plot && <GhostLiq L={L} />}
      <div ref={bub} key={step.id} className={'ft-bub ft-' + step.who + (pl.below ? ' below' : ' above')} style={{ top: pl.top, ...(tailX !== null ? { ['--tx' as string]: `${tailX - 10}px` } : {}) } as CSSProperties} onClick={onCatch} role="dialog" aria-label={step.who === 'boss' ? '오소리 대부' : '다로미'}>
        {face && <span className="ft-face"><span className="ft-ph"><img src={face.src} alt="" draggable={false} /></span>{step.sfx && <b className="ft-sfx" aria-hidden="true">{step.sfx}</b>}</span>}
        <div className="ft-say">
          <small className="ft-who">{step.who === 'boss' ? '오소리 대부' : '다로미'}</small>
          <p>{shownLine}</p>
          <span className="ft-hint">{hint}</span>
        </div>
        {tgt && tailX !== null && <i className="ft-tail" aria-hidden="true" />}
        {canSkip && <button className="ft-skip" data-ft-skip onClick={(e) => { e.stopPropagation(); play('ui_tap'); finish('skip'); }}>건너뛰기</button>}
      </div>
    </div>,
    root,
  );
}

/** 청산선 미리 보기: 지금 값에서 롱이면 아래로, 숏이면 위로 그 배율의 청산 거리. 차트 밖이면 가장자리에 화살표 */
function GhostLiq({ L }: { L: Layout }) {
  const run = useGame((s) => s.g.run);
  const plot = L.plot!;
  const sec = flySecOf(run);
  if (sec === null) return null;
  const data = flySeconds(sec, 120);
  const cm = chartModel(data, data.length);
  const pad = (cm.dataHi - cm.dataLo) * 0.1;
  const lo = cm.dataLo - pad, hi = cm.dataHi + pad;
  const last = data[data.length - 1];
  const yOf = (p: number) => (L.dotY ?? plot.y + ((hi - last) / (hi - lo)) * plot.h) + ((last - p) / (hi - lo)) * plot.h;
  const dist = (1 / FT_LEV - MR) * 100;
  const lines = [
    { k: 'long', p: last * (1 - 1 / FT_LEV + MR), label: `롱 청산 ${fmtPrice('FLY', last * (1 - 1 / FT_LEV + MR))}` },
    { k: 'short', p: last * (1 + 1 / FT_LEV - MR), label: `숏 청산 ${fmtPrice('FLY', last * (1 + 1 / FT_LEV - MR))}` },
  ];
  return (
    <>
      {lines.map((l) => {
        const y = yOf(l.p);
        const out = y < plot.y + 6 ? 'up' : y > plot.y + plot.h - 6 ? 'down' : null;
        const yy = Math.max(plot.y + 4, Math.min(plot.y + plot.h - 4, y));
        return (
          <div key={l.k} className={'ft-liq ' + l.k + (out ? ' out' : '')} data-ft-liq={l.k} style={{ left: plot.x, width: plot.w, top: yy }} aria-hidden="true">
            <b>{out === 'up' ? '▲ ' : out === 'down' ? '▼ ' : ''}{l.label}{out ? `, ${(Math.round(dist * 10) / 10).toString()}% ${out === 'up' ? '위' : '아래'}` : ''}</b>
          </div>
        );
      })}
    </>
  );
}
