import { useEffect, useRef, useState } from 'react';

export type HeroLoopName =
  | 'calm' | 'empty' | 'walk' | 'walk_empty' | 'walk_front' | 'walk_back' | 'wheel'
  | 'cold_sweat' | 'liq_down' | 'gain_overhead' | 'loss_gasp';

interface LoopSpec {
  sheet: string;
  floorPhone?: boolean;
  /** Frame sequence: [cel, ms, dy, sy, rot] */
  steps: readonly [number, number, number, number, number][];
}

const WALK_BOB = [0, -2.5, -4.5, -1.5, 0, -2.5, -4.5, -1.5];
const WALK_SY = [0.97, 1.015, 1.03, 1.0, 0.97, 1.015, 1.03, 1.0];
const WALK_ROT = [-1.4, -2.2, -1.4, 0, 1.4, 2.2, 1.4, 0];

const makeWalk = (sheet: string): LoopSpec => ({
  sheet,
  steps: Array.from({ length: 8 }, (_, i) => [i, 120, WALK_BOB[i], WALK_SY[i], WALK_ROT[i]] as [number, number, number, number, number]),
});

const SPECS: Record<HeroLoopName, LoopSpec> = {
  empty: {
    sheet: 'empty',
    steps: [
      [0, 520, 0, 1.0, 0],
      [0, 480, 0, 1.018, -1.2],
      [0, 460, 0, 0.996, 0],
      [1, 130, 0, 1.0, 0],
      [0, 480, 0, 1.015, 1.4],
      [0, 460, 0, 1.0, 0],
    ],
  },
  walk: makeWalk('walk'),
  walk_empty: makeWalk('walk_empty'),
  walk_front: makeWalk('walk_front'),
  walk_back: makeWalk('walk_back'),
  wheel: {
    sheet: 'wheel',
    steps: Array.from({ length: 8 }, (_, i) => [i, 90, WALK_BOB[i] * 1.2, WALK_SY[i], WALK_ROT[i] * 0.8] as [number, number, number, number, number]),
  },
  calm: {
    sheet: 'calm',
    steps: [
      [0, 440, 0, 1.0, 0], [1, 460, 0, 1.018, 0.9], [0, 380, 0, 0.995, 0],
      [2, 75, 0, 1.0, 0], [3, 110, 0, 1.0, 0], [4, 75, 0, 1.0, 0],
      [1, 460, 0, 1.014, -1.0], [0, 420, 0, 1.0, 0],
    ],
  },
  cold_sweat: {
    sheet: 'cold_sweat',
    steps: [
      [0, 200, 0, 1.0, 0], [1, 150, 0, 0.985, -1.2], [2, 150, 0, 0.98, 1.2],
      [3, 170, 0, 0.975, -1.0], [4, 160, 0, 0.985, 1.0], [5, 220, 0, 1.0, 0],
    ],
  },
  liq_down: {
    sheet: 'liq_down',
    floorPhone: true,
    steps: [[0, 520, 0, 1.0, 0], [0, 520, 0, 1.022, 0], [0, 520, 0, 0.968, 0.6], [0, 440, 0, 1.0, 0]],
  },
  gain_overhead: {
    sheet: 'gain_overhead',
    steps: [
      [0, 140, 0, 0.95, 0], [2, 130, -7, 1.04, -2.0], [3, 150, -9, 1.04, 0],
      [4, 140, -7, 1.03, 2.0], [6, 150, 0, 0.94, 0], [9, 200, 0, 1.0, 0],
    ],
  },
  loss_gasp: {
    sheet: 'loss_gasp',
    floorPhone: true,
    steps: [
      [0, 180, 0, 1.0, 0], [2, 160, -2.5, 1.04, -1.5], [4, 180, 0, 0.975, -2.0],
      [6, 180, 0, 0.98, 1.2], [9, 240, 0, 1.0, 0],
    ],
  },
};

const stripUrls = import.meta.glob<string>('./img/v6/hero/sheets/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const cache = new Map<string, HTMLImageElement>();
function getStrip(sheet: string): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  let img = cache.get(sheet);
  if (!img) {
    const url = stripUrls[`./img/v6/hero/sheets/${sheet}.webp`];
    if (!url) return undefined;
    img = new Image();
    img.decoding = 'async';
    img.src = url;
    cache.set(sheet, img);
  }
  return img;
}

const CELL_W = 192;
const CELL_H = 232;

export function HeroLoop({ name, art, x, y, width, height, speed = 1 }: {
  name: HeroLoopName; art: string; x: number; y: number; width: number; height: number;
  /** 재생 속도 배수(1 = 기본, 걸음 주기·쳇바퀴 가속에 맞춰 가변 가능) */
  speed?: number;
}) {
  const still = new URL(`./img/v6/hero/gif/${name}.png`, import.meta.url).href;
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const speedRef = useRef(speed);
  speedRef.current = Math.max(0.25, Math.min(3.0, speed));
  const [painted, setPainted] = useState(false);

  const reduced = typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const spec = SPECS[name];
    let idx = 0;
    let elapsed = 0;
    let lastTs = 0;
    let raf = 0;
    let hasPainted = false;

    const draw = () => {
      const img = getStrip(spec.sheet);
      if (!img || !img.complete || img.naturalWidth === 0) return;
      const [cel, , dy, sy, rot] = spec.steps[idx];
      const sx = 1 / Math.sqrt(sy);
      ctx.clearRect(0, 0, CELL_W, CELL_H);
      if (spec.floorPhone) {
        const ph = getStrip('floor_phone');
        if (ph && ph.complete && ph.naturalWidth > 0) ctx.drawImage(ph, 0, 0, CELL_W, CELL_H);
      }
      ctx.save();
      ctx.translate(96, 212 + dy);
      if (rot) ctx.rotate((rot * Math.PI) / 180);
      ctx.scale(sx, sy);
      ctx.drawImage(img, cel * CELL_W, 0, CELL_W, CELL_H, -96, -212, CELL_W, CELL_H);
      ctx.restore();
      if (!hasPainted) {
        hasPainted = true;
        setPainted(true);
      }
    };

    const tick = (ts: number) => {
      if (lastTs > 0) {
        elapsed += Math.min(200, ts - lastTs) * speedRef.current;
        while (elapsed >= spec.steps[idx][1]) {
          elapsed -= spec.steps[idx][1];
          idx = (idx + 1) % spec.steps.length;
        }
      }
      lastTs = ts;
      draw();
      raf = window.requestAnimationFrame(tick);
    };

    draw();
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [name, reduced]);

  return (
    <foreignObject x={x} y={y} width={width} height={height} data-art={art}>
      <div style={{ position: 'relative', width: '100%', height: '100%' }}>
        {(reduced || !painted) && (
          <img src={still} alt="" style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'contain' }} />
        )}
        {!reduced && (
          <canvas
            ref={canvasRef}
            width={CELL_W}
            height={CELL_H}
            style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%', objectFit: 'contain', opacity: painted ? 1 : 0 }}
          />
        )}
      </div>
    </foreignObject>
  );
}
