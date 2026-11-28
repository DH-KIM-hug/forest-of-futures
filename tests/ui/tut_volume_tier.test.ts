// 튜토리얼 판은 거래액과 승급 셈에서 빠지고, 승급 알림은 튜토리얼 중이 아니고 실제 판이 새로 닫힌 틱에만 뜬다.
// 판을 여는 것만으로 거래액이 올라가도 알리지 않고, 닫은 뒤에 알린다. 판을 든 채 닫아도 알린다.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bare, openFutures } from '../engine/helpers';
import { act } from '../../src/engine/actions';
import { closedRealOf, depositOf, rankOfRun, tierAlertOk, volumeOf } from '../../src/ui/proto/frxRank';
import { forestTick } from '../../src/ui/proto/forestWatch';
import { useProto } from '../../src/ui/proto/protoStore';
import type { GameState } from '../../src/engine/types';

function game(cash = 150_000): GameState {
  const g = bare();
  openFutures(g);
  g.run.cash = cash;
  return g;
}
const say = () => {};
/** 승급 알림 상태를 처음처럼 되돌린다(튜토리얼은 끝난 것, 길잡이는 안 도는 것이 기본) */
function reset(extra: Record<string, unknown> = {}) {
  useProto.getState().patch({ frxBest: 0, rankUp: null, tutorial: 'done', flyTut: 'off', tab: 'phone', rivals: null, quests: null, ...extra });
}
const up = () => useProto.getState().rankUp;

describe('튜토리얼 판은 거래액에 들지 않는다', () => {
  it('길잡이 판(tutTrade 가 켜진 동안)은 거래액도 닫힌 판 수도 세지 않는다', () => {
    const g = game(150_000);
    g.run.tutTrade = true;
    expect(act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 50_000 }).ok).toBe(true);
    expect(volumeOf(g.run)).toBe(0);
    expect(act(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(volumeOf(g.run)).toBe(0);
    expect(closedRealOf(g.run)).toBe(0);
    expect(rankOfRun(g.run).r).toBe(0);
  });
  it('튜토리얼 판에 넣은 추가 진입도 뺀다', () => {
    const g = game(150_000);
    g.run.tutTrade = true;
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 25_000 });
    act(g, { type: 'add', market: 'DTC', margin: 25_000 });
    expect(volumeOf(g.run)).toBe(0);
  });
  it('튜토리얼 판을 끈 뒤의 실제 판만 센다(닫은 판도 따로)', () => {
    const g = game(150_000);
    g.run.tutTrade = true;
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 50_000 });
    act(g, { type: 'close', market: 'DTC' });
    delete g.run.tutTrade;
    expect(act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 25_000 }).ok).toBe(true);
    expect(volumeOf(g.run)).toBe(25_000);
    expect(closedRealOf(g.run)).toBe(0);
    expect(act(g, { type: 'close', market: 'DTC' }).ok).toBe(true);
    expect(volumeOf(g.run)).toBe(25_000);
    expect(closedRealOf(g.run)).toBe(1);
  });
  it('실제 판의 거래 기록에는 tut 표시가 없다', () => {
    const g = game(150_000);
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10_000 });
    expect(g.run.tradeLog.every((t) => !(t as { tut?: boolean }).tut)).toBe(true);
  });
});

describe('승급 알림을 띄우는 때', () => {
  it('튜토리얼 중이 아니고, 이 틱에 실제 판이 새로 닫혔을 때만 띄운다', () => {
    expect(tierAlertOk({ tutorial: false, closedUp: true })).toBe(true);
    expect(tierAlertOk({ tutorial: true, closedUp: true })).toBe(false);
    expect(tierAlertOk({ tutorial: false, closedUp: false })).toBe(false);
  });
});

describe('forestTick 의 승급 알림', () => {
  beforeAll(() => { (globalThis as { window?: unknown }).window = { setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {} }; });
  afterAll(() => { delete (globalThis as { window?: unknown }).window; });
  beforeEach(() => reset());

  it('튜토리얼 판으로 거래액이 1천만을 넘어도 승급 알림은 없다', () => {
    reset();
    const g = game(150_000);
    g.run.tutTrade = true;
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 50_000 });
    forestTick(g, say);
    expect(useProto.getState().frxBest).toBe(0);
    expect(up()).toBeNull();
  });
  it('길잡이가 도는 동안(flyTut run)에는 실제 판이 거래액을 넘겨도 알리지 않는다', () => {
    reset({ flyTut: 'run' });
    const g = game(150_000);
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 50_000 });
    forestTick(g, say);
    expect(useProto.getState().frxBest).toBe(0);
    expect(up()).toBeNull();
  });
  it('판을 여는 것만으로는 알리지 않고, 닫은 뒤에 알린다', () => {
    reset();
    const g = game(150_000);
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10_000 });
    act(g, { type: 'close', market: 'DTC' });
    forestTick(g, say);
    expect(up()).toBeNull();
    g.run.cash = 300_000; // 예탁금 20만 넘김(단골 문턱): 열린 채로 넘어도 알리지 않는다
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 200, margin: 50_000 });
    expect(volumeOf(g.run)).toBe(60_000); // 앞 판 1만 + 이 판 5만
    forestTick(g, say);
    expect(up()).toBeNull(); // 열린 채: 거래액이 올랐어도 알리지 않는다
    expect(useProto.getState().frxBest).toBe(0);
    act(g, { type: 'close', market: 'DTC' });
    forestTick(g, say);
    expect(useProto.getState().frxBest).toBe(1);
    expect(up()?.r).toBe(1);
    expect(up()?.name).toBe('단골');
  });
  it('튜토리얼 중에 닫은 판은 셈만 맞추고 알리지 않는다(튜토리얼이 끝난 뒤에도 같은 판으로는 알리지 않는다)', () => {
    reset({ tutorial: 'lost' });
    const g = game(150_000);
    forestTick(g, say); // 지켜보기를 먼저 맞춘다(열린 판이 없는 자리)
    g.run.cash = 300_000; // 예탁금 20만 넘김(단골 문턱)
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 50_000 });
    act(g, { type: 'close', market: 'DTC' });
    forestTick(g, say);
    expect(closedRealOf(g.run)).toBe(1);
    expect(rankOfRun(g.run).r).toBe(1);
    expect(up()).toBeNull();
    useProto.getState().patch({ tutorial: 'done' });
    forestTick(g, say);
    expect(up()).toBeNull();
    expect(useProto.getState().frxBest).toBe(0);
  });
  it('포지션을 늘 들고 있어도, 실제 판이 하나 닫히면 알린다', () => {
    reset();
    const g = game(300_000);
    forestTick(g, say);
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10_000 });
    act(g, { type: 'open', market: 'BTH', dir: 1, lev: 10, margin: 10_000 });
    act(g, { type: 'close', market: 'DTC' });
    forestTick(g, say);
    expect(Object.keys(g.run.positions)).toEqual(['BTH']);
    expect(up()?.r).toBe(1);
  });
  it('실제 판을 한 번도 닫기 전에는 예탁금만 올라도 알리지 않는다', () => {
    reset();
    const g = game(300_000);
    expect(depositOf(g.run)).toBe(300_000);
    forestTick(g, say);
    expect(up()).toBeNull();
    act(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, margin: 10_000 });
    act(g, { type: 'close', market: 'DTC' });
    forestTick(g, say);
    expect(up()?.r).toBe(1);
  });
});
