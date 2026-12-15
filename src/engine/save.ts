// 저장된 판(GameState)을 지금 모양으로 연다(migrate). 저장 봉투와 쓰기는 ui/proto/protoSave.ts 가 맡는다.
// 버전 사슬: 없음(0) -> 2. 옛 메인 게임의 저장(fof.save.v2)은 U-75 로 읽지도 쓰지도 않는다(지우지도 않는다).
import { backfillComplete, legacyFruitEarned, migrateLitePayoff } from './liteFruit';
import { inAct2 } from './act2';
import { createGame, SAVE_VERSION } from './game';
import { discardPaidOffHikes } from './events';
import type { GameState } from './types';

/** Capacitor Preferences(`{get({key}), set({key,value}), remove({key})}`)에 그대로 맞출 수 있는 비동기 모양. */
export interface StorageAdapter {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<boolean>;
  remove(key: string): Promise<void>;
}

export function memoryAdapter(): StorageAdapter & { data: Record<string, string> } {
  const data: Record<string, string> = {};
  return {
    data,
    get: async (k) => (k in data ? data[k] : null),
    set: async (k, v) => ((data[k] = v), true),
    remove: async (k) => void delete data[k],
  };
}
/** Capacitor Preferences 를 같은 모양으로 감싼다(나중에 `import { Preferences } from '@capacitor/preferences'` 를 넘기면 된다). */
export function preferencesAdapter(P: { get(o: { key: string }): Promise<{ value: string | null }>; set(o: { key: string; value: string }): Promise<void>; remove(o: { key: string }): Promise<void> }): StorageAdapter {
  return {
    get: async (key) => (await P.get({ key })).value,
    set: async (key, value) => { await P.set({ key, value }); return true; },
    remove: async (key) => P.remove({ key }),
  };
}

const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === 'object' && !Array.isArray(x);
/** 기본값에 저장값을 덮는다. 기본값에 있는 키의 객체는 재귀로 채우고, 나머지는 저장값을 그대로 쓴다(옛 저장의 칸도 그대로 남는다: 읽지 않을 뿐이다). */
function fill<T>(def: T, val: any): T {
  if (!isObj(def) || !isObj(val)) return (val === undefined ? def : val) as T;
  const out: Record<string, any> = { ...(def as any) };
  for (const [k, v] of Object.entries(val)) out[k] = k in out && isObj(out[k]) && isObj(v) ? fill(out[k], v) : v;
  return out as T;
}

/** 버전 사슬. 키 = 그 버전에서 다음 버전으로. 0 = 버전 표시가 없는 것(없음). */
const MIGRATIONS: Record<number, (x: any) => any> = {
  0: (x) => ({ ...x, version: 2 }), // 없음 -> v2: 모자란 칸은 아래 normalize 가 기본값으로 채운다
};

function valid(x: any): boolean {
  const r = x?.run;
  return !!(isObj(x) && isObj(r) && typeof r.cash === 'number' && isObj(r.debts) && isObj(r.stats) && isObj(x.family) && isObj(x.settings));
}

/** 어느 버전의 저장이든 v2 GameState 로. 읽을 수 없으면 null. */
export function migrate(raw: unknown): GameState | null {
  if (!isObj(raw)) return null;
  let x: any = raw;
  let v = typeof x.version === 'number' ? x.version : 0;
  if (v > SAVE_VERSION) return null;
  while (v < SAVE_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) return null;
    x = m(x);
    v = x.version;
  }
  if (!valid(x)) return null;
  const base = createGame({ seed: x.run.seed ?? 1, deviceId: x.deviceId });
  const g = fill(base, x) as GameState;
  discardPaidOffHikes(g.run);
  // 무료 거래 셈(첫 10거래 무료, 2026-12-08)이 없던 저장에는 기본값 0 을 채우지 않는다: 쓴 수는 끝난 거래 수로 어림한다(fees.ts freeTradesUsed)
  if (x.run.stats?.freeTradesUsed === undefined) delete g.run.stats.freeTradesUsed;
  g.estate = x.estate ?? null;
  g.pendingEnding = x.pendingEnding ?? null;
  g.version = 2;
  migrateLitePayoff(g);
  backfillComplete(g); // 도감을 다 채운 옛 저장의 「도감 완성」
  // 환생 나무와 열매를 걷어냈다(U-90). 부적 칸이 없던 옛 저장만 한 번: 받은 열매 한 알 = 점집 공짜 뽑기 한 번.
  // fill 이 기본 부적 칸을 채우므로 읽은 그대로(x)를 본다. 나무 레벨은 세지 않는다(받은 열매에 나무에 쓴 몫이 들어 있다)
  if (x.family?.talisman === undefined) g.family.talisman.free = legacyFruitEarned(x, g);
  // fill 은 모르는 칸도 남기므로 옛 칸은 손으로 지운다
  const fam = g.family as unknown as Record<string, unknown>;
  for (const k of ['skill', 'skillPick', 'fruit', 'fruitEarned', 'gold']) delete fam[k];
  delete (g.run as unknown as Record<string, unknown>).skill;
  // 완납 전 가문(2막 전): 옛 나무로 걸어 둔 하루 한도와 마진콜 전화는 끌 단추가 없으니 지운다. migrateLitePayoff 가 LX01 을 적을 수 있어 그 뒤에 본다
  if (!inAct2(g)) { g.run.dayLossLimit = null; g.run.marginCall = null; }
  return g;
}


