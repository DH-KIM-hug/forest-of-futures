// 코인 셋 길잡이(라이트, 도토코인·밤더리움·멍도토가 처음 열린 뒤 한 번): 대부와 다로미가 코인 줄을 짧게 설명하고, 도토코인 칩 하나를 직접 누르게 한다.
// 걸음표는 coinTutSteps.ts. 말풍선과 밝힘은 날다람쥐 길잡이(FlyTutorial.tsx)와 같은 그림을 쓴다. 판은 열지 않는다.
// 도토리일보 도장(LiteUnlockStamp)이 떠 있거나 장면이 떠 있으면 기다린다.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useUI } from '../../uiStore';
import { useProto } from '../protoStore';
import { useLiteUnlock } from './liteUnlock';
import { sprite } from '../sprites';
import { play } from '../audio';
import { reduced } from '../fx';
import { isLite } from '../config';
import { useSpeech, Typed } from '../speech';
import { boxOf, holePath, placeBubble, PAD, LITE_CLOSE_SELECTOR, type Box, type Layout } from './FlyTutorial';
import { COIN_ACT_MARKET, COIN_SEL, COIN_STEPS, type CoinTarget } from './coinTutSteps';
import faceThink from '../img/manga/face_think.webp';
import './flyTutorial.css';

const findEl = (t?: CoinTarget): Element | null => (t ? document.querySelector(COIN_SEL[t]) : null);

export function CoinTutorial() {
  const st = useProto((s) => s.coinTut);
  const scenes = useProto((s) => s.scenes.length);
  const tab = useProto((s) => s.tab);
  const prologue = useProto((s) => s.prologue);
  const flyRun = useProto((s) => s.flyTut === 'run');
  const stamps = useLiteUnlock((s) => s.queue.length);
  if (!isLite || st !== 'run') return null;
  const busy = scenes > 0 || prologue || tab !== 'phone' || stamps > 0 || flyRun;
  return <CoinTutorialOn busy={busy} />;
}

function CoinTutorialOn({ busy }: { busy: boolean }) {
  const tr = useUI((s) => s.trade);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  const [i, setI] = useState(0);
  const [L, setL] = useState<Layout | null>(null);
  const [bh, setBh] = useState(118);
  const [pulse, setPulse] = useState(0);
  const tapped = useRef(false);
  const at = useRef(performance.now());
  const bub = useRef<HTMLDivElement>(null);
  const step = COIN_STEPS[i];
  const isAct = step?.kind === 'act';

  useEffect(() => { setRoot(document.querySelector('.pr') as HTMLElement | null); }, []);
  // 목소리(U-36 웅얼거림): 걸음이 바뀌면 그 글을 한 글자씩 말한다
  const sp = useSpeech(step?.line ?? '', step?.who ?? 'boss', { id: i, active: !!root && !!step && !busy, delay: 0.2 });

  const finish = () => { useProto.getState().patch({ coinTut: 'done' }); };
  const go = (to: number) => {
    if (to >= COIN_STEPS.length) { play('paw_stamp'); finish(); return; }
    setI(to);
  };

  // 걸음이 바뀌면: 누름 기록을 지우고, 비출 곳이 보이게 굴린다
  useEffect(() => {
    tapped.current = false;
    at.current = performance.now();
    const el = findEl(step?.target);
    (el as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
  }, [i]);

  // 자리 재기: 비춘 곳, 코인 줄, [정리하기], 차트
  useEffect(() => {
    if (!root) return;
    let raf = 0, last = '';
    const loop = () => {
      const o = root.getBoundingClientRect();
      const lay: Layout = {
        W: o.width, H: o.height,
        target: boxOf(findEl(step?.target), o),
        coins: boxOf(document.querySelector('.pt-coins'), o),
        close: boxOf(document.querySelector(LITE_CLOSE_SELECTOR), o),
        chart: boxOf(document.querySelector('.pt-chart'), o),
        plot: null, dotY: null,
      };
      const k = JSON.stringify(lay);
      if (k !== last) { last = k; setL(lay); }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [root, i]);
  useLayoutEffect(() => { const h = bub.current?.offsetHeight; if (h && Math.abs(h - bh) > 2) setBh(h); });

  // 행동 걸음: 비춘 칩을 눌렀고(tapped), 그 종목으로 바뀌었을 때 다음
  useEffect(() => {
    if (!step || !isAct) return;
    const on = (e: Event) => { const el = findEl(step.target); if (el && el.contains(e.target as Node)) tapped.current = true; };
    document.addEventListener('click', on, true);
    return () => document.removeEventListener('click', on, true);
  }, [i]);
  useEffect(() => {
    if (!step || !isAct) return;
    if (tapped.current && tr.market === COIN_ACT_MARKET) { const t = window.setTimeout(() => go(i + 1), 260); return () => window.clearTimeout(t); }
  });

  const onCatch = () => {
    if (!step) return;
    if (performance.now() - at.current < 380) return; // 연타가 대사를 건너뛰지 않게
    if (sp.typing) { sp.finish(); return; } // 글이 나오는 중이면 다 보이고, 다시 누르면 넘어간다
    if (isAct) { play('insufficient'); setPulse((x) => x + 1); return; }
    play('ui_tap');
    go(i + 1);
  };

  if (!root || !step || busy) return null;
  const W = L?.W ?? 390, H = L?.H ?? 844;
  const tgt = L?.target ?? null;
  const pl = L ? placeBubble({ ...L, chart: L.chart }, bh) : { top: H * 0.5, below: false };
  // 대부는 빨대 컵을 든 반신, 다로미는 만화 얼굴
  const face = step.who === 'boss' ? sprite('boss') : { src: faceThink };
  const tailX = tgt ? Math.max(40, Math.min(W - 40, tgt.x + tgt.w / 2)) - 10 : null;
  const lit: Box[] = tgt ? [tgt] : [];
  const pass: Box[] = isAct && tgt ? [tgt] : [];

  return createPortal(
    <div className="ft" data-ct={step.id} data-ft-kind={step.kind} aria-live="polite">
      <div className="ft-dim" style={{ clipPath: holePath(W, H, lit) }} aria-hidden="true" />
      <div className="ft-catch" style={{ clipPath: holePath(W, H, pass) }} onClick={onCatch} />
      {tgt && <i key={'r' + pulse} className={'ft-ring' + (isAct ? ' act' : '') + (pulse ? ' no' : '')} style={{ left: tgt.x - PAD, top: tgt.y - PAD, width: tgt.w + PAD * 2, height: tgt.h + PAD * 2 }} aria-hidden="true" />}
      <div ref={bub} key={step.id} className={'ft-bub ft-' + step.who + (pl.below ? ' below' : ' above')} style={{ top: pl.top, ...(tailX !== null ? { ['--tx' as string]: `${tailX - 10}px` } : {}) } as CSSProperties} onClick={onCatch} role="dialog" aria-label={step.who === 'boss' ? '오소리 대부' : '다로미'}>
        {face && <span className="ft-face"><span className="ft-ph"><img src={face.src} alt="" draggable={false} /></span>{step.sfx && <b className="ft-sfx" aria-hidden="true">{step.sfx}</b>}</span>}
        <div className="ft-say">
          <small className="ft-who">{step.who === 'boss' ? '오소리 대부' : '다로미'}</small>
          <p><Typed text={step.line} shown={sp.shown} /></p>
          <span className="ft-hint">{isAct ? '반짝이는 곳을 눌러요' : '눌러서 계속'}</span>
        </div>
        {tgt && tailX !== null && <i className="ft-tail" aria-hidden="true" />}
        <button className="ft-skip" data-ft-skip onClick={(e) => { e.stopPropagation(); play('ui_tap'); finish(); }}>건너뛰기</button>
      </div>
    </div>,
    root,
  );
}
