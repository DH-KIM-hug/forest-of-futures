# 완납 뒤: 영수증, 주간 전광판, 오늘 전광판 구현 계획

2026년 12월 5일. 사용자가 고른 조합 「매일 한 판, 매주 한 칸 (1, 3, 4)」에 서버까지 포함한 구현 계획이다. 근거 문서는 [AFTER_PAYOFF_2026-11-30.md](AFTER_PAYOFF_2026-11-30.md) 2절과 「재검토 (2026-12-01)」, [REAL_PLAYERS_2026-11-29.md](REAL_PLAYERS_2026-11-29.md)의 익명 비밀값 규약이다. C절은 2026년 12월 7일 결정을 따른다.

지켜야 할 것:

- 화면 글은 한국어, 세계 안의 짧은 말. 설명문, 메타, 가운데점 금지.
- 승리 엔딩 없음. 승리는 랭킹으로만. 파산 엔딩 유지. 은퇴 행동 없음.
- `wrangler deploy`, `--remote` D1 명령, git commit/push, `ranking/client.json` 운영 주소 변경 금지. 검증은 `wrangler dev --local`과 로컬 D1로만 한다.
- 끝날 때 `npx tsc --noEmit -p .`, `npx vitest run`(현재 102 files, 1320 tests), `npm --prefix ranking test`(현재 19건)가 모두 통과해야 한다.

## 0. 지금 코드에서 이어 붙일 곳

| 무엇 | 위치 | 이번에 쓰는 법 |
| --- | --- | --- |
| 완납 감지 | `src/ui/proto/watch.ts` 925~931행. `lenderDebtTotal(run) === 0 && lenderDebtTotal(prev.run) > 0`이면 `rankCleared()`와 `clear` 장면 | 화면 쪽 감지는 그대로 두고, 보상 지급은 엔진으로 옮긴다(아래 A) |
| 저축 고비 | `watch.ts` 459행 `SAVINGS_STEPS = [100_000, 300_000, 1_000_000]`, `savingsStep(seen)`. 생마다 `useProto.seen.savingsK`에만 남는다 | 가문 최고 단계를 엔진 상태에 저장한다 |
| 영수증 지급 함수 | `src/engine/liteFruit.ts` `recordLiteReward(g, id)`, `CLEAR_ID = 'LX01'`. 특별한 결말은 `liteSeenCount`에서 빠지므로 도감 보상(5, 10, 20…)을 건드리지 않는다 | 첫 완납 때 한 번 부른다 |
| 예전 저장 | `src/engine/save.ts` `migrate()` 끝의 `migrateLiteFruit(g, x.family?.fruit)`. 이미 `book[LX01]`이 있으면 열매 1을 소급한다 | 바로 뒤에 영수증 소급을 붙인다 |
| 엔진 한 걸음 | `src/engine/game.ts` `stepMut()`: 틱과 행동 둘 다 끝에 `checkSurplus(g)`를 부른다 | 같은 자리에 `checkLitePayoff(g)`를 붙인다 |
| 전광판 제출 | `src/ui/proto/ranking.ts` `observe()` → `submit('pnl', d.pnl, d)` → `rankingCore.ts` `enqueue()`. `enqueue`는 지금까지의 최고(`q.best.pnl`)보다 낮으면 버린다 | 로컬에서는 닫은 판마다 보낸다 |
| 서버 | `ranking/src/index.ts` `POST /submit`(board `pnl`이면 `checkTradeShape` + `checkTradeAgainstCandles`), `scores` 표, 기기당 10초 제한 | 검증을 통과한 판을 오늘 장부에 더하고 이긴 판은 주간 최고와 비교한다 |
| 통신 | `src/net/rankingIo.ts` `postRank`, `postEvent`, `getRank`. `&rankapi=<주소>`로 바꿀 수 있다 | 로컬 주소에서 주간과 오늘 전광판을 읽는다 |
| 전광판 해제 | `src/ui/proto/rankUnlock.ts` `isRankUnlocked()`, 기기 단위 `fof.rank.unlock` | 오늘 전광판도 같은 때 열린다 |

루트 vitest는 `tests/**`만 돈다(`vite.config.ts`). 워커 시험은 `ranking/` 안 vitest로 따로 돈다.

## A. 완납 영수증과 저축 도장 (서버 불필요)

### A1. 데이터

`src/engine/types.ts` `FamilyState`에 두 칸을 더한다.

```ts
/** 저축 도장: 빚 없는 현금으로 넘은 가장 높은 고비 번호(0 = 없음, 1 = 10만, 2 = 30만, 3 = 100만). 내려가지 않는다 */
liteSavings?: number;
/** 처음 완납한 세대(영수증 액자 밑줄). 없으면 아직 */
liteClearGen?: number;
```

영수증 자체는 기존 `family.liteBook.LX01`이 기록이다. 따로 플래그를 두지 않고, `liteBook.LX01`이 있으면 받은 것으로 본다. 그래서 중복 지급 방지는 `recordLiteReward`의 `isNew`가 맡는다.

저축 도장 이름은 `data/endings_lite.json`의 `fruit`에 `savings` 배열로 둔다(글은 데이터에).

```json
"savings": [
  { "at": 100000,  "name": "첫 여윳돈",   "stamp": "여윳돈" },
  { "at": 300000,  "name": "든든한 살림", "stamp": "살림" },
  { "at": 1000000, "name": "내일도 내 집", "stamp": "내 집" }
]
```

2절 이름을 따랐다. 재검토 절은 10만을 ‘내 돈 첫 도장’이라 불렀다. 둘 중 하나는 사용자 확인이 필요하다(맨 끝 결정 목록).

### A2. 엔진 함수 (`src/engine/liteFruit.ts`에 추가)

```ts
export const SAVINGS: { at: number; name: string; stamp: string }[]  // endings_lite.json fruit.savings
/** 라이트 생이고, 이번 생에 갚은 적이 있고, 대부 빚이 0 이다 */
export function litePaidOff(g: GameState): boolean
/** 처음 완납이면 LX01 + 열매(recordLiteReward). 이미 있으면 아무것도 안 한다. 준 상을 돌려준다 */
export function grantClearReceipt(g: GameState): LiteReward | null
/** 빚 없는 현금이 넘은 가장 높은 고비까지 한 번에 찍는다. 새로 찍은 단계 번호들을 돌려준다 */
export function stampSavings(g: GameState): number[]
/** stepMut 끝에서 매번 부른다: 위 둘을 순서대로. 지급이 생기면 g.run.lastLiteGift 에 한 번 적는다 */
export function checkLitePayoff(g: GameState): void
/** 예전 저장 소급(save.ts migrate 끝에서) */
export function migrateLitePayoff(g: GameState, seenSavings?: number): boolean
```

판정 규칙:

- `litePaidOff`: `g.run.lite && !g.run.over && lenderDebtTotal(g.run) === 0 && DEBT_IDS.some(id => (run.stats['repaidGross.' + id] ?? 0) > 0)`. `repaidGross`는 다시 빌려도 줄지 않으므로, 라이트 시작 직후(빚이 이미 있다)나 갚지 않은 상태에서 잘못 켜지지 않는다. 세금 원금도 `lenderDebtTotal`에 들어간다. 정산이 세금을 대신 걷어 0이 되는 경로도 `stepMut`의 틱 쪽에서 잡힌다.
- `grantClearReceipt`: `litePaidOff`이고 `!family.liteBook?.LX01`일 때만 `recordLiteReward(g, CLEAR_ID)`를 부르고 `family.liteClearGen = family.generation`을 적는다. `LX01`은 `liteSeenCount`에서 빠지므로 도감 보상 문턱을 건드리지 않는다. 열매는 `FRUIT_PER_NEW`(1) 하나다.
- `stampSavings`: `family.liteBook?.LX01`이 있고 `totalDebt(run) === 0`(친구 빚까지 0)일 때 `run.cash`가 넘은 가장 높은 `SAVINGS` 번호 k를 찾아 `k > (family.liteSavings ?? 0)`이면 그 값으로 올린다. 30만을 한 번에 넘으면 1과 2를 같이 돌려준다. 잔고가 줄어도, 환생해도 내려가지 않는다. 기준은 현금만이다(열린 증거금, 지갑은 넣지 않는다). 지금의 `savingsK` 대사와 같은 기준이다.
- 저축 도장에는 열매를 붙이지 않는다. 다음 도장을 잃을까 봐 200배 판을 피하는 일을 줄이려는 것이다(재검토 절의 위험 칸).
- `checkLitePayoff`: `stepMut`의 틱 경로와 행동 경로 둘 다 `checkSurplus(g)` 바로 뒤에서 부른다. 라이트가 아니면 첫 줄에서 돌아간다.

화면에 알리는 법: `RunState`에 `lastLiteGift?: { k: number; receipt: LiteReward | null; savings: number[] }`를 두고, 지급이 생길 때만 `k`를 하나 올린다. `watch.ts`는 `g.run.lastLiteGift?.k !== prev.run.lastLiteGift?.k`일 때 장면을 띄운다. 엔진이 화면을 모르는 지금 구조(엔딩 보상의 `LiteReward`와 같은 방식)를 지킨다.

### A3. 화면

- 완납 장면(`watch.ts`의 `clear` 장면) 대사 끝에 영수증 줄을 붙인다. `src/ui/proto/lite/liteText.ts`에 둔다.
  - 「완납 영수증을 받았다. 열매 한 알은 나무에.」
  - 「다음 도장까지 10만 도토리.」(빚 없는 현금 기준으로 남은 돈. 이미 넘었으면 이 줄 생략)
- 저축 도장이 찍히면 기존 `savingsK` 대사 대신(같은 자리에서) 도장 컷을 한 번 띄운다. 「영수증에 도장. 첫 여윳돈.」 여러 단계를 한 번에 넘으면 마지막 단계만 말하고 도장은 다 찍힌 모습으로 보여 준다.
- 도감 `src/ui/proto/lite/LiteEnding.tsx`의 `LX01` 칸(그림 `endRetire2`) 위에 도장 세 칸을 겹친다. 찍힌 칸은 도장 글(`여윳돈`, `살림`, `내 집`), 안 찍힌 칸은 빈 테두리. 밑줄에 「N대째에 다 갚음」(`liteClearGen`).
- 기존 `watch.ts`의 `savingsK` 대사 판정은 `family.liteSavings`가 올라간 순간으로 바꾼다. 같은 생에서 대사가 두 번 나오지 않게 `seen['savings' + k]` 표시는 그대로 쓴다.
- 증권 탭 해제(`stockCheck`)는 건드리지 않는다.

### A4. 예전 저장 소급

`src/engine/save.ts` `migrate()` 끝, `migrateLiteFruit(...)` 바로 다음 줄에 `migrateLitePayoff(g)`를 부른다.

- `g.run.lite`가 아니면 아무것도 하지 않는다. 가문 도감은 라이트 생에서만 자란다.
- 영수증: `!liteBook.LX01`이고 다음 중 하나면 `recordLiteReward(g, CLEAR_ID)`(열매 1). `(family.stats.retires ?? 0) > 0`, 또는 `lenderDebtTotal(run) === 0 && (run.stats['repaid.shark1'] ?? 0) > 0`. `ranking.ts` 265행의 `rankGrandfather` 조건과 같다. 이미 `LX01`이 있으면 `migrateLiteFruit`가 열매를 소급했거나 받은 것이므로 다시 주지 않는다.
- 브라우저의 `fof.rank.unlock`만으로는 지급하지 않는다(다른 저장에서 풀린 값일 수 있다).
- 저축: 영수증이 있고 지금 `totalDebt === 0`이면 현재 현금으로 `stampSavings`. 지난 대사 기록은 엔진이 모르므로, `src/ui/proto/protoPersist.ts`가 저장을 읽은 직후 `seen.savings0..2`에서 넘은 단계 수를 세어 새 행동 `{ type: 'liteSavingsSeen'; step: number }`로 엔진에 알린다. 엔진은 `step`이 1~3이고 `LX01`이 있을 때만 `liteSavings = max(현재, step)`으로 올린다. 한 번 올라가면 다시 불러도 바뀌지 않는다.
- `migrate`는 저장을 읽을 때마다 돈다. 위 규칙은 모두 "없을 때만 쓴다"라서 여러 번 돌아도 같다.

### A5. 시험 (루트 `tests/`)

`tests/engine/litePayoff.test.ts` 새 파일:

1. 라이트 생, 마지막 도장으로 대부 빚 0 → `LX01` 기록, 열매 +1, `liteClearGen` 기록, `lastLiteGift.receipt` 있음.
2. 같은 상태에서 `stepMut`를 더 돌려도 열매가 그대로.
3. 다시 빌렸다가 또 0 → 열매 그대로(재완납).
4. 환생한 다음 생에서 완납 → 열매 그대로.
5. 라이트 시작 직후(갚은 적 없음) → 지급 없음. 본편 생 → 지급 없음.
6. 세금만 남은 상태에서 정산이 세금을 걷어 0이 되는 틱 → 지급(틱 경로 확인).
7. 현금 9만9999 → 도장 0, 10만 → 1, 한 번에 35만 → 1과 2를 같이 돌려주고 `liteSavings = 2`.
8. 도장 2에서 현금이 5만으로 줄고 환생 → `liteSavings` 2 그대로.
9. 친구 빚이 남아 있으면 도장 없음.
10. 도감 보상 문턱: 배드 엔딩 4개 본 가문이 `LX01`을 받아도 5개 보상이 켜지지 않는다.

`tests/engine/ac_n_save.test.ts`(또는 새 `litePayoff_save.test.ts`)에 소급 시험:

11. `retires > 0`이고 `LX01` 없는 라이트 저장 → 열매 +1, 다시 `migrate` → 그대로.
12. 열매 칸이 없는 옛 저장 + `LX01` 이미 있음 → `migrateLiteFruit`의 1개만, `migrateLitePayoff`는 0.
13. 빚 0, 현금 40만인 라이트 저장 → `liteSavings = 2`.
14. `liteSavingsSeen` 행동: `step 3`이 와도 `LX01`이 없으면 무시, 있으면 3, 이어서 `step 1` → 3 그대로.

`tests/ui/` 쪽: 완납 장면에 영수증 줄이 붙고 두 번째 완납에서는 붙지 않는지(`proto_u59_rank_unlock.test.ts` 옆에 `lite_payoff_scene.test.ts`).

## B. 주간 전광판 (서버 필요)

### B1. 주의 정의

공용 파일 `src/engine/kst.ts`(새 파일, 클라이언트와 워커가 같이 쓴다):

```ts
export const KST_MS = 9 * 3600_000;
export const DAY_MS = 86_400_000;
/** 한국 날짜 "2026-12-05" */
export function kstDateKey(ms: number): string
/** 그 한국 날짜의 0시(ms, UTC 기준 시각) */
export function kstDayStart(key: string): number
/** 그 시각이 든 주의 열쇠: 그 주 월요일의 한국 날짜 "2026-11-30" */
export function kstWeekKey(ms: number): string
/** 주 마감 = 다음 월요일 0시(KST) */
export function kstWeekClose(weekKey: string): number
```

계산: `d = Math.floor((ms + KST_MS) / DAY_MS)`. 1970-01-01은 목요일이므로 월요일 기준 요일은 `(d + 3) % 7`. 주 시작 일수는 `d - ((d + 3) % 7)`. 한국에는 서머타임이 없어 고정 9시간으로 충분하다.

### B2. D1 표

`ranking/migrations/0003_payoff.sql`(새 파일)과 `ranking/schema.sql`에 같은 정의를 넣는다. 지금 `schema.sql`에는 `events` 정의가 두 번 들어 있다. 이번에 한 벌로 정리한다(`IF NOT EXISTS`라 동작은 같다).

```sql
-- 주간 전광판: 주마다 기기당 한 판 최고 수익금 한 줄
CREATE TABLE IF NOT EXISTS weekly_pnl (
  week TEXT NOT NULL,            -- 그 주 월요일의 한국 날짜 "2026-11-30"
  device TEXT NOT NULL,
  name TEXT NOT NULL,
  value REAL NOT NULL,           -- 한 판 수익금(도토리, 정수)
  detail TEXT NOT NULL,          -- TradeDetail JSON
  created_at INTEGER NOT NULL,
  PRIMARY KEY (week, device)
);
CREATE INDEX IF NOT EXISTS weekly_pnl_rank ON weekly_pnl (week, value DESC, created_at ASC);
```

로컬 적용만 한다.

```sh
cd ranking
npx wrangler d1 execute forest-ranking --local --file=migrations/0002_events.sql
npx wrangler d1 execute forest-ranking --local --file=migrations/0003_payoff.sql
npx wrangler dev --local
```

`ranking/package.json`의 `db:init`은 `--remote`다. 실수하지 않게 `db:local` 스크립트(`wrangler d1 execute forest-ranking --local --file=schema.sql`)를 더하고, 계획서와 주석에 로컬 명령만 적는다.

### B3. 서버 동작

**제출은 기존 `POST /submit` 하나로 한다.** 클라이언트 경로가 하나 더 생기면 같은 거래로 봉 조회가 두 번 일어나고 10초 제한에도 걸린다.

`ranking/src/weekly.ts`(새 파일, 순수 함수):

```ts
export const WEEK = { graceMs: 5 * 60_000, keepWeeks: 12, topMax: 100 };
/** 이 거래를 어느 주에 넣나. 그 주가 이미 닫혔으면(유예 지남) null */
export function weekForTrade(exitTs: number, now: number): string | null
/** 바로 윗줄 찾기에 쓰는 순수 판정(시험용): rows 는 value DESC, created_at ASC */
export function aboveOf(rows: { value: number; at: number }[], mine: number | null): { index: number; gap: number } | null
```

- `weekForTrade`: `w = kstWeekKey(exitTs)`. `w`가 지금 주면 `w`. 바로 전 주이고 `now < kstWeekClose(w) + graceMs`면 `w`(일요일 23시 59분에 닫은 판이 줄에서 몇 초 늦어도 들어간다). 그 밖이면 `null`.
- `index.ts` `/submit`에서 `board === 'pnl'`이 검증을 통과한 뒤:
  1. 기존 `scores` 처리(지금 코드 그대로). 지금은 이전 최고 이하이면 `kept`로 바로 돌려준다. 그 앞에서 주간 처리를 먼저 한다.
  2. `week = weekForTrade(d.exitTs, now)`가 있으면 원자적 갱신 한 줄:
     ```sql
     INSERT INTO weekly_pnl (week, device, name, value, detail, created_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)
     ON CONFLICT(week, device) DO UPDATE SET name = excluded.name, value = excluded.value, detail = excluded.detail, created_at = excluded.created_at
     WHERE excluded.value > weekly_pnl.value
     ```
     갱신 전 내 순위(`prevRank`)를 먼저 센다. 같은 값의 재전송이나 두 탭 동시 제출은 `WHERE`로 걸러져 줄이 늘거나 낮아지지 않는다.
  3. 응답에 `week` 칸을 더한다. 옛 클라이언트는 모르는 칸을 무시한다.
     ```json
     { "ok": true, "rank": 12, "kept": false,
       "week": { "key": "2026-11-30", "rank": 5, "prevRank": 7, "best": 48210, "kept": false, "closesAt": 1796914800000 } }
     ```
     `week`가 `null`이면 마감 뒤 도착한 판이다. 전체 판에는 들어가고 주간에는 안 들어간다.
- 순위는 기존 판과 같은 규칙: `value DESC`, 같으면 먼저 기록한 쪽. `rank = (value > 내 값인 줄 수) + 1`. 같은 값 동점은 같은 순위로 보인다(기존 `/me`와 같은 셈).
- 가끔(`Math.random() < 0.02`) `keepWeeks`보다 오래된 주를 지운다.

새 읽기 경로:

| 경로 | 응답 |
| --- | --- |
| `GET /week?week=YYYY-MM-DD&limit=50` | `{ week, closesAt, final, rows: [{ rank, name, value, detail, at }] }`. `week`를 빼면 이번 주. `final`은 `now ≥ closesAt + graceMs`. 캐시 15초 |
| `GET /week/me?deviceId=…&week=…` | `{ week, closesAt, me: { rank, name, value } \| null, above: { rank, name, value } \| null, bottom: { rank, value } \| null }`. 캐시 없음 |

`above`는 내 값보다 큰 줄 중 가장 작은 값의 줄이다.

```sql
SELECT name, value, created_at FROM weekly_pnl WHERE week = ?1 AND value > ?2 ORDER BY value ASC, created_at DESC LIMIT 1
```

내 줄이 없으면 `above = null`이고 `bottom`(그 주 맨 아랫줄)을 준다. 기존 `/me`처럼 `deviceId`를 주소에 싣는 방식을 그대로 쓴다. 주간 판은 기존 별명과 장부 번호를 쓰는 판이라 익명 비밀값을 쓰지 않는다.

### B4. 클라이언트

`src/ui/proto/rankingCore.ts`:

- `QueueState`에 `week?: { key: string; best: number; rank: number | null }`를 더한다.
- `enqueue(q, board, value, detail, now, floor?)`: 문턱을 `floor ?? q.best[board]`로 바꾼다. `ranking.ts`는 `pnl`을 넣을 때 `floor = min(q.best.pnl, 이번 주 best)`를 준다. 주가 바뀌었으면(`q.week.key !== kstWeekKey(now)`) 이번 주 best는 `-Infinity`. 그래서 지난주 최고에 못 미쳐도 이번 주 첫 승리는 올라간다.
- `pumpOnce`의 성공 분기에서 `r.body.week`가 있으면 `q.week`를 갱신하고, `PumpOutcome`의 `ok`에 `week?: { rank, prevRank, kept }`를 실어 돌려준다.

`src/ui/proto/weekly.ts`(새 파일):

```ts
export interface WeekMe { week: string; closesAt: number; me: { rank: number; value: number } | null; above: { rank: number; name: string; value: number } | null; bottom: { rank: number; value: number } | null }
export const useWeek = create<{ me: WeekMe | null; at: number; off: boolean }>(…)
/** 거래 화면을 열 때와 판이 닫힌 뒤. 30초 안에 받은 것이 있으면 다시 안 받는다 */
export async function refreshWeekMe(force?: boolean): Promise<void>
/** 진입 전 한 줄. 보여 줄 게 없으면 null */
export function weekGapLine(w: WeekMe | null, rankUnlocked: boolean): string | null
export async function fetchWeekTop(week?: string): Promise<{ rows: TopRow[]; closesAt: number; final: boolean }>
```

`weekGapLine` 글(세계 안, 짧게):

| 상황 | 글 |
| --- | --- |
| 내 줄 있음, 윗줄 있음 | 「윗줄까지 3,210 도토리」 (`above.value − me.value + 1`) |
| 내가 이번 주 맨 위 | 「이번 주 맨 윗줄」 |
| 이번 주 내 줄 없음, 다른 줄 있음 | 「맨 아랫줄 4,800 도토리」 (`bottom.value`) |
| 이번 주 아무도 없음 | 「이번 주 전광판은 비어 있다」 |
| 잠김, 오프라인, 서버가 경로를 모름(404) | 보여 주지 않음 |

N을 `윗줄 − 내 최고 + 1`로 쓰면 "한 판으로 그만큼 더 벌어야 한다"로 읽힐 수 있다. 실제로는 주간 기록이 한 판 최고라서, 새 판 하나가 `above.value + 1`을 벌어야 한 칸 오른다. 진입 칩은 과제 문구대로 「윗줄까지 N 도토리」로 하고, 결정 목록에 대안(「한 판 N이면 한 칸 위」)을 남긴다.

위치: `src/ui/proto/Trade.tsx`의 주문 단추 위(1113행 `거래하기`, 1189행 롱과 숏 단추 근처)에 새 컴포넌트 `src/ui/proto/WeekGapChip.tsx`. 조건은 `isRankUnlocked() && !pos && rankOffReason() === null`. 연습 시세에서는 그 판이 올라가지 않으므로 숨긴다.

판 닫은 뒤 등수 변화: `ranking.ts` `pump()`의 성공 분기에 지금 있는 「전광판 … N위에 올랐다」 대사 옆에 주간 대사를 둔다.

- `week.rank < week.prevRank`: 「이번 주 전광판 7위에서 5위.」
- 처음 올라감(`prevRank === null`): 「이번 주 전광판 12위에 이름이 올랐다.」
- 그대로이거나 `kept`: 말하지 않는다.
- 전체 판과 주간 판이 같이 오르면 한 줄로 합친다(주간을 먼저).

이어서 `refreshWeekMe(true)`로 칩을 새로 한다.

`src/ui/proto/RankingBoard.tsx`: 판 탭 앞에 「이번 주」 탭. 화면 탭 타입은 `type BoardTab = Board | 'week' | 'day'`로 따로 두어, 큐의 `Board` 타입과 섞지 않는다. 이번 주 줄 목록, 내 자리, 마감까지 남은 시간(「월요일 0시 마감」 대신 「마감 2일 5시간」). 「지난주」 작은 단추로 `final` 목록을 본다. `&pdev=rank` 가짜 줄은 이 탭에도 만들되 보내는 길과 닿지 않는다.

### B5. 시험

`ranking/tests/weekly.test.ts`:

1. `kstWeekKey`: 일요일 23:59:59 KST와 월요일 00:00:00 KST가 다른 주, UTC 일요일 15:00이 월요일 0시 KST.
2. `weekForTrade`: 이번 주 → 키, 전 주이고 마감 뒤 4분 59초 → 전 주 키, 5분 → null, 두 주 전 → null.
3. `aboveOf`: 윗줄 하나, 동점(같은 값이 위에 있으면 그 줄이 윗줄이고 gap = 1), 맨 위면 null, 내 줄 없음.

`ranking/tests/routes.test.ts`(새 파일, 메모리 SQLite 위에서):

4. 이긴 `pnl` 제출 → `scores`와 `weekly_pnl` 한 줄씩, 응답 `week.rank === 1`.
5. 같은 주에 더 낮은 판 → `weekly_pnl` 그대로, `week.kept`.
6. 전체 최고보다 낮지만 이번 주 최고인 판 → `scores`는 `kept`, 주간은 갱신.
7. 같은 본문 두 번 동시에(`Promise.all`) → 줄 하나, 값 그대로.
8. `GET /week/me` 윗줄과 맨 아랫줄.
9. 지난주 `final` 플래그와 마감 뒤 도착한 판의 `week: null`.

루트 `tests/ui/proto_ranking.test.ts`에 더할 것:

10. `enqueue` 문턱: 지난주 최고 9만, 이번 주 없음 → 3만 승리도 줄에 들어간다. 이번 주 5만 → 4만은 버린다.
11. 응답의 `week`로 `q.week` 갱신, 주가 바뀌면 문턱 초기화.
12. `weekGapLine`의 다섯 경우와 잠김, 오프라인일 때 null.

`tests/engine/kst.test.ts`: `kstDateKey`, `kstDayStart`, `kstWeekClose` 경계.

## C. 오늘 전광판

2026년 12월 7일 결정. 본편의 한국 시각 08시부터 22시까지 순손익 합계로 순위를 매긴다. 완납으로 전광판을 연 기기의 별명과 장부 번호를 쓴다.

### 집계와 마감

- 08시 정각에 빈 장부를 연다. 그날 08시 이후(정각 포함)에 들어가 22시 전에 닫은 판만 적는다. 전날 또는 07시대에 연 판, 22시 정각부터 닫은 판은 빠진다.
- 서버는 `POST /submit`의 수신 시각을 먼저 기록한다. 클라이언트 진입 시각이 수신 시각보다 늦으면 거절한다. 정리 시각이 진입 뒤인지, 보유 시간이 기존 상한을 넘는지, 기존 거래 모양 및 시세 검사를 통과하는지 확인한다.
- 22시부터 같은 장부를 마감 순위로 보여 준다. 22시 전에 끝난 판은 22시 5분 직전까지 도착하면 마감 순위에 반영한다. 다음 날 08시까지 자정을 지나도 그 장부를 보여 준다.
- 수익금 제출(`board=pnl`)마다 수수료를 뺀 순손익과 판 수를 기기별로 누적한다. 손실과 본전, 반 익절한 몫도 포함한다. `day_session_pnl`의 합계와 `day_session_rounds`의 판 번호를 같은 D1 트랜잭션에 적어 재제출을 한 번만 센다.
- 공동 1위 두 줄 다음은 3위다. 동점은 기기 번호 순으로 표시한다. 이전 자정 기준 합계에는 진입 시각이 없어 `0005_day_session.sql`에서 새 장부로 전환한다.

### 조회와 화면

| 요청 | 응답 |
| --- | --- |
| `GET /day` | 해당 장의 날짜, 개장 및 마감 시각, 마감 여부와 수익금 순위. 각 줄에 이름, 등수, 수익금 합, 판 수가 있다. |
| `GET /day/me?deviceId=…` | 같은 장의 내 줄과 바로 앞줄. 맨 위면 앞줄은 비어 있다. |
| 두 경로에 `date=yesterday` 또는 `date=YYYY-MM-DD` 추가 | 지난 장의 기록. `final`은 22시부터 참이다. |

「오늘」 탭은 로컬 워커 장부에 연결됐을 때 열린다. 장중에는 「어제」로 지난 순위를 볼 수 있다. 장 밖에는 마지막 마감 순위에 「08시에 다시 연다」 한 줄을 붙인다. 순위가 바뀐 판에는 「오늘 수익금 3위 → 2위」처럼 한 줄만 띄운다.

## D. 서버가 없거나 오프라인일 때

| 기능 | 오프라인 또는 서버 오류 | 서버가 새 경로를 모름(404, 지금 운영 워커) |
| --- | --- | --- |
| 완납 영수증, 저축 도장 | 서버와 무관. 늘 동작 | 같음 |
| 주간 칩 | 숨김(가짜 숫자 없음). 지난번 값도 30초가 지나면 버린다 | 숨김 |
| 주간 등수 변화 | 제출은 기존 줄(`fof.rank.queue`)이 다시 보낸다. 마감 5분이 지나 도착하면 주간엔 안 들어가고 대사도 없다 | 옛 응답엔 `week` 칸이 없어 대사 없음. 기존 전체 판은 그대로 |
| 전광판 「이번 주」 탭 | 「전광판이 꺼져 있다」 한 줄, 다시 시도 단추 | 같음 |
| 오늘 전광판 | 탭을 숨긴다. 연결되면 다시 조회한다 | 숨김 |

어떤 실패도 본편 거래와 정산을 막지 않는다. 지금 전광판처럼 실패는 조용히 `console.info`로만 남기고 화면에는 한 줄만 쓴다.

## E. 작업 순서

1. **A 전부**(서버 없음): `kst.ts`는 아직 필요 없다. 엔진 함수, 저장 소급, 장면과 도감, 시험. 이 단계만으로도 배포 가능한 혼자 플레이 보상이 된다.
2. **공용 코드**: 한국 날짜와 마감 시각을 `src/engine/kst.ts`에서 계산한다.
3. **워커**: 주간 및 오늘 마이그레이션, `weekly.ts`, `day.ts`, 제출 집계와 조회 시험.
4. **클라이언트 주간**: `rankingCore` 문턱과 응답, `weekly.ts`, `WeekGapChip`, 전광판 탭, 대사.
5. **클라이언트 오늘**: 판별 재시도, 순손익 순위와 마감 안내.
6. **로컬 전 구간 확인**. `npx tsc --noEmit -p .`, `npx vitest run`, `npm --prefix ranking test`.

검증에는 로컬 D1과 로컬 워커를 쓴다.

## F. 사용자에게 확인할 것

| 질문 | 기본안 |
| --- | --- |
| 10만 도장 이름 | 2절의 ‘첫 여윳돈’(재검토 절은 ‘내 돈 첫 도장’) |
| 주간 칩 글 | 「윗줄까지 N 도토리」(N = 윗줄 − 내 최고 + 1). 대안은 「한 판 N이면 한 칸 위」(N = 윗줄 + 1) |
