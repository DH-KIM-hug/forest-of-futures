import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { useFx } from '../fx';
import { daromiTier, MOMENT_MS, type Moment, type Tier } from './plan';
import type { createSurface } from './pixiRenderer';
import './surfaces.css';

export type Scene = { kind: 'glow' } | { kind: 'portrait'; tier: Tier } | { kind: Moment; roe: number; at: number };
type Surface = Awaited<ReturnType<typeof createSurface>>;

function FxSurface({ scene, style }: { scene: Scene; style?: CSSProperties }) {
  const host = useRef<HTMLSpanElement>(null);
  const latest = useRef(scene);
  const refresh = useRef<() => void>();
  useLayoutEffect(() => {
    latest.current = scene;
    refresh.current?.();
  }, [scene]);
  useEffect(() => {
    const el = host.current!;
    let disposed = false, loading = false;
    let surface: Surface | undefined;
    const sync = () => {
      if (surface) { surface.wake(); return; }
      const model = latest.current;
      if (loading || document.hidden || (model.kind === 'portrait' && model.tier.band === 'none')) return;
      loading = true;
      import('./pixiRenderer').then(async ({ createSurface }) => {
        if (disposed) return;
        const ready = await createSurface(el, () => latest.current);
        if (disposed) ready.destroy();
        else surface = ready;
      }).catch(error => console.warn('거래 효과를 그릴 수 없습니다.', error));
    };
    refresh.current = sync;
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      disposed = true;
      refresh.current = undefined;
      document.removeEventListener('visibilitychange', sync);
      surface?.destroy();
    };
  }, []);
  return <span ref={host} aria-hidden="true" className={'trade-fx fx-' + scene.kind}
    data-fx={scene.kind === 'portrait' ? scene.tier.band : scene.kind} style={style} />;
}

const glow: Scene = { kind: 'glow' };
export function ChartGlow({ x, y }: { x: number; y: number }) {
  return <FxSurface scene={glow} style={{ left: x + '%', top: y + '%' }} />;
}

export const DaromiFx = memo(function DaromiFx({ roe, boost = 1 }: { roe: number | null; boost?: number }) {
  return <FxSurface scene={{ kind: 'portrait', tier: daromiTier(roe, boost) }} />;
});

type Fill = Extract<Scene, { kind: Moment }>;
export function TradeMoments() {
  const [fill, setFill] = useState<Fill | null>(null);
  const last = useRef(-Infinity);
  const anchor = useRef<HTMLSpanElement>(null);
  const [mount, setMount] = useState<HTMLSpanElement | null>(null);
  useFx(e => {
    if ((e.kind !== 'liq' && e.kind !== 'profit') || document.hidden) return;
    const at = performance.now();
    // Coalesce fills in one tick and keep separate accents at least 350 ms apart.
    if (at - last.current < 350) return;
    last.current = at;
    setFill({ kind: e.kind === 'liq' ? 'liquidation' : 'profit', roe: e.kind === 'profit' ? e.roe : 0, at });
  });
  useLayoutEffect(() => {
    if (!fill) return;
    const screen = anchor.current?.closest('.pr');
    const panel = fill.kind === 'liquidation' ? screen?.querySelector('[data-cut="liq"] .mc-panel') : null;
    const target = panel ?? screen?.querySelector('.pt-chart .plot, .mga-win');
    if (!target) return;
    // Above the cut's illustration but below its captions, or below the chart's price line.
    const el = document.createElement('span');
    el.className = 'trade-fx';
    el.setAttribute('aria-hidden', 'true');
    target.insertBefore(el, panel ? panel.querySelector('img')?.nextSibling ?? null : target.firstChild);
    setMount(el);
    return () => { el.remove(); setMount(null); };
  }, [fill]);
  useEffect(() => {
    if (!fill) return;
    const timer = window.setTimeout(() => setFill(null), Math.max(0, fill.at + MOMENT_MS - performance.now()));
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    // Classic already shakes the root through LiqStamp.
    const screen = anchor.current?.closest('.pr.lite');
    const shake = fill.kind === 'liquidation' && !motion.matches && !document.hidden
      ? screen?.animate([{ translate: '0' }, { translate: '3px -2px' }, { translate: '-2px 1px' }, { translate: '0' }],
        { duration: 190, easing: 'ease-out' }) : undefined;
    const cancel = () => { if (motion.matches || document.hidden) shake?.cancel(); };
    motion.addEventListener('change', cancel);
    document.addEventListener('visibilitychange', cancel);
    return () => {
      window.clearTimeout(timer);
      shake?.cancel();
      motion.removeEventListener('change', cancel);
      document.removeEventListener('visibilitychange', cancel);
    };
  }, [fill]);
  return <><span hidden ref={anchor} />{fill && mount && createPortal(<FxSurface scene={fill} />, mount)}</>;
}
