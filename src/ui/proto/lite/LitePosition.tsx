import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { comma } from '../../../engine/util';
import type { ExitKind } from '../../../engine/tradeReplay';
import { DaromiFx } from '../fx/surfaces';
import { afterTradeFrame, type AfterTrade } from './afterTrade';
import { detailsFor, expressionFor, stageFor, type Portrait } from './positionPortrait';
import { pnlPoses, type PnlPose } from '../../../tradePortrait';
import { DaromiSprite } from './DaromiSprite';
import { SAVE_STAMP, saveLine } from '../streak';
import talismanJson from '../../../../data/talisman_lite.json';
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
  /** 기사회생(재미 확장 4번): 방금 끝난 판이 청산가에 가장 가까웠던 거리(%). 있으면 결과 줄에 도장과 그 거리 한 줄 */
  savePct?: number;
  /** 부적이 그 판에 준 돈(tradeReplay TradeFinish.talisman). 0보다 큰 것이 있으면 결과 줄 밑에 이름들과 합계 한 줄 */
  talisman?: Partial<Record<string, number>>;
  /** 연승 중 다로미 둘레의 불꽃 배수(streak.ts sparkBoost). 없으면 1 */
  spark?: number;
  /** 현재 연승 수(3: 별핀, 5: 미니 왕관, 10: 선글라스 소품 오버레이) */
  winStreak?: number;
}

/** 부적 이름은 data/talisman_lite.json effects 순서. 0 이하는 빼고, 없으면 null */
function talismanPaid(t?: Partial<Record<string, number>>): { names: string[]; sum: number } | null {
  if (!t) return null;
  const hit = talismanJson.effects.filter((e) => (t[e.id] ?? 0) > 0);
  const sum = hit.reduce((a, e) => a + Math.round(t[e.id]!), 0);
  return hit.length && sum > 0 ? { names: hit.map((e) => e.name), sum } : null;
}

export function LitePosition({ amount, roe, label, leverage, result, finishPortrait, idle, filledAt, settlementShort, danger, liquidation, direction, positionKey, executionKey, panelRef, savePct, talisman, spark, winStreak }: Props) {
  const held = leverage !== null;
  const saved = !held && !!result && savePct !== undefined;
  const paid = !held && !!result ? talismanPaid(talisman) : null;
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
  const [settled, setSettled] = useState<Portrait>(portrait);
  const { expression } = detailsFor(portrait);
  const { line } = detailsFor(held ? settled : portrait);
  const signed = held || result;
  const digits = comma(Math.abs(Math.round(amount)));
  const text = (signed ? (amount < 0 ? '−' : '+') : '') + digits;
  const verdict = !saved && !held && result
    ? result === 'liq'
      ? { kind: 'liq' as const, word: '강제청산' }
      : (result === 'tp' || result === 'close') && roe !== null && roe >= 500
        ? { kind: 'legend' as const, word: '전설의 도토리' }
        : (result === 'tp' || result === 'close') && roe !== null && roe >= 100
          ? { kind: 'harvest' as const, word: '대풍년' }
          : null
    : null;
  return (
    <div ref={panelRef} className={'pt-pl lt-position' + (result ? ' res' : '')} data-stage={stage} data-save={saved ? savePct!.toFixed(2) : undefined} aria-label={held ? '내 포지션' : label} data-hl={held ? undefined : 'risk'}>
      <span className="lt-daromi" data-expression={expression} data-heartbeat={held && danger >= 0.78 ? 'true' : undefined} aria-hidden="true">
        <DaromiFx roe={roe} boost={spark} />
        <DaromiSprite
          portrait={portrait}
          positionKey={positionKey}
          roe={roe}
          held={held}
          danger={danger}
          winStreak={winStreak}
          settlementShort={settlementShort}
          onSettled={setSettled}
        />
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
          {saved ? <b className="lt-save-line">{saveLine(savePct!)}</b>
            : <>{held && stage === 'near' && <b>청산 주의 </b>}{held ? '청산가' : '예상 청산가'} {liquidation}</>}
          {paid && <b className="lt-talisman-line" data-talisman-paid={paid.sum}>{paid.names.join(', ')} +{comma(paid.sum)}</b>}
        </span>
      </div>
      {saved && <b key={executionKey} className="lt-save" aria-hidden="true">{SAVE_STAMP}</b>}
      {verdict && <b key={executionKey} className="lt-verdict-stamp" data-verdict={verdict.kind} aria-hidden="true">{verdict.word}</b>}
      <div className="lt-room" aria-hidden="true">{held && <i style={{ width: `${(1 - danger) * 100}%` }} />}</div>
    </div>
  );
}
