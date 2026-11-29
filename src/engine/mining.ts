// 지갑 매도와 정산 급매.
import { balance, COINS, lenderById, marketById } from './data';
import { floorS, ceilS } from './rng';
import { ownedCoins, price, walletValue, walletValueOf } from './selectors';
import { runLevel } from './upgrades';
import { bump } from './stats';
import { logEvent } from './util';
import type { CoinId, GameState, Res, RunState } from './types';

const M = balance.mining;

export function sellFeeRate(run: RunState): number {
  const t = (balance as any).mining;
  const lv = runLevel(run, 'fee');
  return Math.max(t.sellFeeMin, Math.round((t.sellFee - 0.0003 * lv) * 1e6) / 1e6);
}

export function sell(g: GameState, coin: CoinId, part: 'all' | 'half'): Res {
  const run = g.run;
  if (run.over) return { ok: false };
  const w = run.wallet[coin];
  if (!w || w.qty <= 0) return { ok: false, code: 'empty' };
  const qty = part === 'all' ? w.qty : w.qty / 2;
  const value = qty * price(run, coin);
  const got = floorS(value * (1 - sellFeeRate(run)));
  w.qty -= qty;
  if (part === 'all' || w.qty < 1e-15) w.qty = 0;
  run.cash += got;
  logEvent(run, 'sell', `${marketById[coin].name} 판매`, got);
  return { ok: true, amount: got };
}

/** 급매: 모자란 현금 `need` 를 지갑에서 만든다(수수료 3%, 평가액 큰 종목부터). 판 값(수수료 포함)을 돌려준다. */
export function forcedSell(g: GameState, need: number): number {
  const run = g.run;
  if (need <= 0) return 0;
  let target = ceilS(need / (1 - M.forcedSellFee));
  let sold = 0;
  const order = [...COINS].sort((a, b) => walletValueOf(run, b) - walletValueOf(run, a));
  for (const c of order) {
    if (target <= 0) break;
    const val = walletValueOf(run, c);
    if (val <= 0) continue;
    const take = Math.min(val, target);
    run.wallet[c].qty = take >= val - 1e-9 ? 0 : run.wallet[c].qty - take / price(run, c);
    sold += take;
    target -= take;
  }
  if (sold <= 0) return 0;
  run.cash += floorS(sold * (1 - M.forcedSellFee));
  bump(run, 'forcedSold', sold);
  logEvent(run, 'forced_sell', '급매로 지갑을 팔았다', sold);
  return sold;
}

/** 전기세를 지갑 코인에서 시가로 뗀다. `coin` 먼저, 그다음 평가액 큰 종목 순(skipOthers 면 그 종목만). 못 뗀 도토리값을 돌려준다. */
export function payFromWallet(run: RunState, coin: CoinId, value: number, others = true): number {
  let left = value;
  const order = [coin, ...(others ? [...COINS].filter((c) => c !== coin).sort((a, b) => walletValueOf(run, b) - walletValueOf(run, a)) : [])];
  for (const c of order) {
    if (left <= 1e-9) break;
    const val = walletValueOf(run, c);
    if (val <= 0) continue;
    const take = Math.min(val, left);
    run.wallet[c].qty = take >= val - 1e-9 ? 0 : run.wallet[c].qty - take / price(run, c);
    left -= take;
  }
  return Math.max(0, left);
}

export { walletValue, ownedCoins, lenderById };
