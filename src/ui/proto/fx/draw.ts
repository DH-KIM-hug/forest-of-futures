import type { Graphics, GraphicsContext } from 'pixi.js';
import { burstPlan, samples, unit, type Band, type Layer, type Moment } from './plan';

export type Glyph = 'shard' | 'spark' | 'note' | 'petal' | 'star' | 'acorn' | 'drop';
export interface Frame {
  ink: Graphics;
  w: number;
  h: number;
  stamp(shape: Glyph, color: number, x: number, y: number, size: number, angle: number, alpha: number): void;
}
const TAU = 2 * Math.PI;
const prism = [0xe98076, 0xf6b550, 0xa4bd68, 0x63bdaf, 0x8395ce, 0xc18ac0];
const gold = 0xe5ac40;

export function glyph(g: GraphicsContext, shape: Glyph, color: number) {
  switch (shape) {
    case 'shard':
      g.poly([-0.45,-1, 0.55,-0.48, 0.24,1, -0.38,0.46]).fill(color);
      break;
    case 'spark': g.star(0, 0, 4, 1, 0.26).fill(color); break;
    case 'star': g.star(0, 0, 5, 1, 0.44).fill(color).stroke({ color: 0xb77b36, width: 0.09 }); break;
    case 'note':
      g.ellipse(-0.3, 0.52, 0.48, 0.32).fill(color);
      g.moveTo(0.1, 0.52).lineTo(0.1, -0.95).quadraticCurveTo(0.32, -0.55, 0.82, -0.52)
        .stroke({ color, width: 0.23, cap: 'round' });
      break;
    case 'petal':
      g.moveTo(0, 1).bezierCurveTo(-1.6, 0.1, -0.76, -1.36, -0.18, -0.68)
        .bezierCurveTo(0.22, -1.45, 1.12, -0.38, 0, 1).fill(color);
      break;
    case 'acorn':
      g.moveTo(-0.72, -0.16).quadraticCurveTo(-0.7, 0.66, 0, 1)
        .quadraticCurveTo(0.7, 0.64, 0.72, -0.16).closePath().fill(color);
      g.ellipse(0, -0.23, 0.82, 0.37).fill(0x95613e);
      g.moveTo(0, -0.42).quadraticCurveTo(-0.04, -0.78, 0.28, -0.93)
        .stroke({ color: 0x755038, width: 0.18, cap: 'round' });
      break;
    case 'drop':
      g.moveTo(0,-1).quadraticCurveTo(-1.1,0.65,-0.12,0.85)
        .quadraticCurveTo(0.95,0.9,0,-1).fill(color);
      break;
  }
}

export function chartGlow({ ink, w, h }: Frame, time: number) {
  const radius = 14 + 2.5 * Math.sin(time * TAU / 3200);
  for (let i = 9; i >= 1; i--)
    ink.circle(w / 2, h / 2, radius * i / 9).fill({ color: 0xf3b447, alpha: 0.064 });
}

export function drawMoment(f: Frame, kind: Moment, roe: number, t: number, slow: boolean, still: boolean) {
  const { ink, w, h } = f;
  const p = burstPlan(kind, roe, slow, still);
  const cx = w * 0.5, cy = h * 0.48;
  const radius = Math.max(8, Math.min(w * 0.36, h * 0.43));
  const spread = 1 - (1 - t) ** 3;
  const fade = 1 - t * t;
  const loss = kind === 'liquidation';
  const ring = radius * (0.14 + spread * 0.9);
  if (loss || still) {
    ink.circle(cx, cy, ring).stroke({ color: p.palette[0], width: 2 + 4 * (1 - t), alpha: 0.66 * fade });
    ink.circle(cx, cy, ring * 0.87).stroke({ color: p.palette[1], width: 1.6, alpha: 0.72 * fade });
  }
  for (let i = 0; i < p.count; i++) {
    const s = samples[i];
    const reach = radius * (0.43 + s.reach * 0.95) * spread;
    const x = cx + Math.cos(s.angle) * reach * (loss ? 1.2 : 1.65);
    const y = cy + Math.sin(s.angle) * reach + radius * (t * t * 0.46 - (loss ? 0 : 0.24) * spread);
    const color = p.palette[i % p.palette.length];
    const acorn = !loss && i % 5 === 0;
    const size = (acorn ? 5.6 : 2.7) + s.twist * (loss || p.major ? 3.4 : 1.6);
    if (!loss && p.major && i % 3 === 1) {
      ink.moveTo(cx + (x - cx) * 0.82, cy + (y - cy) * 0.82).lineTo(x, y)
        .stroke({ color, width: 1.2, alpha: 0.5 * fade });
    }
    f.stamp(loss ? 'shard' : acorn ? 'acorn' : 'spark', color, x, y, size,
      s.angle + t * (s.twist - 0.5) * 4, fade);
  }
}

const marks: Partial<Record<Band, [Glyph, number]>> = {
  spark: ['spark', gold], drift: ['spark', gold], notes: ['note', 0x628770],
  petals: ['petal', 0xe798aa], stars: ['star', 0xffcd52], acorns: ['acorn', 0xe9b260],
  encore: ['acorn', 0xffc753], sweat: ['drop', 0x76b9c3], tears: ['drop', 0x639bc8],
};
export function drawPortrait(f: Frame, layer: Layer & { count: number }, time: number, still: boolean) {
  const { ink, w, h } = f;
  const { band, strength, opacity } = layer;
  if (band === 'rainbow' || band === 'karaoke') {
    const turn = time / (band === 'rainbow' ? 14000 : 8500) * TAU;
    for (let i = 0; i < prism.length; i++) {
      const a = turn + i * TAU / prism.length;
      if (band === 'rainbow') {
        ink.moveTo(w * 0.03, h * (0.54 + i * 0.046)).quadraticCurveTo(w * 0.48, h * (0.07 + i * 0.046), w * 0.97, h * (0.22 + i * 0.046) + Math.sin(turn) * 3)
          .stroke({ color: prism[i], width: 3, alpha: opacity * (0.42 + strength * 0.22) });
      } else {
        const point = (angle: number) => [w * (0.5 + 0.73 * Math.cos(angle)), h * (0.56 + 0.72 * Math.sin(angle))];
        ink.poly([w * 0.5, h * 0.56, ...point(a), ...point(a + 0.69)]).fill({ color: prism[i], alpha: opacity * (0.34 + 0.2 * strength) });
      }
    }
  } else if (band === 'encore' || still) {
    const color = marks[band]?.[1] ?? gold;
    ink.roundRect(1.6, 1.6, w - 3.2, h - 3.2, 9).stroke({ color, width: band === 'encore' ? 2.3 : 1.4, alpha: opacity * 0.8 });
  }
  const mark = marks[band];
  if (!mark) return;
  for (let i = 0; i < layer.count; i++) {
    const s = samples[i];
    const phase = (s.phase + time / (3300 + s.reach * 1200)) % 1;
    const falling = ['petals', 'acorns', 'encore', 'sweat', 'tears'].includes(band);
    const edge = i % 2 ? 1 : -1;
    const side = 0.5 + edge * (0.29 + s.reach * 0.13);
    let x = w * side;
    let y = h * (0.12 + phase * 0.73);
    let alpha = opacity * (0.55 + 0.45 * Math.sin(phase * Math.PI));
    if (band === 'spark') {
      y = h * (0.20 + s.phase * 0.56);
    } else if (falling) {
      x += Math.sin(phase * TAU + s.angle) * 2;
      if (band === 'tears' || band === 'sweat') y = h * (0.34 + phase * 0.36);
      alpha *= unit(Math.min(phase, 1 - phase) * 9);
    } else {
      y = h - y;
      x += Math.sin(s.angle + phase * TAU) * 2;
      alpha *= unit(Math.min(phase, 1 - phase) * 9);
    }
    const size = (band === 'spark' || band === 'sweat' || band === 'tears' ? 2.5 : 3.8) + strength + s.twist;
    f.stamp(mark[0], mark[1], x, y, size, (s.twist - 0.5) * 0.65 + 0.16 * Math.sin(phase * TAU), alpha);
  }
}
