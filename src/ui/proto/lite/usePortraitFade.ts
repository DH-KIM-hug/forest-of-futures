import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import phoneFrames from '../img/v6/hero/gif/phone_to_tail.gif?frames';
import { pnlPoses, type PnlPose } from '../../../tradePortrait';
import { detailsFor, type Portrait } from './positionPortrait';
import { fadeCurve, transitionFor } from './portraitTransition';

const prefersStill = () => window.matchMedia('(prefers-reduced-motion: reduce)');
const subscribeMotion = (notify: () => void) => {
  const media = prefersStill();
  media.addEventListener('change', notify);
  return () => media.removeEventListener('change', notify);
};
const isPnl = (pose: Portrait): pose is PnlPose => pnlPoses.some(p => p === pose);

interface Layer { src: string; opacity: number; phoneFrame?: number }
const loopLayer = (target: Portrait): Layer => {
  const { loop, still } = detailsFor(target);
  return { src: loop ?? still, opacity: 1 };
};

export function usePortraitFade(target: Portrait, held: boolean) {
  const reduced = useSyncExternalStore(subscribeMotion, () => prefersStill().matches, () => true);
  const [layers, setLayers] = useState<Layer[]>(() => [loopLayer(target)]);
  const [settled, setSettled] = useState(target);
  const visible = useRef(layers);
  const previous = useRef(target);
  useLayoutEffect(() => {
    const from = previous.current;
    previous.current = target;
    const end = loopLayer(target);
    const paint = (next: Layer[]) => { visible.current = next; setLayers(next); };
    const finish = () => { paint([end]); setSettled(target); };
    if (reduced || !held || from === target || !isPnl(from) || !isPnl(target)) {
      finish();
      return;
    }
    const { ms, phone } = transitionFor(from, target);
    const start = visible.current;
    const inFlight = start.find(l => l.phoneFrame !== undefined);
    const last = phoneFrames.length - 1;
    const towardTail = pnlPoses.indexOf(target) <= pnlPoses.indexOf('loss_tail_sweat');
    const useBridge = phone || inFlight;
    const firstFrame = inFlight?.phoneFrame ?? (towardTail ? 0 : last);
    const lastFrame = towardTail ? last : 0;
    const since = performance.now();
    let raf: number;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - since) / ms));
      if (t === 1) { finish(); return; }
      const out = 1 - fadeCurve(useBridge ? Math.min(1, t * 4) : t);
      const into = fadeCurve(useBridge ? Math.max(0, 4 * t - 3) : t);
      const next = start.map(l => ({ ...l, opacity: l.opacity * out })).filter(l => l.opacity > 0);
      const add = (layer: Layer) => {
        const same = next.find(l => l.src === layer.src);
        if (same) same.opacity += layer.opacity;
        else next.push(layer);
      };
      if (useBridge) {
        const phoneFrame = Math.round(firstFrame + (lastFrame - firstFrame) * t);
        add({ src: phoneFrames[phoneFrame], opacity: 1 - out - into, phoneFrame });
      }
      add({ ...end, opacity: into });
      paint(next);
      raf = requestAnimationFrame(tick);
    };
    tick(since);
    return () => cancelAnimationFrame(raf);
  }, [target, held, reduced]);

  return { layers, settled, reduced };
}
