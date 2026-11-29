// 콜드월렛에 남은 코인을 확인하고 판매한다.
import { useRef } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto } from './protoStore';
import { price, refPrice, walletValue, walletValueOf } from '../../engine/selectors';
import { sellFeeRate } from '../../engine/mining';
import { COINS, marketById } from '../../engine/data';
import { comma } from '../../engine/util';
import { Acorn } from './art';
import { coinSvg, flyAcorns } from './fx';
import { play } from './audio';
import { say } from './watch';
import type { CoinId } from '../../engine/types';

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x * 100).toFixed(1)}%`;
const qtyTxt = (q: number) => q.toLocaleString('ko-KR', { maximumFractionDigits: q >= 100 ? 1 : q >= 1 ? 2 : 4 });

export function WalletSheet() {
  const open = useProto((s) => s.wallet);
  const g = useGame((s) => s.g);
  const act = useGame((s) => s.act);
  const root = useRef<HTMLDivElement>(null);
  if (!open) return null;
  const run = g.run;
  const coins = COINS.filter(c => run.wallet[c]?.qty > 0);
  const fee = sellFeeRate(run);
  const close = () => useProto.getState().patch({ wallet: false });
  const sell = (coin: CoinId, part: 'all' | 'half', el: HTMLElement) => {
    const r = act({ type: 'sell', coin, part });
    if (!r.ok) { say('팔 코인이 없다'); return; }
    play('close_profit');
    flyAcorns(el.getBoundingClientRect(), 4);
  };
  return (
    <div ref={root} className="pr-wal-back" onClick={close}>
      <section className="pr-wal" role="dialog" aria-label="콜드월렛" onClick={(e) => e.stopPropagation()}>
        <div className="wtop">
          <div className="ttl"><b>콜드월렛</b><span>보유한 코인</span></div>
          <button className="x" onClick={close} aria-label="닫기">✕</button>
        </div>
        <div className="sum"><small>지갑 전체</small><b>{comma(Math.round(walletValue(run)))}</b><Acorn size={22} /></div>
        {coins.length === 0 && <p className="none">지갑에 담긴 코인이 없어요.</p>}
        {coins.map((c) => {
          const w = run.wallet[c];
          const qty = w?.qty ?? 0;
          const val = walletValueOf(run, c);
          const ch = price(run, c) / refPrice(run, c) - 1;
          const half = Math.floor((val / 2) * (1 - fee));
          const all = Math.floor(val * (1 - fee));
          return (
            <div key={c} className="wcoin">
              <div className="hd">
                <i className="ic" dangerouslySetInnerHTML={{ __html: coinSvg(30, c) }} />
                <div className="nm"><b>{marketById[c].name}</b><span>{qtyTxt(qty)} 개</span></div>
                <div className="vl"><b>{comma(Math.round(val))}<Acorn size={16} /></b><span className={ch >= 0 ? 'up' : 'dn'}>시작가 대비 {pct(ch)}</span></div>
              </div>
              <div className="btns">
                <button className="sb2" disabled={qty <= 0} onClick={(e) => sell(c, 'half', e.currentTarget)}><span>반 팔기</span><small>+{comma(half)}</small></button>
                <button className="sb2 on" disabled={qty <= 0} onClick={(e) => sell(c, 'all', e.currentTarget)}><span>다 팔기</span><small>+{comma(all)}</small></button>
              </div>
            </div>
          );
        })}
        <p className="fee">팔 때 수수료 {(fee * 100).toFixed(1)}%</p>
      </section>
    </div>
  );
}
