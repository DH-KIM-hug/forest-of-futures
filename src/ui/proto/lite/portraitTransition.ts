import { boundaries, pnlPoses, type PnlPose } from '../../../tradePortrait';
import { gainRiseFor } from './elationTiers';

export const MAX_OVERLAP_MS = 500;
export const fadeCurve = (t: number) => t * t * (3 - 2 * t);

export function transitionFor(from: PnlPose, to: PnlPose) {
  const a = pnlPoses.indexOf(from), b = pnlPoses.indexOf(to);
  const first = Math.min(a, b), last = Math.max(a, b);
  const phoneBoundary = pnlPoses.indexOf('loss_tail_sweat');
  const phone = first <= phoneBoundary && phoneBoundary < last ? (a > b ? 'lower' : 'lift') : undefined;
  const rise = gainRiseFor(from, to);
  if (rise) return { ms: rise.overlapMs, prep: rise.prep, leadMs: rise.leadMs, phone } as const;
  return {
    ms: a === b ? 0 : last - first === 1 ? boundaries[first].overlapMs : MAX_OVERLAP_MS,
    phone,
  } as const;
}
