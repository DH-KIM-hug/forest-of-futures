import { SAVINGS } from '../../../engine/liteFruit';
import { sprite } from '../sprites';

export function ReceiptFrame({ step }: { step: number }) {
  return (
    <span className="le-receipt" role="img" aria-label={`완납 영수증, 저축 도장 ${step}개`}>
      <img src={sprite('endRetire2')?.src} alt="" />
      <span className="le-seals" aria-hidden="true">
        {SAVINGS.map((s, i) => <strong key={s.at}>{i < step ? s.stamp : ''}</strong>)}
      </span>
    </span>
  );
}
