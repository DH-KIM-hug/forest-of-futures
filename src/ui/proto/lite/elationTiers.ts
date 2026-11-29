import { elationTiers, type PnlPose } from '../../../tradePortrait';
export { elationTierFor, elationTiers } from '../../../tradePortrait';

export function gainRiseFor(from: PnlPose, to: PnlPose) {
  const start = elationTiers.find(t => t.portrait === from);
  const end = elationTiers.find(t => t.portrait === to);
  if (start && end?.prep && end.minimum > start.minimum) return end;
}
