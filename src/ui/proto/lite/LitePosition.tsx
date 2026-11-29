import { useEffect, useState, type CSSProperties, type RefObject } from 'react';
import { comma } from '../../../engine/util';
import { levBand } from '../../../engine/liteEndings';
import { NEAR_GATE_DANGER } from '../tension';
import { acornSvg } from '../art';
import { elationTierFor, elationTiers } from './elationTiers';
import calmToColdSweat from '../img/v6/hero/gif/calm_to_cold_sweat.gif';
import './elation.css';

const expressions = ['calm', 'cold_sweat', 'wailing', 'dazed'] as const;
type Expression = typeof expressions[number];
const foldedEars: Partial<Record<Expression, string>> = {
  calm: 'calm_watch', dazed: 'dazed_watch', wailing: 'wailing_watch',
};
const portraits = [...expressions, ...Object.values(foldedEars), ...elationTiers.map(tier => tier.portrait)].map(name => ({
  name,
  loop: new URL(`../img/v6/hero/gif/${name}.gif`, import.meta.url).href,
  still: new URL(`../img/v6/hero/gif/${name}.png`, import.meta.url).href,
}));

type Stage = 'safe' | 'watch' | 'near';
type ResultKind = 'close' | 'tp' | 'sl' | 'liq';

function expressionFor(stage: Stage, leverage: number | null, short: boolean): Expression {
  if (stage === 'near') return 'cold_sweat';
  if (short) return 'wailing';
  if (leverage !== null && levBand(leverage) === 'high') return 'dazed';
  return 'calm';
}

interface Props {
  amount: number;
  roe: number | null;
  label: string;
  leverage: number | null;
  result?: ResultKind;
  settlementShort: boolean;
  danger: number;
  liquidation: string;
  direction: 1 | -1;
  executionKey: string;
  panelRef: RefObject<HTMLDivElement>;
}

export function LitePosition({ amount, roe, label, leverage, result, settlementShort, danger, liquidation, direction, executionKey, panelRef }: Props) {
  const held = leverage !== null;
  const stage = danger >= NEAR_GATE_DANGER ? 'near' : danger >= 0.3 ? 'watch' : 'safe';
  const tier = stage !== 'near' && (held || result === 'tp' || result === 'close') ? elationTierFor(roe) : undefined;
  const expression = expressionFor(stage, leverage, settlementShort);
  const portrait = tier?.portrait ?? ((stage === 'watch' && foldedEars[expression]) || expression);
  const [motion, setMotion] = useState({ portrait, enteringColdSweat: false });
  if (motion.portrait !== portrait) {
    setMotion({ portrait, enteringColdSweat: motion.portrait === 'calm' && portrait === 'cold_sweat' });
  }
  useEffect(() => {
    if (!motion.enteringColdSweat) return;
    const timer = window.setTimeout(() => setMotion({ portrait: motion.portrait, enteringColdSweat: false }), 140);
    return () => window.clearTimeout(timer);
  }, [motion]);
  const signed = held || result;
  const digits = comma(Math.abs(Math.round(amount)));
  const text = (signed ? (amount < 0 ? '−' : '+') : '') + digits;
  return (
    <div ref={panelRef} className={'pt-pl lt-position' + (result ? ' res' : '')} data-stage={stage} data-elation={tier?.effect} aria-label={held ? '내 포지션' : label} data-hl={held ? undefined : 'risk'}>
      <span className="lt-daromi" data-expression={tier?.portrait ?? expression} aria-hidden="true">
        {portraits.map(({ name, loop, still }) => (
          <picture key={name}>
            {name === portrait && <source media="(prefers-reduced-motion: no-preference)" srcSet={motion.enteringColdSweat ? calmToColdSweat : loop} />}
            <img src={still} alt="" className={name === portrait ? 'visible' : undefined} />
          </picture>
        ))}
        {tier?.effect === 'encore' && <span className="lt-acorn-rain" dangerouslySetInnerHTML={{ __html: acornSvg(9).repeat(3) }} />}
      </span>
      <div className="lt-account">
        <span className="lt-caption" role={result ? 'status' : undefined}>{label}{result && tier && <q>{tier.line}</q>}</span>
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
          {stage === 'near' && <b>청산 임박 </b>}{held ? '청산가' : '예상 청산가'} {liquidation}
        </span>
      </div>
      <div className="lt-room" aria-hidden="true">{held && <i style={{ width: `${(1 - danger) * 100}%` }} />}</div>
    </div>
  );
}
