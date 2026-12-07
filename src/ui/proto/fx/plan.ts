// Percentages are unrounded net ROE. At a gain boundary the higher band wins.
const gains = [
  [5, 10, 'spark'], [10, 20, 'drift'], [20, 30, 'notes'], [30, 50, 'petals'],
  [50, 100, 'stars'], [100, 200, 'acorns'], [200, 300, 'rainbow'],
  [300, 500, 'karaoke'], [500, 1000, 'encore'],
] as const;
export type Band = typeof gains[number][2] | 'sweat' | 'tears' | 'none';
/** boost multiplies the particle count of a gain band (a hot streak, streak.ts sparkBoost). Absent = 1. */
export interface Tier { band: Band; strength: number; boost?: number }
export const unit = (n: number) => Math.max(0, Math.min(1, n));

export function daromiTier(roe: number | null, boost = 1): Tier {
  if (roe !== null && Number.isFinite(roe)) {
    if (roe <= -50) return { band: 'tears', strength: unit((-roe - 50) / 50) };
    if (roe <= -5 && roe >= -25) return { band: 'sweat', strength: (-roe - 5) / 20 };
    for (let i = gains.length - 1; i >= 0; i--) {
      const [low, high, band] = gains[i];
      // Only gains get denser: sweat and tears stay as they are.
      if (roe >= low) return { band, strength: unit((roe - low) / (high - low)), ...(boost > 1 ? { boost } : {}) };
    }
  }
  return { band: 'none', strength: 0 };
}

export interface Layer extends Tier { opacity: number }
export const FADE_MS = 480;

// Reversing direction mid-fade continues from the current opacity.
export function advanceLayers(layers: readonly Layer[], target: Tier, dt: number, still: boolean): Layer[] {
  if (still) return target.band === 'none' ? [] : [{ ...target, opacity: 1 }];
  const step = unit(dt / FADE_MS);
  const next = layers.map(layer => layer.band === target.band
    ? { ...target, opacity: Math.min(1, layer.opacity + step) }
    : { ...layer, opacity: Math.max(0, layer.opacity - step) }
  ).filter(layer => layer.opacity > 0);
  if (target.band !== 'none' && !layers.some(layer => layer.band === target.band))
    next.push({ ...target, opacity: step });
  return next;
}

export const MAX_PARTICLES = 120;
// Reserve a fifth for the portrait, including outgoing layers during a crossfade.
export function budget(slot: 'portrait' | 'moment', slow: boolean, still: boolean) {
  const total = still ? 0 : slow ? MAX_PARTICLES / 2 : MAX_PARTICLES;
  return total * (slot === 'portrait' ? 0.2 : 0.8);
}

const density: Record<Band, [number, number]> = {
  none: [0, 0], spark: [2, 3], drift: [4, 6], notes: [4, 6], petals: [5, 8],
  stars: [6, 10], acorns: [5, 9], rainbow: [0, 0], karaoke: [0, 0], encore: [12, 24],
  sweat: [1, 3], tears: [2, 4],
};
export function portraitPlan(layers: readonly Layer[], slow: boolean, still: boolean) {
  const limit = budget('portrait', slow, still);
  let left = limit;
  return layers.map(layer => {
    const [lo, hi] = density[layer.band];
    const count = Math.min(left, Math.ceil((lo + (hi - lo) * layer.strength) * layer.opacity * (layer.boost ?? 1)));
    left -= count;
    return { ...layer, count };
  });
}

export type Moment = 'liquidation' | 'profit';
export const MOMENT_MS = 1250;
export function burstPlan(kind: Moment, roe: number, slow: boolean, still: boolean) {
  const gain = Math.max(0, roe);
  const major = gain >= 100;
  const strength = major ? unit((gain - 100) / 400) : unit(gain / 100);
  const wanted = kind === 'liquidation' ? 44 : Math.round(major ? 40 + 56 * strength : 8 + 12 * strength);
  const count = Math.min(wanted, budget('moment', slow, still));
  const palette = kind === 'liquidation' ? [0xc84136, 0xf48662, 0x8e3838]
    : gain >= 300 ? [0xffc136, 0xffdc69, 0xffedbc, 0xd98f52, 0xeaa182]
    : major ? [0xffca43, 0xf49b2d, 0xffe891, 0xd97836] : [0xc28a3c, 0xe9bd64];
  return { count, palette, major, strength };
}

// Stable samples keep particles in flight as intensity changes. No per-frame randomness.
export const samples = Array.from({ length: MAX_PARTICLES }, (_, i) => {
  const frac = (n: number) => n - Math.floor(n);
  return {
    angle: i * 2.39996323, phase: frac(0.19 + i * 0.618034),
    reach: frac(0.41 + i * 0.754878), twist: frac(0.67 + i * 0.414214),
  };
});
