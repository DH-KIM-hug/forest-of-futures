import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import phoneFrames from '../img/v6/hero/gif/phone_to_tail.gif?frames';
import { pnlPoses, type PnlPose } from '../../../tradePortrait';
import { detailsFor, type Portrait } from './positionPortrait';
import { fadeCurve, transitionFor } from './portraitTransition';

const preparations = import.meta.glob<string>('../img/v6/hero/gif/prep_*.gif', {
  eager: true, query: '?url', import: 'default',
});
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
    const transition = transitionFor(from, target);
    const { ms, phone } = transition;
    const prep = transition.prep && {
      src: preparations[`../img/v6/hero/gif/${transition.prep}.gif`],
      opacity: 1,
    };
    const lead = transition.leadMs ?? 0;
    const source = detailsFor(from);
    const landing = !prep && detailsFor(target).tier ? source.landing : undefined;
    const start = visible.current;
    const inFlight = start.find(l => l.phoneFrame !== undefined);
    const last = phoneFrames.length - 1;
    const towardTail = pnlPoses.indexOf(target) <= pnlPoses.indexOf('loss_tail_sweat');
    const useBridge = !prep && (phone || inFlight);
    const firstFrame = inFlight?.phoneFrame ?? (towardTail ? 0 : last);
    const lastFrame = towardTail ? last : 0;
    const pickupMs = prep && (phone || inFlight) ? 500 * Math.abs(lastFrame - firstFrame) / last : 0;
    const since = performance.now();
    let raf: number;
    const tick = (now: number) => {
      const elapsed = Math.max(0, now - since) - pickupMs;
      if (elapsed < 0) {
        const phoneFrame = Math.round(lastFrame + (lastFrame - firstFrame) * elapsed / pickupMs);
        paint([{ src: phoneFrames[phoneFrame], opacity: 1, phoneFrame }]);
        raf = requestAnimationFrame(tick);
        return;
      }
      if (prep && elapsed < lead) {
        // Start a regular rise on the first prep drawing. Only an interruption
        // needs to carry the already-visible mix into that drawing.
        if (pickupMs || (start.length === 1 && start[0].src === source.loop) || elapsed >= 70) {
          paint([prep]);
        } else {
          const keep = 1 - fadeCurve(elapsed / 70);
          const next = start.filter(l => l.src !== prep.src).map(l => ({ ...l, opacity: l.opacity * keep }));
          const remaining = next.reduce((sum, l) => sum + l.opacity, 0);
          paint([...next, { ...prep, opacity: Math.max(0, 1 - remaining) }]);
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min(1, Math.max(0, (elapsed - lead) / ms));
      if (t === 1) { finish(); return; }
      const out = 1 - fadeCurve(useBridge ? Math.min(1, t * 4) : t);
      const into = fadeCurve(useBridge ? Math.max(0, 4 * t - 3) : t);
      const outgoing = prep ? [prep] : start;
      const next = outgoing.map(l => ({ ...l, opacity: l.opacity * out })).filter(l => l.opacity > 0);
      const add = (layer: Layer) => {
        const same = next.find(l => l.src === layer.src);
        if (same) same.opacity += layer.opacity;
        else next.push(layer);
      };
      const moving = landing && next.find(l => l.src === source.loop);
      if (moving) {
        const grounded = moving.opacity * fadeCurve(Math.min(1, t * 3));
        moving.opacity -= grounded;
        add({ src: landing, opacity: grounded });
      }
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
