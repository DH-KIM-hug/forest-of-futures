import { useGame } from '../../store/gameStore';
import { ProtoTrade } from './Trade';

/** 거래 탭: 오소리 대부가 준 중고폰 속 FRX 숲거래소(Trade.tsx). 폰을 받으면 바로 거래할 수 있다. */
export function PhoneTab() {
  const open = useGame((s) => s.g.run.futures.open);
  if (!open) return <div className="pr-pane"><p className="pr-note">수금폰이 없다.</p></div>;
  return <ProtoTrade />;
}
