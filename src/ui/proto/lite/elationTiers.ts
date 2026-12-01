import { elationTiers, type PnlPose } from '../../../tradePortrait';
export { elationTierFor, elationTiers } from '../../../tradePortrait';

export function gainRiseFor(from: PnlPose, to: PnlPose) {
  const end = elationTiers.find(t => t.portrait === to);
  if (!end?.prep) return;
  const start = elationTiers.find(t => t.portrait === from);
  if (!start || end.minimum > start.minimum) return end;
}
