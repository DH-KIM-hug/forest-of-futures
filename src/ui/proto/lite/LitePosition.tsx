import type { CSSProperties, RefObject } from 'react';
import { comma } from '../../../engine/util';

function Daromi() {
  return (
    <svg className="lt-daromi" viewBox="0 0 68 64" aria-hidden="true" fill="var(--fur)" stroke="var(--ink)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <g className="ear left"><path d="M13 28C6 18 8 6 13 5c6-1 12 9 13 16Z" /><path d="M15 20q-4-7-2-10 3 2 6 9" fill="#eed3b5" stroke="none" /></g>
      <g className="ear right"><path d="M40 20C41 9 47 3 50 5c5 2 5 14-1 22Z" /><path d="M45 19q1-7 5-9 1 5-2 11" fill="#eed3b5" stroke="none" /></g>
      <path d="M9 33c1-13 12-19 23-19 14 0 23 10 23 20 5 5 3 11-1 15-7 8-33 11-44 2-7-5-6-12-1-18Z" />
      <path d="M8 39c5-7 12-6 18 0 4 4 9 4 14-1 6-5 13-5 17 0 2 10-9 16-24 17C18 55 6 51 8 39Z" fill="#f4e2c9" stroke="none" />
      <path d="m21 19 4 8m5-11 3 8m5-7 2 6" fill="none" stroke="#79553e" strokeWidth="3" />
      <g fill="var(--ink)" stroke="none"><ellipse cx="20" cy="32" rx="2.1" ry="2.9" /><ellipse cx="42" cy="32" rx="2.1" ry="2.9" /><path d="M28 37q3-2 6 0l-3 3Z" /></g>
      <path d="M31 40q-2 4-5 2m5-2q2 4 5 2" fill="none" />
      <g className="tail"><path d="M44 58c-4-7 0-13 7-16 7-3 9-8 6-14 10 3 12 14 6 22-5 7-13 10-19 8Z" /><path d="M50 52q10-4 12-13" fill="none" stroke="#79553e" strokeWidth="3" /></g>
      <g className="paws" fill="#efcdab"><ellipse cx="36" cy="51" rx="5" ry="3.5" /><ellipse cx="48" cy="50" rx="4.5" ry="3.5" /></g>
    </svg>
  );
}

interface Props {
  amount: number;
  roe: number | null;
  label: string;
  held: boolean;
  result: boolean;
  forced: boolean;
  danger: number;
  liquidation: string;
  direction: 1 | -1;
  executionKey: string;
  panelRef: RefObject<HTMLDivElement>;
}

export function LitePosition({ amount, roe, label, held, result, forced, danger, liquidation, direction, executionKey, panelRef }: Props) {
  const stage = danger >= 0.7 ? 'near' : danger >= 0.3 ? 'watch' : 'safe';
  const signed = held || result;
  const digits = comma(Math.abs(Math.round(amount)));
  const text = (signed ? (amount < 0 ? '−' : '+') : '') + digits;
  return (
    <div ref={panelRef} className={'pt-pl lt-position' + (result ? ' res' : '')} data-stage={stage} aria-label={held ? '내 포지션' : label} data-hl={held ? undefined : 'risk'}>
      <Daromi />
      <div className="lt-account">
        <span className="lt-caption" role={result ? 'status' : undefined}>{label}</span>
        <span className="lt-amount">
          <strong key={executionKey} data-hl={held ? 'posNet' : undefined}
            style={{ '--amount-width': text.length * 0.65 + 3.4 } as CSSProperties} data-net={held ? '' : undefined}
            className={[(signed ? amount >= 0 ? 'up' : 'down' : ''), executionKey && 'filled', forced && 'settled'].filter(Boolean).join(' ')}>
            {text} 도토리
          </strong>
        </span>
        {roe !== null && <data value={roe} title="증거금 대비 수익률" className={'lt-roe ' + (roe >= 0 ? 'up' : 'down')}>
          {roe >= 0 ? '+' : '−'}{Math.abs(roe).toFixed(1)}%
        </data>}
        <span className="lt-liquidation" data-hl={held ? 'posLiq' : undefined} data-liqdir={direction === 1 ? 'down' : 'up'}>
          {stage === 'near' && <b>청산 임박 </b>}{held ? '청산가' : '예상 청산가'} {liquidation}
        </span>
      </div>
      <div className="lt-room" aria-hidden="true">{held && <i style={{ width: `${(1 - danger) * 100}%` }} />}</div>
    </div>
  );
}
