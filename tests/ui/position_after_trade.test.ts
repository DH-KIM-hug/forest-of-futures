import { afterEach, expect, it, vi } from 'vitest';
import { migrate } from '../../src/engine/save';
import * as rng from '../../src/engine/rng';
import { resultPortrait, type CardData } from '../../src/ui/proto/shareCard';
import { processPrice } from '../../src/engine/futures';
import { afterTradeFor, afterTradeFrame } from '../../src/ui/proto/lite/afterTrade';
import { expressionFor, lossFor } from '../../src/ui/proto/lite/positionPortrait';
import { useUI } from '../../src/ui/uiStore';
import { A, bare, clone, openFutures } from '../engine/helpers';

afterEach(() => vi.restoreAllMocks());

it.each([
  [0, undefined], [-0.01, 'loss_nod'], [-4.9, 'loss_nod'], [-5, 'loss_tail_sweat'],
  [-24.9, 'loss_tail_sweat'], [-25, 'loss_gasp'], [-49.9, 'loss_gasp'],
  [-50, 'loss_stagger'], [-74.9, 'loss_stagger'], [-75, 'loss_curl_cry'], [-100, 'loss_curl_cry'],
] as const)('반올림 전 %f%% 손실 경계', (roe, expected) => {
  expect(lossFor(roe)).toBe(expected);
});

it('주의와 임박에서도 손실 단계의 동작을 유지한다', () => {
  expect(expressionFor('watch', 100, undefined, -10, true).portrait).toBe('loss_tail_sweat');
  expect(expressionFor('watch', 100, undefined, -30, true).portrait).toBe('loss_gasp');
  expect(expressionFor('near', 100, undefined, -80, true).portrait).toBe('loss_curl_cry');
});

it.each([[0.49, 'sl_idle_a'], [0.5, 'sl_idle_b']] as const)('손절 난수 %f를 한 번만 뽑아 %s를 유지한다', (value, idle) => {
  const held = bare();
  openFutures(held);
  expect(A(held, { type: 'open', market: 'DTC', lev: 5, dir: 1, marginPct: 25, sl: -10, tp: null }).ok).toBe(true);
  const filled = clone(held);
  const random = vi.spyOn(rng, 'nextRandom').mockReturnValue(value);
  processPrice(filled, 'DTC', held.run.prices.DTC * .97);
  const saved = JSON.parse(JSON.stringify(filled)); // 저장 봉투의 g 와 같은 모양(protoSave.ts pack 이 JSON 으로 쓴다)
  const finish = migrate(saved)!.run.recentFinishes!.DTC;
  expect(finish.portrait).toBe(idle);
  expect(filled.run.tradeLog.at(-1)).toMatchObject({ portrait: idle });
  const card: CardData = { ...finish, finish, coin: '도토리', entry: finish.lines.entry,
    heldSec: finish.sec, wins: 0, closes: 1, gen: 1, date: new Date() };
  expect(resultPortrait(card)).toBe(idle);
  delete saved.run.recentFinishes.DTC.portrait;
  const legacy = migrate(saved)!.run.recentFinishes!.DTC;
  expect(resultPortrait({ ...card, finish: legacy })).toBe('sl_idle_a');
  const pose = afterTradeFor(undefined, 'DTC', held, filled);
  expect(pose).toBe(idle);
  expect(afterTradeFor(pose, 'DTC', held, filled)).toBe(idle);
  expect(afterTradeFor(pose, 'DTC', filled, clone(filled))).toBe(idle);
  expect(afterTradeFor(pose, 'DTC', filled, held)).toBeUndefined();
  expect(random).toHaveBeenCalledTimes(1);
});

it('충격이 끝나면 청산과 두 손절의 반복 자세로 넘어간다', () => {
  expect(afterTradeFrame('liq_down', 399).portrait).toBe('liq_shock');
  expect(afterTradeFrame('liq_down', 400)).toEqual({ portrait: 'liq_down', until: null });
  expect(afterTradeFrame('liq_down', 399, true).portrait).toBe('liq_shock_floor');
  expect(afterTradeFrame('sl_idle_b', 239, true).portrait).toBe('sl_flinch_floor');
  for (const idle of ['sl_idle_a', 'sl_idle_b'] as const) {
    expect(afterTradeFrame(idle, 239).portrait).toBe('sl_flinch');
    expect(afterTradeFrame(idle, 240)).toEqual({ portrait: idle, until: null });
    expect(afterTradeFrame(idle, 840)).toEqual({ portrait: idle, until: null });
  }
});

it('주문 설정은 자세를 유지하고 종목을 왕복하면 지난 자세를 지운다', () => {
  const ui = useUI.getState();
  try {
    ui.setTrade({ market: 'FLY', afterTrade: 'sl_idle_b' });
    ui.setTrade({ pct: 50 });
    expect(useUI.getState().trade.afterTrade).toBe('sl_idle_b');
    ui.setTrade({ market: 'DTC' });
    ui.setTrade({ market: 'FLY' });
    expect(useUI.getState().trade.afterTrade).toBeUndefined();
  } finally {
    useUI.setState(ui);
  }
});
