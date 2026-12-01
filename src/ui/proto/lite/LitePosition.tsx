import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { comma } from '../../../engine/util';
import type { ExitKind } from '../../../engine/tradeReplay';
import { DaromiFx } from '../fx/surfaces';
import { afterTradeFrame, type AfterTrade } from './afterTrade';
import { detailsFor, expressionFor, stageFor, type Portrait } from './positionPortrait';
import { pnlPoses, type PnlPose } from '../../../tradePortrait';
import { usePortraitFade } from './usePortraitFade';
import './elation.css';

interface Props {
  amount: number;
  roe: number | null;
  label: string;
  leverage: number | null;
  result?: ExitKind;
  finishPortrait?: Portrait;
  idle?: AfterTrade;
  filledAt: number | null;
  settlementShort: boolean;
  danger: number;
  liquidation: string;
  direction: 1 | -1;
  positionKey?: string;
  executionKey: string;
  panelRef: RefObject<HTMLDivElement>;
}

export function LitePosition({ amount, roe, label, leverage, result, finishPortrait, idle, filledAt, settlementShort, danger, liquidation, direction, positionKey, executionKey, panelRef }: Props) {
  const held = leverage !== null;
  const stage = stageFor(danger);
  const lastHeld = useRef<{ key?: string; pose?: PnlPose }>({});
  const previous = lastHeld.current.key === positionKey ? lastHeld.current.pose : undefined;
  const scored = expressionFor(stage, leverage, result, roe, settlementShort, previous).portrait;
  useLayoutEffect(() => {
    if (held) lastHeld.current = { key: positionKey, pose: pnlPoses.find(name => name === scored) };
  }, [held, scored, positionKey]);
  const [, refresh] = useState(0);
  const elapsed = filledAt === null ? Infinity : Date.now() - filledAt;
  const lastPose = lastHeld.current.pose;
  const phoneOnFloor = lastPose ? pnlPoses.indexOf(lastPose) <= pnlPoses.indexOf('loss_tail_sweat') : roe !== null && roe <= -5;
  const frame = !held && idle ? afterTradeFrame(idle, elapsed, phoneOnFloor) : null;
  const deadline = filledAt !== null && frame?.until != null ? filledAt + frame.until : null;
  useEffect(() => {
    if (deadline === null) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  const portrait = held ? scored : frame?.portrait ?? finishPortrait ?? scored;
  const { layers, settled, reduced } = usePortraitFade(portrait, held);
  const { expression, loop, still } = detailsFor(portrait);
  const { line } = detailsFor(held && !reduced ? settled : portrait);
  const images = held && !reduced ? layers
    : [{ src: reduced ? still : loop ?? still, opacity: 1 }];
  const signed = held || result;
  const digits = comma(Math.abs(Math.round(amount)));
  const text = (signed ? (amount < 0 ? '−' : '+') : '') + digits;
  return (
    <div ref={panelRef} className={'pt-pl lt-position' + (result ? ' res' : '')} data-stage={stage} aria-label={held ? '내 포지션' : label} data-hl={held ? undefined : 'risk'}>
      {held && (['liq_shock', 'sl_flinch', 'liq_shock_floor', 'sl_flinch_floor'] as const).map(name => (
        <link key={name} rel="preload" as="image" media="(prefers-reduced-motion: no-preference)" href={detailsFor(name).loop} />
      ))}
      <span className="lt-daromi" data-expression={expression} aria-hidden="true">
        <DaromiFx roe={roe} />
        {images.map(layer => <img key={layer.src} src={layer.src} alt="" className="visible"
          style={{ opacity: layer.opacity }} />)}
      </span>
      <div className="lt-account">
        <span className="lt-caption" role={result ? 'status' : undefined}>{label}</span>
        <span className="lt-amount">
          <strong key={executionKey} data-hl={held ? 'posNet' : undefined}
            style={{ '--amount-width': text.length * 0.65 + 3.4 } as CSSProperties} data-net={held ? '' : undefined}
            className={[(signed ? amount >= 0 ? 'up' : 'down' : ''), executionKey && 'filled', result === 'liq' && 'settled'].filter(Boolean).join(' ')}>
            {text} 도토리
          </strong>
        </span>
        {roe !== null && <data value={roe} title="증거금 대비 수익률" className={'lt-roe ' + (roe >= 0 ? 'up' : 'down')}>
          {roe >= 0 ? '+' : '−'}{Math.abs(roe).toFixed(1)}%
        </data>}
        <span className="lt-liquidation" data-hl={held ? 'posLiq' : undefined} data-liqdir={direction === 1 ? 'down' : 'up'}>
          {(held || result || frame) && line && <q>{line}</q>}
          {held && stage === 'near' && <b>청산 주의 </b>}{held ? '청산가' : '예상 청산가'} {liquidation}
        </span>
      </div>
      <div className="lt-room" aria-hidden="true">{held && <i style={{ width: `${(1 - danger) * 100}%` }} />}</div>
    </div>
  );
}
