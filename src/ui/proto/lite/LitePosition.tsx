import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { comma } from '../../../engine/util';
import type { ExitKind } from '../../../engine/tradeReplay';
import { acornSvg } from '../art';
import { afterTradeFrame, type AfterTrade } from './afterTrade';
import { detailsFor, expressionFor, stageFor, type Portrait } from './positionPortrait';
import calmToColdSweat from '../img/v6/hero/gif/calm_to_cold_sweat.gif';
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
  executionKey: string;
  panelRef: RefObject<HTMLDivElement>;
}

// 손익과 경고는 즉시 갱신하고, 보유 자세만 구간이 안정될 때까지 기다린다.
function useHeldPose(target: Portrait, held: boolean) {
  const [shown, setShown] = useState(() => ({ name: target, since: performance.now(), entering: false }));
  const leftNearAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (shown.name === target) {
      leftNearAt.current = null;
      return;
    }
    const near = target === 'cold_sweat';
    const change = () => setShown({ name: target, since: performance.now(), entering: near && shown.name === 'calm' });
    if (!held || near) { change(); return; }
    const now = performance.now();
    let delay = Math.max(400, shown.since + 1200 - now);
    if (shown.name === 'cold_sweat') {
      leftNearAt.current ??= now;
      delay = Math.max(0, leftNearAt.current + 800 - now);
    }
    const timer = window.setTimeout(change, delay);
    return () => window.clearTimeout(timer);
  }, [held, target, shown.name, shown.since]);
  useEffect(() => {
    if (!shown.entering) return;
    const timer = window.setTimeout(() => setShown(s => ({ ...s, entering: false })), 140);
    return () => window.clearTimeout(timer);
  }, [shown.entering]);
  return shown;
}

export function LitePosition({ amount, roe, label, leverage, result, finishPortrait, idle, filledAt, settlementShort, danger, liquidation, direction, executionKey, panelRef }: Props) {
  const held = leverage !== null;
  const stage = stageFor(danger);
  const target = finishPortrait ?? expressionFor(stage, leverage, result, roe, settlementShort).portrait;
  const shown = useHeldPose(target, held);
  const [, refresh] = useState(0);
  const elapsed = filledAt === null ? Infinity : Date.now() - filledAt;
  const frame = !held && idle ? afterTradeFrame(idle, elapsed) : null;
  const deadline = filledAt !== null && frame?.until != null ? filledAt + frame.until : null;
  useEffect(() => {
    if (deadline === null) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);

  const portrait = frame?.portrait ?? (held ? shown.name : target);
  const { expression, tier, line, loop, still } = detailsFor(portrait);
  const groundedPose = portrait === 'elation' || portrait === 'elation_500';
  const animated = !groundedPose && loop && (!frame || frame.until !== null);
  const signed = held || result;
  const digits = comma(Math.abs(Math.round(amount)));
  const text = (signed ? (amount < 0 ? '−' : '+') : '') + digits;
  return (
    <div ref={panelRef} className={'pt-pl lt-position' + (result ? ' res' : '')} data-stage={stage} data-elation={tier?.effect} aria-label={held ? '내 포지션' : label} data-hl={held ? undefined : 'risk'}>
      {held && (['liq_shock', 'sl_flinch'] as const).map(name => (
        <link key={name} rel="preload" as="image" media="(prefers-reduced-motion: no-preference)" href={detailsFor(name).loop} />
      ))}
      <span className="lt-daromi" data-expression={expression} data-grounded-pose={groundedPose || undefined} aria-hidden="true">
        <picture key={portrait}>
          {animated && <source media="(prefers-reduced-motion: no-preference)" srcSet={shown.entering && held ? calmToColdSweat : loop} />}
          <img src={still} alt="" className="visible" />
        </picture>
        {tier?.effect === 'encore' && <span className="lt-acorn-rain" dangerouslySetInnerHTML={{ __html: acornSvg(9).repeat(3) }} />}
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
          {stage === 'watch' && <b>청산 주의 </b>}{stage === 'near' && <b>청산 임박 </b>}{held ? '청산가' : '예상 청산가'} {liquidation}
        </span>
      </div>
      <div className="lt-room" aria-hidden="true">{held && <i style={{ width: `${(1 - danger) * 100}%` }} />}</div>
    </div>
  );
}
