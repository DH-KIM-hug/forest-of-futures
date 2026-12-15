# 두꺼비 점집과 나무 걷어내기 구현 계획 (2026-12-14)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 가문의 첫 완납 뒤를 2막으로 만든다(빚 없는 새 생, 까마귀, 완납 선물). 환생 나무와 열매를 걷어내고, 그 자리의 숫자를 두꺼비 점집 부적 뽑기로 옮긴다.

**Architecture:**
- 2막은 새 상태 없이 가문 도감의 완납 영수증(LX01) 하나로 판정한다(`src/engine/act2.ts` 의 `inAct2`).
- 나무의 단추는 `inAct2` 로 연다(`src/engine/kit.ts`).
- 나무의 숫자 셋(축하금, 청산 환급, 버티기)은 부적 레벨을 읽는 함수로 `src/engine/talisman.ts` 에 옮긴다. 그 뒤에 나무 파일을 지운다.
- 점집은 마을 탭에 붙는 React 화면이다. 뽑기 결과는 엔진이 정하고, 화면은 연출만 한다.

**Tech Stack:**
- 화면과 엔진: Vite 5, React, TypeScript 5.6, Zustand.
- 시험: Vitest 2. UI 시험은 파일 첫 줄에 `// @vitest-environment happy-dom` 을 둔다.
- 랭킹 서버: Cloudflare Worker(`ranking/`).
- 그림과 소리: sprite-gen(codex), ElevenLabs(`scripts/audio/gen_eleven.mjs`).

**Spec:** `docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md` (사용자 승인 2026-12-14). 나무가 걸린 자리 목록은 2026-12-14 검토자 조사를 5번 작업 표로 옮겼다.

## Global Constraints

화면 글
- 세계 안의 말로, 짧게 쓴다. 가운데점은 쓰지 않는다. 「2막」 같은 메타 말, 확률표, 깨알 설명도 쓰지 않는다.
- 참고 게임의 이름, 그림, 말(각성, 스타 코어, 에이스, 전투력)을 쓰지 않는다.

그대로 두는 것
- 시세와 청산 공식은 건드리지 않는다.
- 파산 엔딩, 엔딩 도감, 도감 보상(5, 10, 20, 30, 40개), 사정 카드는 그대로다.
- 1막의 까마귀 열림 조건(`data/lenders.json` shark2Open: 연체 또는 빚 합계 50만)은 그대로다.

부적 숫자
- 한 효과의 상한은 5%다. 등급: 은 1%(70%), 파랑 1.5%(25%), 보라 2.5%(5%).
- 효과 = 장의 상한 × (1 − 0.85^레벨).
- 복채 = 10,000 + 1,000 × 뽑은 수. 큰 부적과 공짜 뽑기는 뽑은 수에 세지 않는다.
- 복채를 내고 열 번 뽑을 때마다 큰 부적 한 장. 큰 부적은 보라 확정이다.

2막
- 판정은 LX01 하나로 한다. 2막의 새 생은 빚 0, 손에 100,000(도감 5개 덤이 있으면 +10,000), FRX 앱이 열린 채 시작한다.

엔진
- 엔진은 시계를 모른다. 부적 난수는 `family.talisman.rng` 만 쓰고 `run.rng` 를 건드리지 않는다.

랭킹 서버
- 코드만 고친다. `wrangler deploy`, `npm --prefix ranking run deploy`, `--remote` D1 은 부르지 않는다. 배포는 사용자 승인 뒤 따로 한다.

git
- 커밋과 push 는 단계마다 한다(사용자, 2026-12-15: 「네 단계마다 커밋 푸시」).
  - 커밋은 그 단계를 만드는 일꾼이 한다. push 는 단계의 검사가 끝난 뒤 진행자가 한다(`git push -u origin talisman-shop`). 일꾼은 push 하지 않는다.
  - push 는 작업 가지 `talisman-shop` 으로만 한다. main 병합, 사이트 배포, 랭킹 서버 배포는 따로 승인을 받는다.
- 파일은 이름으로 `git add` 한다(`git add -A` 와 `git add .` 금지).
- 커밋 전 비밀 파일 검사: `git diff --cached --name-only | grep -E '(^|/)\.env(\.|$)|credentials|secret|settings\.local|\.dev\.vars'` 가 비어 있어야 한다.
- 커밋 메시지는 한국어로 쓰고, 끝에 아래 두 줄을 붙인다. 첫 줄의 모델 이름은 그 커밋을 만드는 세션이 알림으로 받은 것을 쓰고, 알림이 없으면 아래 그대로 쓴다:
  - `Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>`
  - `Claude-Session: https://claude.ai/code/session_01BY9NwdfKM3v9V3XKwzFjcB`

작업 트리
- 공용 작업 트리는 다른 세션도 쓴다. stash, checkout, restore, reset 을 하지 않는다.
- 작업은 git worktree(`.claude/worktrees/talisman-shop`)와 새 가지(`talisman-shop`)에서 한다.
- worktree 에서 npm install 은 하지 않는다. `node_modules` 와 `ranking/node_modules` 는 본 작업 트리의 것에 심볼릭 링크로 잇는다.
- 미리보기 서버는 포트 5291 만 쓰고, 다 쓰면 끈다. 5199 는 다른 세션의 것이다.

## Review Focus

1. **생 한가운데의 첫 완납.** 열린 포지션이 있는 채로 갚으면 단추와 30초 창이 그 자리에서 생겨야 한다. 손절 칸 기본값(−50)도 다음 새 포지션부터 바로 들어야 한다. 시험은 2번 작업의 「완납 직후 손절 칸이 −50」.
2. **환생 화면 단계에 멈춰 있던 옛 저장.** `estate.step` 이 `'tree'` 이고 보상에 열매와 가지가 남은 저장을 읽어도 환생 화면이 뜬다. 「N번째 생 시작」을 누르면 맞는 막의 새 생이 열린다. 시험은 5번 작업의 「tree 단계 옛 저장」.
3. **옛 버티기 돈이 든 열린 포지션.** `p.buf` 는 닫을 때 지금처럼 빠진다. 명줄부 돈(`p.free`)은 따로 돌려받는다. 두 돈이 겹쳐 세이지 않아야 한다. 시험은 3번 작업의 「옛 p.buf」.
4. **받기 단추를 빨리 두 번 누르기.** 연출이 도는 동안에는 한 번만 뽑히고 복채도 한 번만 나간다. 시험은 6번 작업의 「두 번 눌러도 한 번」.
5. **1막에서 시작해 생 중간에 갚은 생.** 랭킹 기록에 `act2: false` 로 가야 한다. 서버는 −29만에서 시작한 것으로 센다. 시험은 4번 작업의 「생 중간에 갚은 생」.

## 파일 지도

| 파일 | 맡는 일 | 작업 |
|---|---|---|
| `src/engine/act2.ts` (새) | `CLEAR_ID`, `inAct2`. 다른 엔진 파일을 가져오지 않는다(돌림 가져오기 방지) | 1 |
| `src/engine/lite.ts` | `liteStartAct2`, `liteNewLife` | 1 |
| `src/engine/kit.ts` (새) | 완납 선물의 숫자 아닌 것: 기본 손절, 따라오는 손절, 하루 한도 | 2 |
| `data/talisman_lite.json` (새) | 부적 숫자와 화면 글 | 3, 6 |
| `src/engine/talisman.ts` (새) | 부적 상태, 효과 셈, 뽑기, 여섯 자리의 셈 함수 | 3 |
| `src/engine/fees.ts` (새) | `skilltree.ts` 에서 남길 수수료, 사정 카드, 배율 상한, 고비 팝 | 5 |
| `src/engine/skilltree.ts`, `data/skilltree.json` | 지운다 | 5 |
| `ranking/src/verify.ts` | 나무 상수를 안으로 옮기고, 2막 시작 값을 넣는다 | 4 |
| `src/ui/proto/lite/TalismanShop.tsx` (새) | 점집 화면과 뽑기 연출 | 6 |
| `src/ui/proto/lite/LiteLoan.tsx` | 마을 탭의 점집 칸 | 6 |

## 차례

설계 6절의 차례(① 2막 ② 나무와 완납 선물 ③ 점집 ④ 그림과 소리)를 따르되, 두 군데를 바꾼다.

- 부적 엔진(3번)을 나무 지우기(5번)보다 앞에 둔다.
  - 나무의 숫자 셋이 옮겨 갈 자리가 먼저 있어야 거래 코드를 한 번만 고친다.
  - 옛 열매를 공짜 뽑기로 바꾸는 저장 옮기기도 부적 상태가 먼저 있어야 한다.
- 랭킹(4번)은 `data/skilltree.json` 을 지우기 전에 끝낸다. 랭킹 서버가 그 파일을 읽기 때문이다.

시험 명령
- 파일 하나: `npx vitest run <경로>`
- 전체: `npm test`
- 타입: `npx tsc --noEmit`
- 랭킹: `npm --prefix ranking test` 와 `npx tsc -p ranking`

---

### Task 1: 2막 판정, 까마귀, 빚 없는 새 생

**Files:**
- Create: `src/engine/act2.ts`
- Modify (엔진):
  - `src/engine/liteFruit.ts:23`: `CLEAR_ID` 는 `act2.ts` 에서 가져와 다시 내보낸다.
  - `src/engine/liteFruit.ts:135-142`: `checkLitePayoff`
  - `src/engine/loans.ts:13-19`: `refreshShark2Open`
  - `src/engine/lite.ts`, `data/lite.json`: `"act2Cash": 100000` 을 더한다.
  - `src/engine/types.ts`: `RunState`
- Modify (화면):
  - `src/ui/proto/dev.ts:88-89`: `rebirthOverride`
  - `src/ui/proto/Ending.tsx:44`
  - `src/ui/proto/lite/manga.ts:242`: `rebirthPanels`
  - `src/ui/proto/lite/liteBeats.ts:42`: `rebirthSeq`
  - `src/ui/proto/text.ts:38-43`: `receiptLines`
  - `src/ui/proto/loanActs.ts:24`: `knownLenders`
- Modify (기록): `docs/gdd/DECISIONS_LOG.md`
- Test: `tests/engine/act2.test.ts`, `tests/ui/act2_rebirth.test.tsx`

**Interfaces:**
- Consumes: 없음.
- Produces:
```ts
// src/engine/act2.ts
export const CLEAR_ID = 'LX01';
export function inAct2(g: Pick<GameState, 'family'>): boolean; // !!g.family.liteBook?.[CLEAR_ID]
// src/engine/lite.ts
export function liteStartAct2(g: GameState): void; // liteStartRun 뒤에 부른다
export function liteNewLife(g: GameState): void;   // inAct2(g) ? liteStartAct2(g) : liteAfterLoan(g)
// src/engine/types.ts RunState
act2?: boolean; // 이 생이 2막에서 시작했다. liteStartAct2 만 켠다(4번 작업의 랭킹 기록이 읽는다)
// src/ui/proto/text.ts
export const CROW_WELCOME = '[까마귀 대부] 깨끗한 신용 축하드립니다. 까마귀 대부는 언제든 열려 있습니다.';
```

- [ ] **Step 1: 엔진 시험을 쓴다** (`tests/engine/act2.test.ts`). 갚기와 다음 생 도우미는 `tests/engine/litePayoff.test.ts:9-12, 33-43` 과 같은 방식이다.

```ts
function payOff(g: GameState) { g.run.cash = g.run.debts.shark1.principal; expect(A(g, { type: 'stamp', lender: 'shark1', mult: 'all' }).ok).toBe(true); }
function nextLife(g: GameState) {
  tickN(g, 1); declareBankruptcy(g, { lastLender: 'shark1', shortfall: 1 });
  A(g, { type: 'estateNext' }); A(g, { type: 'inherit', branch: 'renounce' }); A(g, { type: 'nextGeneration' });
  liteStartRun(g.run); liteNewLife(g);
}
it('첫 완납 전에는 1막이고, 갚는 그 행동에서 2막이 되어 까마귀가 열린다', () => {
  const g = createLiteGame();
  expect(inAct2(g)).toBe(false); expect(g.run.shark2Open).toBeFalsy();
  payOff(g);
  expect(inAct2(g)).toBe(true); expect(g.run.shark2Open).toBe(true);
  expect(A(g, { type: 'borrow', lender: 'shark2' }).ok).toBe(true);
});
it('빚이 다시 생겨도 2막이다', ...);            // payOff 뒤 shark1 을 빌린다 → inAct2 true
it('2막의 다음 생은 빚 0, 손에 10만, FRX 열림, 까마귀 열림', ...);
  // payOff, nextLife → totalDebt(g.run) 0, cash 100_000, futures.open true, shark2Open true, run.act2 true
it('도감 5개 덤이 있으면 2막 새 생의 손에 11만', ...); // litePayoff.test.ts 에서 litePerks 를 켜는 방식으로 도감 5개 → cash 110_000
it('첫 완납 전의 다음 생은 지금처럼 빚 40만, 손에 10만', ...); // nextLife → totalDebt 400_000, cash 100_000, run.act2 falsy
it('LX01 이 있는 옛 저장은 읽자마자 2막', ...);  // migrate(LX01 이 든 저장) → inAct2 true
```

- [ ] **Step 2: 실패를 본다.** `npx vitest run tests/engine/act2.test.ts`
  Expected: FAIL. `Cannot find module '../../src/engine/act2'`.

- [ ] **Step 3: 엔진을 만든다.**
  - `act2.ts` 를 만든다.
  - `refreshShark2Open` 첫 줄: `if (inAct2(g)) { g.run.shark2Open = true; return; }`
  - `checkLitePayoff`: `grantClearReceipt` 뒤에 `if (inAct2(g)) g.run.shark2Open = true;`. `stepMut` 은 `refreshShark2Open` 을 `checkLitePayoff` 보다 먼저 부르기 때문이다(`game.ts:117-118`).
  - `liteStartAct2` 가 하는 일:
    1. 모든 빚을 `{ principal: 0, inherited: 0, overdue: 0 }` 로 둔다(rateCap 없음).
    2. `cash = LITE.act2Cash`.
    3. `act(g, { type: 'openAccount' })`
    4. `applyLitePerks(g)`, `offerLiteTraits(g)`
    5. `settleIn = settleSec(run)`, `shark2Open = true`, `act2 = true`
    6. `peakNetWorth = netWorth(run)`

- [ ] **Step 4: 통과를 본다.** `npx vitest run tests/engine/act2.test.ts`
  Expected: PASS(6).

- [ ] **Step 5: 화면 시험을 쓴다** (`tests/ui/act2_rebirth.test.tsx`). 환생 화면은 `tests/ui/lite_dev_scenes.test.ts:38-43` 처럼 띄운다.
  - `it('2막 생의 환생 화면 글')`:
    - LX01 이 있으면 글에 「장부가 비어 있다. 까마귀 문자가 먼저 와 있다.」가 있고 「장부에 40만」은 없다.
    - LX01 이 없으면 지금 글 그대로다.
  - `it('2막 생의 아침 만화에는 추심원의 이자 말이 없다')`: `rebirthPanels(0, true)` 의 말풍선 어디에도 「이자 날」이 없다.
  - `it('2막이면 마을 탭에 캐피탈과 까마귀가 아는 돈줄이다')`: `knownLenders(g, { capitalKnown: false, viperKnown: false })` 가 LX01 이 있으면 `['shark1', 'capital', 'shark2']`, 없으면 `['shark1']`.
  - `it('첫 완납 영수증에 까마귀 문자가 붙는다')`: `receiptLines(0)` 가운데 `CROW_WELCOME` 을 말하는 sms 줄이 하나 있다.

- [ ] **Step 6: 실패를 본다.** `npx vitest run tests/ui/act2_rebirth.test.tsx`
  Expected: FAIL. 글이 다르거나 `CROW_WELCOME` 이 없다.

- [ ] **Step 7: 화면을 고친다.**
  - `rebirthOverride`: `liteAfterLoan(g)` 대신 `liteNewLife(g)` 를 부른다.
  - `Ending.tsx:44`: 2막이면 「폰 화면이 꺼졌다가 켜진다. 장부가 비어 있다. 까마귀 문자가 먼저 와 있다.」
  - `rebirthPanels(interest, act2 = false)`: act2 이면 「다시, 어느 날」 카드 한 장만 돌려준다.
  - `rebirthSeq`: `inAct2(g)` 를 넘긴다. 2막이면 만화가 끝난 뒤 `L('sms', CROW_WELCOME)` 한 줄 장면을 띄운다.
  - `knownLenders`: `inAct2(g)` 이면 화면의 `seen` 값(`capitalSms`, `viperSms`)이나 `run.shark2Open` 과 상관없이 캐피탈과 까마귀를 아는 돈줄로 돌려준다. 마을 탭은 이 함수로 줄을 그린다(`LiteLoan.tsx:72, 90`). 사용자 말 「페이즈 2로 넘어가면 불법 사채도 그냥 열리게」에 맞춘 것이다.
  - `receiptLines`: 첫 줄 뒤에 `L('sms', CROW_WELCOME)` 를 붙인다.

- [ ] **Step 8: 전체를 돌린다.** `npm test && npx tsc --noEmit`
  Expected: 모두 통과. 실패가 있으면 이름을 적고 고친다.

- [ ] **Step 9: 결정 기록을 쓴다.** `docs/gdd/DECISIONS_LOG.md` 끝에 U-89(두꺼비 점집과 2막)를 쓴다. 설계 3.1~3.5절, 3.7절, 4.1절의 사용자 말과 날짜를 그대로 옮긴다. 형식은 U-88 과 같다.

- [ ] **Step 10: 커밋한다.**
```bash
git add src/engine/act2.ts src/engine/liteFruit.ts src/engine/loans.ts src/engine/lite.ts src/engine/types.ts data/lite.json \
  src/ui/proto/dev.ts src/ui/proto/Ending.tsx src/ui/proto/lite/manga.ts src/ui/proto/lite/liteBeats.ts src/ui/proto/text.ts \
  src/ui/proto/loanActs.ts docs/gdd/DECISIONS_LOG.md tests/engine/act2.test.ts tests/ui/act2_rebirth.test.tsx <Step 8 에서 고친 시험 파일들>
git commit -m "첫 완납 뒤를 2막으로: 빚 없는 새 생, 까마귀가 열린다(U-89)"
```

---

### Task 2: 완납 선물(선수 단추)

**Files:**
- Create: `src/engine/kit.ts`
- Modify (데이터): `data/lite.json` 에 `"kit": { "defaultSlRoe": -50, "trail": { "start": 30, "gap": 30, "floor": 5 }, "goldLev": 100 }` 를 넣는다. 지금 `data/skilltree.json` 의 `defaultSlRoe`, `trail`, `bonusLev` 값 그대로다.
- Modify (엔진):
  - `src/engine/skilltree.ts`: `defaultSl`, `trailStop`, `setDayLimit`, `dayLimitHit` 를 `kit.ts` 로 옮긴다.
  - `src/engine/futures.ts:259, 262`: 물타기와 전화가 넣는 돈의 문
  - `src/engine/futures.ts:421`: 반 익절의 문
  - `src/engine/futures.ts:499-505, 550`: 따라오는 손절, 전화가 오는 때
  - `src/engine/actions.ts:68`
- Modify (화면):
  - `src/ui/proto/Trade.tsx:199-201, 256, 423, 480, 528, 596-603, 706-713`
  - `src/ui/vm/trade.ts:16-18`
  - `src/ui/proto/watch.ts:92, 130, 546-549, 718, 781-801, 814-823, 839`
  - `src/ui/proto/ProtoApp.tsx:28, 98`
  - `src/ui/proto/text.ts`: `receiptLines`
- Test: `tests/engine/payoff_kit.test.ts`, `tests/ui/payoff_kit.test.tsx`

**Interfaces:**
- Consumes: `inAct2` (1번 작업).
- Produces:
```ts
// src/engine/kit.ts (문은 모두 inAct2)
export const KIT: { defaultSlRoe: number; trail: { start: number; gap: number; floor: number }; goldLev: number }; // data/lite.json "kit"
export function defaultSl(g: GameState): number | null;                      // inAct2 ? -50 : null
export function trailStop(g: GameState, sl: number | null, peak: number, roe: number): number | null; // 셈은 지금 그대로
export function setDayLimit(g: GameState, value: number | null): Res;          // 1막이면 refuse('locked', '아직 없는 단추입니다.')
export function dayLimitHit(run: RunState): boolean;                          // run.dayLossLimit 만 본다(문은 setDayLimit 에)
// src/ui/vm/trade.ts
export function chartWins(g: GameState): number[];                           // inAct2 ? [120, 30] : [120]
```

- [ ] **Step 1: 엔진 시험을 쓴다** (`tests/engine/payoff_kit.test.ts`). FRX 를 열고 FLY 10배 판 하나를 연 판에서 시작한다.
```ts
it('첫 완납 전에는 반 익절, 하루 한도, 기본 손절, 따라오는 손절, 30초 창이 없다', () => {
  expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(false);
  expect(A(g, { type: 'setDayLimit', value: 50_000 }).ok).toBe(false);
  expect(defaultSl(g)).toBeNull(); expect(trailStop(g, -50, 40, 40)).toBeNull(); expect(chartWins(g)).toEqual([120]);
});
it('첫 완납에 한꺼번에 열린다', () => {
  payOff(g);
  expect(A(g, { type: 'half', market: 'FLY' }).ok).toBe(true);
  expect(A(g, { type: 'setDayLimit', value: 50_000 }).ok).toBe(true);
  expect(defaultSl(g)).toBe(-50); expect(trailStop(g, -50, 40, 40)).toBe(10); expect(chartWins(g)).toEqual([120, 30]);
});
it('2막의 다음 생에도 남는다', ...);      // payOff, nextLife(1번 작업 도우미) → defaultSl -50
it('LX01 이 있는 옛 저장은 읽자마자 열려 있다', ...);
```

- [ ] **Step 2: 실패를 본다.** `npx vitest run tests/engine/payoff_kit.test.ts`
  Expected: FAIL. `kit.ts` 가 없거나, 갚은 뒤에도 `half` 가 거절된다.

- [ ] **Step 3: 만든다.**
  - 네 함수를 `kit.ts` 로 옮기고 문을 `inAct2(g)` 로 바꾼다.
  - `kit.ts` 는 `data/lite.json` 을 직접 읽는다. `lite.ts` 를 가져오면 돌림 가져오기가 된다(`lite.ts` → `actions.ts` → `futures.ts` → `kit.ts`).
  - `futures.ts` 에서 위 줄들의 `hasRun(run, 'A1' | 'B2' | 'B3b' | 'C1' | 'C3b')` 를 `inAct2(g)` 로 바꾼다.
  - `trailStop` 을 부르는 곳에는 `g` 를 넘긴다.
  - 엔진의 숫자 꼬리(`callTopUp`, `flip`, `addFeeMul`)는 아직 두고, 5번 작업에서 지운다.

- [ ] **Step 4: 통과를 본다.** `npx vitest run tests/engine/payoff_kit.test.ts`
  Expected: PASS(4).

- [ ] **Step 5: 화면 시험을 쓴다** (`tests/ui/payoff_kit.test.tsx`). `tests/ui/lite_payoff_scene.test.tsx` 처럼 `startWatch` 와 happy-dom 을 쓴다.
  - `it('완납 전 거래 화면에는 반 익절 단추가 없고, 완납 뒤에는 있다')`
    - `Trade.tsx:706-713` 단추의 data 속성으로 찾는다.
    - 완납 뒤 처음 그릴 때 새 단추에 `kit-new` 클래스가 있고, 다시 그리면 없다.
  - `it('완납 장면에 오소리 대부의 한 줄')`: 장면 줄에 「완납 손님 전용 단추요. 이제 선수시네.」(boss)
  - `it('완납 직후 거래 화면의 손절 칸이 −50')` (Review Focus 1): 갚기 전 `useUI.getState().trade.sl` 은 null, 갚은 뒤에는 -50.

- [ ] **Step 6: 실패를 본다.** `npx vitest run tests/ui/payoff_kit.test.tsx`
  Expected: FAIL.

- [ ] **Step 7: 화면을 고친다.**
  - `Trade.tsx:256` 의 `sk` 를 없애고 `const kitOn = inAct2(g)` 로 단추를 연다.
  - `chartWins(g)` 를 쓴다. 긴 창 이름(`:199-201`)은 지운다.
  - 금박 인증서(`watch.ts:718`, B3a 자리)는 `inAct2(g) && lev >= KIT.goldLev` 로 준다.
  - 금테와 특별판 도장(`watch.ts:92`, `ProtoApp.tsx:28, 98`)과 마진콜 전화(`watch.ts:781-801`)는 `inAct2(g)` 로 연다.
  - `watch.ts:839` 영수증 갈래에서 두 가지를 한다:
    - `useUI.getState().setTrade({ sl: defaultSl(g) })`
    - `receiptLines` 에 `L('boss', '완납 손님 전용 단추요. 이제 선수시네.')` 를 더한다.
  - `kit-new` 반짝임은 영수증을 받은 그 순간에만 보인다. `watch.ts:839` 영수증 갈래에서 `seen.kitNew` 를 켜고, 거래 화면이 한 번 보여 준 뒤 끈다. 새 생에서는 `resetLife` 가 `seen` 을 지우므로 다시 반짝이지 않는다.

- [ ] **Step 8: 전체를 돌린다.** `npm test && npx tsc --noEmit`
  Expected: 모두 통과. 나무 노드로 단추를 켜던 옛 시험이 깨지면 이 단계에서 문을 `LX01` 로 바꿔 고친다. 고친 파일 이름은 작업 기록에 적는다. 5번 작업은 그 줄을 건너뛴다.

- [ ] **Step 9: 커밋한다.**
```bash
git add src/engine/kit.ts src/engine/skilltree.ts src/engine/futures.ts src/engine/actions.ts data/lite.json \
  src/ui/proto/Trade.tsx src/ui/vm/trade.ts src/ui/proto/watch.ts src/ui/proto/ProtoApp.tsx src/ui/proto/text.ts \
  tests/engine/payoff_kit.test.ts tests/ui/payoff_kit.test.tsx <Step 8 에서 고친 시험 파일들>
git commit -m "선수 단추는 나무 대신 첫 완납에 열린다(완납 선물, U-90)"
```

---

### Task 3: 부적 엔진

**Files:**
- Create: `data/talisman_lite.json`, `src/engine/talisman.ts`
- Modify (엔진):
  - `src/engine/types.ts`
  - `src/engine/game.ts:29`: `newFamily`
  - `src/engine/actions.ts`
  - `src/engine/futures.ts:296, 312-317, 325, 461-476`
  - `src/engine/futuresMath.ts:19`
  - `src/engine/selectors.ts:61-77`
  - `src/engine/stocks.ts:113-126`
  - `src/engine/stockFx.ts`: `stockDividends` 를 더한다.
  - `src/engine/settlement.ts:27-30`: `settlementShort`
  - `src/engine/skilltree.ts`: `winBonus`, `liqRefund`, `holdBuffer` 를 지운다.
  - `src/engine/tradeReplay.ts:19`: `TradeFinish.talisman`
- Modify (화면): `src/ui/proto/watch.ts:803-813`, `src/ui/proto/Juice.tsx:141-152`(청산선에서 버틴 순간의 글)
- Test: `tests/engine/talisman.test.ts`, `tests/engine/talisman_hooks.test.ts`

**Interfaces:**
- Consumes: `inAct2` (1번 작업).
- Produces:
```ts
// src/engine/types.ts
export type TalismanFx = 'wealth' | 'ward' | 'life' | 'comeback' | 'interest' | 'barn';
export type TalismanTier = 'silver' | 'blue' | 'purple';
export interface TalismanState { lv: Record<string, number>; draws: number; pity: number; tokens: number; free: number; rng: number }
export interface TalismanDraw { id: string; fx: TalismanFx; tier: TalismanTier; kind: 'paid' | 'big' | 'free';
  lvBefore: number; lvAfter: number; fxBefore: number; fxAfter: number; paid: number; bigEarned: boolean }
// FamilyState.talisman: TalismanState   newFamily 기본값 { lv: {}, draws: 0, pity: 0, tokens: 0, free: 0, rng: 0 }
// Position.free?: number                명줄부가 얹은 공짜 증거금. 거래 손익에 넣지 않고 닫을 때 따로 현금으로
// Res.talisman?: TalismanDraw
// Action: { type: 'talismanDraw' } | { type: 'talismanBig' } | { type: 'talismanFree' }
// src/engine/talisman.ts
export const talismanId = (fx: TalismanFx, tier: TalismanTier): string => `${fx}.${tier}`;
export function talismanIds(): string[];                                  // 18개. effects 순서 안에서 tiers 순서
export function tierFx(tier: TalismanTier, lv: number): number;            // cap × (1 − decay^lv)
export function talismanFx(g: Pick<GameState, 'family'>, fx: TalismanFx): number; // 세 장의 합
export function talismanFee(g: Pick<GameState, 'family'>): number;          // fee.base + fee.step × draws
export function drawTalisman(g: GameState, kind: 'paid' | 'big' | 'free'): Res;    // ok 면 res.talisman
export function wealthBonus(g: GameState, pnl: number): number;    // pnl > 0 ? floor(pnl × fx + 1e-9) : 0
export function comebackBonus(g: GameState, pnl: number): number;  // 같은 셈(comeback)
export function wardRefund(g: GameState, margin0: number): number; // floor(margin0 × fx + 1e-9). margin0 에는 물타기로 넣은 돈이 이미 들어 있다(addMargin 이 margin0 과 marginAdded 를 함께 올린다)
export function lifelineAmt(g: GameState, margin0: number): number;           // floor(margin0 × fx + 1e-9)
export function interestMul(g: GameState): number;                 // 1 − fx(interest)
export function barnExtra(g: GameState, dividends: number): number; // floor(dividends × fx(barn) + 1e-9)
// src/engine/stockFx.ts
export function stockDividends(run: RunState): number; // STOCKS 의 stockDivOf 합(수수료 환급 제외)
// src/engine/futuresMath.ts
export const freeBack: (p: Position, price: number, exitMul?: number) => number;
//   닫을 때 명줄부 돈(p.free) 가운데 남아 돌아오는 몫, 0 ~ p.free.
//   = floorS(max(0, p.margin + 손익 − 나올 때 수수료 − (p.buf ?? 0))) − closeBack(p, price, exitMul). 공짜 증거금까지 까먹은 판은 남은 만큼만 준다
// src/engine/tradeReplay.ts
// TradeFinish.talisman?: Partial<Record<'wealth' | 'ward' | 'life' | 'comeback', number>>
//   이 판이 닫히며 부적이 현금으로 준 돈. 0 인 효과는 넣지 않고, 하나도 없으면 칸을 만들지 않는다. 6번 작업의 결과 카드 한 줄이 읽는다
```

`data/talisman_lite.json` 의 숫자(화면 글은 6번 작업에서 `"ui"` 로 더한다):
```json
{ "_doc": "두꺼비 점집 부적(U-89, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 4.2~4.4절). 효과 = 장의 상한 × (1 − decay^레벨). 한 효과의 세 장을 합친 상한 5%",
  "decay": 0.85, "fee": { "base": 10000, "step": 1000 }, "pity": 10,
  "tiers": [ { "id": "silver", "cap": 0.01, "w": 70 }, { "id": "blue", "cap": 0.015, "w": 25 }, { "id": "purple", "cap": 0.025, "w": 5 } ],
  "effects": [ { "id": "wealth", "name": "재물부" }, { "id": "ward", "name": "액막이부" }, { "id": "life", "name": "명줄부" },
               { "id": "comeback", "name": "기사회생부" }, { "id": "interest", "name": "이자막이부" }, { "id": "barn", "name": "곳간부" } ] }
```

`drawTalisman` 의 차례. 시험만으로는 정해지지 않아 여기서 정한다.

1. 거절:
   - `!inAct2(g)` → `refuse('locked', '빚을 다 갚은 날 문을 엽니다.')`
   - `run.over` → `refuse('over', '오늘은 문을 닫았네.')`
   - paid 에서 `cash < talismanFee(g)` → `refuse('cash', '복채가 모자라네.')`
   - big 에서 `tokens < 1`, free 에서 `free < 1` → `refuse('none', '남은 것이 없네.')`
2. `t.rng === 0` 이면 씨앗을 심는다: `(g.run.seed * 2654435761) | 0`, 그것도 0 이면 1.
3. 등급: big 이면 purple. 아니면 `r = nextRandom(t) * 100` 을 누적 가중치(70, 95, 100)에 대어 고른다.
4. 효과: `effects[Math.floor(nextRandom(t) * 6)]`.
5. 돈과 세기:
   - paid: `cash −= fee`, `draws += 1`, `pity += 1`. `pity >= 10` 이면 `pity −= 10`, `tokens += 1`, `bigEarned = true`.
   - big: `tokens −= 1`.
   - free: `free −= 1`.
6. `lv[id] += 1`. 돌려줄 때 `fxBefore` 와 `fxAfter` 에는 장 하나가 아니라 그 효과 전체(`talismanFx`)를 담는다. 연출 글 「딴 돈 +0.4% → +0.5%」에 쓴다.

여섯 자리. 길잡이 판(`p.tut`)에는 모두 붙지 않는다.

| 효과 | 자리 | 하는 일 |
|---|---|---|
| 재물부 | `futures.ts:312-317` | `winBonus` 를 `wealthBonus(g, pnl)` 로 바꾼다. 배율 조건(옛 100배)은 없다. `lastBonus` 통계 이름은 그대로 둔다 |
| 액막이부 | `futures.ts:296` | `liqRefund` 를 `wardRefund(g, p.margin0)` 로 바꾼다. `p.margin0` 에 물타기 돈이 이미 들어 있으니 `marginAdded` 를 또 더하지 않는다 |
| 명줄부 | `futures.ts:461-476` `holdOnce` | 금액은 `lifelineAmt(g, p.margin0)`. `p.buf` 가 아니라 `p.free` 에 넣고 `p.margin += amt`. `closeBack`(`futuresMath.ts:19`)은 `(p.buf ?? 0) + (p.free ?? 0)` 를 뺀다. `finish` 는 강제 청산이 아니면 `freeBack(p, price, 같은 나올 때 수수료 배수)` 를 현금에 따로 더하고 `bump(run, 'lifeline', ...)`. 거래 기록의 손익과 수익률은 시세가 낸 그대로라 랭킹 검사가 맞다. 반 익절(`halfClose`)은 명줄부 돈을 남은 반쪽에 그대로 둔다: 떼어 내는 반쪽은 `free: 0`, `margin: (p.margin − (p.free ?? 0)) / 2` |
| 기사회생부 | `futures.ts:325` | `savePct !== undefined` 인 판에 `comebackBonus(g, pnl)` 를 현금으로, `bump(run, 'comebackBonus', ...)`. 재물부와 겹친다 |
| 이자막이부 | `selectors.ts` `interestDue` 끝 | 지금의 배수 `dm`(딜 × 대주주)에 `interestMul(g)` 를 곱해 한 번만 올림한다: `dm === 1 ? due : ceilS(due * dm) + 0`. 고정금리 몫(`fixedInterest`, `selectors.ts:80`)에도 `interestMul(g)` 를 곱한다. 금리 인상 소식의 숫자(`model.ts` `interestAfterHike`)가 실제 정산과 맞게 하기 위해서다 |
| 곳간부 | `stocks.ts` `stocksPay` | `got += barnExtra(g, stockDividends(run))`. 정산 예고도 같은 값을 쓴다: `settlementShort`(`settlement.ts:27-30`)의 들어올 돈과 `stockSummary(g).div`(`stocks.ts:469-472`)에 같은 몫을 더한다 |

닫힌 판의 기록. `finish` 가 `recentFinishes` 에 적는 기록에 `talisman` 을 넣는다: 재물부(`wealth`), 기사회생부(`comeback`), 액막이부(`ward`), 명줄부(`life`, 닫을 때 돌아온 몫)가 이 판에 준 돈이다. 화면은 6번 작업이 붙인다.

이벤트 기록 글. `futures.ts` `finish` 끝의 두 줄도 나무 이름을 버린다: `liq:refund` 는 「액막이부가 증거금 일부를 돌려줬다」, `bonus` 는 「재물부가 딴 돈에 얹었다」. 기사회생부 돈은 `bonus` 로 한 줄 더 적는다(「기사회생부가 딴 돈에 얹었다」).

- [ ] **Step 1: 셈과 뽑기 시험을 쓴다** (`tests/engine/talisman.test.ts`).
```ts
it('은 부적 레벨 1, 5, 10, 20 의 효과(4.3절)', () => {
  expect(tierFx('silver', 1)).toBeCloseTo(0.0015, 6); expect(tierFx('silver', 5)).toBeCloseTo(0.0055629, 6);
  expect(tierFx('silver', 10)).toBeCloseTo(0.0080313, 6); expect(tierFx('silver', 20)).toBeCloseTo(0.0096124, 6);
});
it('한 효과의 상한은 5%', ...);                // 세 장 모두 레벨 400 → talismanFx ≈ 0.05, 넘지 않는다
it('1막에서는 뽑지 못한다', ...);              // cash 1e6, talismanDraw → ok false, code 'locked', cash 그대로
it('복채는 1만에서 1,000씩 오르고 가문에 남는다', ...); // 2막 cash 1e6: fee 10_000 → 뽑기 → cash −10_000, fee 11_000. 파산하고 다음 생에도 fee 11_000, lv 그대로
it('열 번 내면 큰 부적 한 장, 큰 부적은 보라이고 복채와 세기에 안 든다', ...);
it('공짜 뽑기는 돈을 받지 않고 복채와 세기에 안 든다', ...);  // free 3 → 2, cash 와 draws 그대로
it('끝난 생에서는 못 뽑는다', ...);
it('빚이 있어도 뽑는다', ...);                // shark2 를 빌린 뒤 talismanDraw ok
it('거래 난수를 건드리지 않는다', ...);        // run.rng 를 적어 두고 20번 뽑은 뒤 같다
it('등급 확률(씨앗 고정, 공짜 1만 번)', ...);  // 보라 비율 0.04~0.06, 은 0.67~0.73
```

- [ ] **Step 2: 실패를 본다.** `npx vitest run tests/engine/talisman.test.ts`
  Expected: FAIL. `Cannot find module '../../src/engine/talisman'`.

- [ ] **Step 3: 만든다.** 데이터, 타입, `talisman.ts`, 세 행동(`actions.ts`), `newFamily` 기본값을 넣는다.
  - 옛 저장은 `fill` 이 기본값을 채운다(`save.ts:35-40`). 따로 옮기지 않는다.

- [ ] **Step 4: 통과를 본다.** `npx vitest run tests/engine/talisman.test.ts`
  Expected: PASS(10).

- [ ] **Step 5: 여섯 자리 시험을 쓴다** (`tests/engine/talisman_hooks.test.ts`).
  - 값을 움직여 판을 닫는 방식은 `tests/engine/u47.test.ts:53-153` 과 같다.
  - 레벨은 `g.family.talisman.lv[talismanId(fx, tier)]` 에 직접 넣는다.

```ts
it('재물부: 따고 닫은 판에 손익 × 효과, 거래 기록의 손익은 그대로', ...);
it('재물부는 진 판, 강제 청산, 길잡이 판에 없다', ...);
it('액막이부: 강제 청산 때 넣은 돈 × 효과', ...);
it('명줄부: 판마다 한 번 청산선에서 공짜 증거금, 닫을 때 갚지 않는다', ...); // 현금에는 들어오고 거래 기록 손익에는 없다
it('옛 p.buf 는 닫을 때 지금처럼 빠진다(명줄부 0)', ...);                 // Review Focus 3: p.buf 500 인 열린 판을 닫으면 back 이 500 적다
it('기사회생부: 기사회생 판에 손익 × 효과, 재물부와 겹친다', ...);
it('이자막이부: 이자 × (1 − 효과), 레벨 0 이면 지금 값과 같다', ...);
it('이자막이부는 고정금리 몫(fixedInterest)에도 같은 배수', ...);
it('곳간부: 배당 × (1 + 효과), 수수료 환급에는 붙지 않는다', ...);
it('곳간부 몫은 정산 예고와 증권 탭의 들어올 돈에도 같은 값', ...);  // settlementShort, stockSummary(g).div === 실제 stocksPay 가 넣은 돈
it('효과는 2막 판정과 상관없이 든다(3.5절)', ...);                        // LX01 없이 레벨만 → wealthBonus > 0
it('액막이부는 물타기로 넣은 돈을 두 번 세지 않는다', ...);              // 1만에 물타기 5천(LX01 필요) → 청산 환급 === floor(15_000 × fx)
it('명줄부 돈까지 까먹고 닫으면 남은 만큼만 돌아온다', ...);            // 10배 1만, 명줄부 뒤 옛 청산가를 지난 값에서 닫는다 → 현금에 들어온 돈 === 판에 남은 돈(< p.free)
it('반 익절한 판의 명줄부 돈은 남은 반쪽에 남는다', ...);              // p.free 가 있는 판을 반 익절 → 남은 판의 free 그대로, 반쪽 손익에 free 가 섞이지 않는다
it('닫힌 판의 기록에 부적이 준 돈이 적힌다', ...);                      // recentFinishes[market].talisman 이 실제 현금 증가와 같다. 부적이 없으면 칸이 없다
it('200배 기준 판: 여섯 효과를 다 채워도 평균은 손해다(3.4절)', () => { /* 아래 셈 */ });
```

200배 기준 판의 셈. 실패 검사는 이 판 하나로만 한다(설계 3.7절).
- 여섯 효과 18장을 모두 레벨 400 으로 둔다. `stats.freeTradesUsed = 10` 으로 수수료를 낸다.
- `m = 10_000`, `fee1 = m * 200 * paidFeeRate(g, 200)` (기대 200, 한쪽 0.01%. 오가며 400 = 넣은 돈의 4%).
- `d` = 엔진의 청산가 함수로 잰 청산까지의 값 거리(기대 0.004).
- A. 손절을 청산선 바로 앞에, 익절을 같은 거리에 둔 판:
  - `x = m * 200 * (d - 0.00005)`
  - 이긴 판 `W = x − 2*fee1 + wealthBonus(g, x − 2*fee1) + comebackBonus(g, x − 2*fee1)`
  - 진 판 `L = −x − 2*fee1`
  - `expect((W + L) / 2).toBeLessThan(0)`
- B. 두 배 아니면 청산:
  - 익절은 넣은 돈 +100%(값 거리 0.005)다.
  - 명줄부가 늘린 청산 거리 `d2 = d + lifelineAmt(g, m) / (m * 200)`
  - 이길 확률 `p = d2 / (0.005 + d2)` (기울지 않는 값의 도박꾼 파산 셈)
  - 이긴 판(상한으로 잡는다: 이긴 판마다 기사회생부와 명줄부 돈까지 받았다고 친다) `W = m − 2*fee1 + wealthBonus(g, m − 2*fee1) + comebackBonus(g, m − 2*fee1) + lifelineAmt(g, m)`
  - 청산 판 `Q = −m − fee1 + wardRefund(g, m)`
  - `expect(p * W + (1 − p) * Q).toBeLessThan(0)`

- [ ] **Step 6: 실패를 본다.** `npx vitest run tests/engine/talisman_hooks.test.ts`
  Expected: FAIL. 자리에 아직 나무 함수가 붙어 있다.

- [ ] **Step 7: 여섯 자리에 붙이고 명줄부 글을 고친다.**
  - `skilltree.ts` 의 세 함수와 그 import 를 지운다.
  - `watch.ts:803-813` 의 「돌려주세요」 줄은 갚지 않는 글로 바꾼다. 제안: 「명줄부가 붙잡았다. +{금액}」. 같은 순간의 다른 글(`watch.ts` 의 「오소리가 잡았다!」와 「한 번 버티기 +」, `Juice.tsx:152` 의 aria-label)에서도 오소리를 뺀다. 명줄부 돈은 오소리 돈이 아니다.
  - 이벤트 기록 글(`futures.ts:474`)도 바꾼다. 제안: `${이름} 청산 직전, 명줄부가 ${금액} 얹음`.

- [ ] **Step 8: 전체를 돌린다.** `npm test && npx tsc --noEmit`
  Expected: 모두 통과. 나무 B1, B3a, C2 의 숫자를 기대하던 옛 시험은 다음처럼 고친다:
  - `u47.test.ts:53-153` 은 명줄부와 재물부로 다시 쓴다.
  - `u40.test.ts:211` 과 `lite_tree_fit.test.ts:152-162` 는 액막이부 기록으로 바꾼다.
  - `fun_phase1.test.ts:178-210` 과 `trade_replay.test.ts:50` 은 명줄부로 바꾼다.

- [ ] **Step 9: 커밋한다.**
```bash
git add data/talisman_lite.json src/engine/talisman.ts src/engine/types.ts src/engine/game.ts src/engine/actions.ts \
  src/engine/futures.ts src/engine/futuresMath.ts src/engine/selectors.ts src/engine/stocks.ts src/engine/stockFx.ts \
  src/engine/skilltree.ts src/ui/proto/watch.ts tests/engine/talisman.test.ts tests/engine/talisman_hooks.test.ts <Step 8 에서 고친 시험 파일들>
git commit -m "두꺼비 점집 부적 엔진: 18장, 복채, 큰 부적, 여섯 효과(U-89)"
```

---

### Task 4: 랭킹 서버 코드와 기록(배포 없음)

**Files:**
- Modify (서버) `ranking/src/verify.ts`:
  - `:6`, `:95`: 나무 import 를 지우고 상수를 안으로 옮긴다.
  - `:28-36`: `LifeDetail.act2`
  - `:130-143`: `LIFE.act2Start`, 나무 주석 고치기
  - `:182`: 시작 값
- Modify (서버 시험): `ranking/tests/verify.test.ts`
- Modify (화면):
  - `src/ui/proto/rankingCore.ts:22, 70`
  - `src/ui/proto/ranking.ts:174, 186`
- Test: `tests/ui/ranking_act2.test.ts`

**Interfaces:**
- Consumes: `RunState.act2` (1번 작업).
- Produces:
```ts
// ranking/src/verify.ts
const C2_PREMIUM = 0.0001; // 옛 나무 C2 보험료. 나무는 없어졌지만 옛 기록의 수수료 상한에 남긴다(U-90)
LifeDetail.act2?: boolean;  // 2막에서 시작한 생(빚 0, 손에 10만에서 11만)
LIFE.act2Start = 110_000;
// checkLifeShape: d.act2 === true 인데 d.lifeNo < 2 이면 'act2' 로 거절한다(2막에서 시작한 생은 둘째 생부터다)
// start = d.act2 === true ? LIFE.act2Start : d.lite === true ? LIFE.liteStart : …(지금 그대로)
// src/ui/proto/rankingCore.ts
export function lifeDetail(lifeNo: number, settles: number, peak: number, trades: TradeDetail[], lite = false, act2 = false): LifeDetail;
// src/ui/proto/ranking.ts Life 에 act2?: boolean. newLife 에서 !!g.run.act2
```

- [ ] **Step 1: 서버 시험을 쓴다** (`ranking/tests/verify.test.ts`).
  - `it('첫 생은 2막에서 시작했다고 할 수 없다')`: `checkLifeShape({ lifeNo: 1, settles: 1, peak: 1, trades: [], lite: true, act2: true }, 1, now)` 가 `'act2'`.
  - `it('2막에서 시작한 생은 +11만에서 센다')`
    - 판 `{ lifeNo: 3, settles: 1, peak: 120_000, trades: [], lite: true, act2: true }`, 값 120,000 → `checkLifeAgainstCandles(...)` 가 null 이다. 상한은 110,000 + 18,000 이다.
    - 같은 판에서 `act2` 가 없으면 `tooHigh` 로 시작한다.

- [ ] **Step 2: 실패를 본다.** `npm --prefix ranking test`
  Expected: FAIL. `tooHigh(120000 > -272000)`.

- [ ] **Step 3: 만들고 통과를 본다.** `npm --prefix ranking test && npx tsc -p ranking`
  Expected: PASS. 타입 오류가 없다. `grep -n skilltree ranking/src/verify.ts` 가 비어 있다.

- [ ] **Step 4: 화면 쪽 시험을 쓴다** (`tests/ui/ranking_act2.test.ts`).
  - `lifeDetail(1, 1, 1, [], true, true)` 에 `act2: true` 가 있다.
  - `it('생 중간에 갚은 생')` (Review Focus 5): 1막으로 시작해 생 중간에 갚은 생을 `observe` 로 지켜본 뒤 보낸 기록이 `act2: false` 다.
  - 시험 방식은 지금의 랭킹 시험(`tests/ui/` 의 `ranking` 시험)과 같다.

- [ ] **Step 5: 실패를 보고, 만들고, 통과를 본다.** `npx vitest run tests/ui/ranking_act2.test.ts`
  Expected: 처음 FAIL, 고친 뒤 PASS. 이어서 `npm test` 전체가 통과해야 한다.

- [ ] **Step 6: 커밋한다.**
```bash
git add ranking/src/verify.ts ranking/tests/verify.test.ts src/ui/proto/rankingCore.ts src/ui/proto/ranking.ts tests/ui/ranking_act2.test.ts
git commit -m "랭킹: 2막에서 시작한 생은 11만에서 세고, 나무 상수를 서버 안으로(배포 전)"
```

---

### Task 5: 나무와 열매 걷어내기, 옛 저장

**Files:**
- Create: `src/engine/fees.ts`
- Delete:
  - `src/engine/skilltree.ts`, `data/skilltree.json`
  - `src/ui/proto/odds.ts`, `src/ui/proto/lite/Fruit.tsx`
  - `src/ui/proto/img/icons/fruit.webp`
- Modify: 아래 표 전부, 그리고 `src/engine/save.ts:73-74`, `src/ui/proto/protoSave.ts:47`, `docs/gdd/DECISIONS_LOG.md`
- Test: `tests/engine/tree_removed.test.ts`, 아래 시험 표

**Interfaces:**
- Consumes: `inAct2`, `kit.ts`, `talisman.ts`.
- Produces:
```ts
// src/engine/fees.ts (skilltree.ts 에서 옮긴다. 셈은 사정 카드 몫만 남는다)
export const TIER_FEE_STEP: number; export function tierFee(base: number, tier: number): number;
export function baseFeeRate(run: RunState): number; export function freeTradesUsed(run: RunState): number;
export function openingEvent(): OpeningEvent | null; export function feeEventLeft(run: RunState): number; export function spendFreeTrade(run: RunState): void;
export type FeeCtx = { market?: string };
export function feeRateRun(run: RunState, lev: number, ctx?: FeeCtx): number;     // traitFeeBase(run, baseFeeRate(run), lev, ctx?.market)
export function paidFeeRateRun(run: RunState, lev: number, ctx?: FeeCtx): number; // 같은 셈에 paidBaseFeeRate(해피아워, tierFee)
export function feeRate(g: GameState, lev: number, ctx?: FeeCtx): number; export function paidFeeRate(g: GameState, lev: number, ctx?: FeeCtx): number;
export function effectiveLevCapsRun(run: RunState): LevCapStep[]; export function effectiveLevCaps(g: GameState): LevCapStep[];
export function popBonusAt(): number[];                     // data/lite.json "popAt": [50, 100, 200, 300, 500, 1000]
export function popBonusRate(run: RunState): number;        // traitFx(run).popPlus ?? 0
export function popBonusAmt(run: RunState, margin0: number): number;
// src/engine/liteFruit.ts
export function legacyFruitEarned(raw: any, g: GameState): number; // 옛 저장의 받은 열매 합: raw.family.fruitEarned, 없으면 지금 migrateLiteFruit 의 셈(가지 몫 제외)
```

**옛 저장 옮기기.** `save.ts` 의 `migrateLitePayoff(g)` 바로 뒤에 둔다. 저장을 읽을 때마다 돌아도 결과가 같아야 한다.
1. `raw.family?.talisman === undefined` 일 때만 `g.family.talisman.free = legacyFruitEarned(raw, g)`.
   - `fill` 이 기본 `talisman` 을 채우므로 `g` 가 아니라 `raw` 를 본다.
   - 나무 레벨은 세지 않는다. `fruitEarned` 에 나무에 쓴 열매가 이미 들어 있어 두 번 센다.
2. 옛 칸을 지운다: `g.family` 의 `skill`, `skillPick`, `fruit`, `fruitEarned`, `gold`, 그리고 `g.run.skill`.
3. `protoSave.ts:47` 의 `LEGACY_SAVE_STUBS.family` 에 `fruit: 0` 을 넣는다. 옛 빌드로 돌아가도 열매를 다시 주지 않게 하기 위해서다.
4. 환생 단계 이름 `'tree'` 는 그대로 둔다. 바꾸면 저장된 단계를 옮겨야 한다. 주석만 고친다.
5. 가문에 LX01 이 없으면(`!inAct2(g)`) `g.run.dayLossLimit = null`, `g.run.marginCall = null` 로 지운다. 옛 나무(C3b, B2)로 걸어 둔 하루 한도와 전화가, 끌 단추 없이 그 생에 남지 않게 하기 위해서다(2단계 검토에서 넘어옴). LX01 이 있으면 그대로 둔다.
6. `futures.ts` `addMargin` 의 `if (!(inAct2(g) || called))` 는 `called` 가 이미 `inAct2(g)` 를 품으므로 `if (!inAct2(g))` 로 줄인다(2단계 검토에서 넘어옴).

**지울 곳과 바꿀 곳.** 2026-12-14 검토자 조사를 옮긴다. 줄 번호는 이 계획을 쓴 때의 것이다. 엔진 표의 파일은 `src/engine/` 아래, 화면 표의 파일은 따로 적지 않으면 `src/ui/proto/` 아래다(`LiteEnding.tsx`, `fruitText.ts`, `liteDev.ts` 는 `src/ui/proto/lite/`).

엔진

| 자리 | 바꿈 |
|---|---|
| `data.ts:6, 45-62, 75-76, 81` | `skilltreeJson`, `SkillNodeDef`, `skillMeta`, `skillNodes`, `skillById` 를 지운다 |
| `types.ts:183-186, 192-195, 204-205, 262-263` | `family.skill`, `skillPick`, `fruit`, `fruitEarned`, `gold`, `run.skill` 을 지운다 |
| `types.ts:441-452` | `LiteReward` 의 `fruit`, `gift`, `milestone.fruit` 를 지운다 |
| `types.ts:514-517` | `Res.lent`, `Res.writeOff` 를 지운다 |
| `game.ts:29, 58` | `newFamily` 와 `newRun` 의 나무와 열매 칸을 지운다 |
| `generation.ts:5, 46` | `applyBirth` 를 지운다 |
| `actions.ts:11, 28-29, 63-64` | `treeBuy`, `treePick` 을 지운다 |
| `futures.ts:46-50` | 나가는 수수료 배수: 사정 카드(0)만 남기고 그 밖은 1 |
| `futures.ts:96-97, 143, 146, 209` | `flip`, `allIn`, `addFeeMul` 꼬리를 지운다 |
| `futures.ts:270-276, 284` | `callTopUp`, `callLent` 를 지운다 |
| `futures.ts:483-497` | 고비 팝은 `fees.ts` 의 `popBonusRate` |
| `loans.ts:7, 102-106, 119-125` | C4 장부 정리를 지운다. `clearCost`(`:129`)는 원금 그대로 |
| `liteFruit.ts:6, 8, 13, 15-17, 25-29, 36, 52-66, 76-84, 88-89, 93-95` | 열매, 가지(`giftOf`, `GIFT_PAIRS`, `giveNode`, `addFruit`), 「, 열매 +n」 글을 지운다. `MILESTONES`, `SPECIALS`, `SAVINGS`, `recordLiteReward`, 영수증, 저축 도장은 남긴다 |
| `liteFruit.ts:170-189` | `migrateLiteFruit` 를 `legacyFruitEarned` 로 바꾼다 |
| `endings.ts:11`, `inbox.ts:13`, `events.ts:5` | import 를 `fees.ts` 나 `liteFruit.ts` 로 바꾼다 |
| `stats.ts:7`, `dealFx.ts:2`, `inbox.ts:5`, `types.ts:270`, `liteTraits.ts:4, 33, 86, 90` | 주석만 고친다 |

화면

| 자리 | 바꿈 |
|---|---|
| `Trade.tsx:357`, `src/ui/vm/trade.ts:82` | 수수료 셈에서 `exitFeeMul` 과 `addFeeMul` 을 지운다 |
| `Trade.tsx:480` | `flip: true` 인자를 지운다(단추는 2번 작업 그대로) |
| `watch.ts:318` | `exitFeeMul` 을 지우고 `exitFree` 는 둔다 |
| `watch.ts:789` | `r.lent` 글을 지운다 |
| `Juice.tsx:19, 111-113` | 고비 팝 둘째 줄은 `popBonusRate` 가 0 보다 클 때만 |
| `ProtoApp.tsx:183` | 시험용 `fruit`, `skill`, `runSkill` 을 지운다 |
| `Ending.tsx:7, 10-11, 16-19, 47-58, 66-182` | 열매 줄과 `SkillTree` 를 지운다. 「도감 n / 40, 다음 보상」 한 줄, 지난 생 기록, 전광판, 시작 단추를 남긴다 |
| `dev.ts:14, 88` | `applyBirth` 를 지운다 |
| `LiteEnding.tsx:7-8, 13, 15, 40, 48, 62, 70, 107-112, 117` | 열매 수, 가지 글, 「열매는 처음 볼 때만」을 지운다. 이정표 이름과 글은 남긴다 |
| `fruitText.ts:3, 5-10, 26-37, 43-57` | `giftText`, `nextDetail`, `rebirthFruit`, `liteClue` 를 지운다. `milestoneShort`, `nextText`, `seenOf` 는 남긴다 |
| `icons.tsx:14, 16` | 열매 아이콘을 지운다 |
| `text.ts:40` | 「열매 한 알은 나무에.」를 지운다. 첫 줄은 「완납 영수증을 받았다.」 |
| `loanActs.ts:97`, `liteDev.ts:200`, `uiStore.ts:18`, `RankingBoard.tsx:288` | 장부 정리 글, `pfruit`, `'tree'` 겹화면, 죽은 `pdev === 'tree'` 를 지운다 |
| CSS(`proto.css` 약 34곳, `liteEnding.css` 약 19곳, `trade.css` 약 6곳, `liteType.css` 약 2곳) | 지운 화면의 나무, 열매, 가지, 버티기 규칙을 지운다 |

데이터

| 자리 | 바꿈 |
|---|---|
| `data/endings_lite.json:6, 7, 9-13` | `perNew` 와 도감 보상의 `fruit` 를 지우고 `_doc` 을 고친다 |
| `data/endings_lite.json:27, 31, 38, 40, 48, 55-58, 60` | `gift` 를 지운다 |
| `data/traits_lite.json:37, 50` | `_doc` 의 나무 말을 고친다 |
| `data/lite.json` | `"popAt": [50, 100, 200, 300, 500, 1000]` 를 더한다 |

**시험 표.** 2번과 3번 작업에서 이미 고친 줄은 건너뛴다.

| 파일 | 할 일 |
|---|---|
| `engine/skilltree.test.ts` | `engine/fees_kit.test.ts` 로 다시 쓴다. 배율 상한(`:269-292`), 물타기와 전화(`:405-483`, 문은 LX01), 하루 한도(`:485-528`), `marginCall` 과 `dayLossLimit` 저장(`:530-564`)만 남긴다 |
| `engine/u39.test.ts` | `:24-143` 과 import `:4-5` 를 지우고 `:145-193` 은 남긴다 |
| `engine/u40.test.ts` | `trader()`(`:14-18`)는 나무 없이 둔다. 반 익절(`:158`)은 LX01 로 연다 |
| `engine/u42.test.ts` | `:38-50` 을 지운다 |
| `engine/u50.test.ts` | 고비 팝은 사정 카드 몫만 본다. 따라오는 손절은 LX01 로 연다 |
| `engine/u51.test.ts` | 반 익절은 LX01 로 연다 |
| `engine/lite_tree_fit.test.ts` | `:23-150` 을 지운다(`:152-162` 는 3번 작업에서 고침) |
| `engine/trade_replay.test.ts` | `opened(skill)` 대신 LX01 을 쓴다. C1(`:38`)은 완납 선물로 연다 |
| `engine/lite_review3.test.ts:213, 240` | A1 을 켜던 준비를 LX01 로 바꾼다 |
| `engine/lite_traits.test.ts` | `:275-285` 는 popPlus 만 본다. `:335` 는 LX01 로 연다. `:377, 411` 은 배수 1 |
| `engine/liteFruit.test.ts` | `:33-105` 를 지운다. `:107-161` 은 열매 없이 다시 쓴다. `:163-191` 은 `legacyFruitEarned` 와 `talisman.free` 로 다시 쓴다. `:193-211` 은 남긴다 |
| `engine/litePayoff.test.ts` | 열매 기대(`:19-26, 44, 72, 92-113, 130`)를 지우고 `inAct2` 가 참인지 본다 |
| `engine/lite_deals`, `lite_events`, `lite_leadroom`, `ui/proto_u56.test.ts:4` | import 만 바꾼다 |
| `engine/talisman_hooks.test.ts` (3번 작업) | `paidFeeRate` import 를 `fees.ts` 로 바꾼다 |
| `data/schema.test.ts:11` | `skilltree.json` 대신 `talisman_lite.json` 이 있는지 본다 |
| `ui/lite_dev_scenes.test.ts:38-43` | 환생 장면에서 열매를 보지 않는다 |
| `ui/fun_phase1.test.tsx` | `:180-188` 은 LX01 로 연다. `:317-327` 은 지운다 |
| `ui/proto_u42.test.ts` | `:8, 29-55` 를 지운다 |
| `ui/lite_inbox.test.tsx:558-566` | 뒤집기 단추는 LX01 로 연다 |
| `ui/lite_traits.test.tsx` | `:326-350` 은 LX01 로 연다. `:240` 은 배수 1 |
| `ui/lite_tree_fit.test.ts` | `:22-29` 는 `[120]`, 완납 뒤 `[120, 30]`. `:31-49` 는 지운다 |
| `ui/lite_payoff_scene.test.tsx:38, 90` | 열매 줄 대신 「완납 영수증을 받았다.」 |
| `engine/ac_n_save.test.ts:28`, `ui/proto.test.ts:27` | 단계 `'tree'` 그대로 둔다 |

- [ ] **Step 1: 시험을 쓴다** (`tests/engine/tree_removed.test.ts`).
```ts
it('옛 나무 레벨이 남은 저장을 읽어도 수수료는 기본값', ...);
  // migrate(family.skill {A1: 5, A4: 3}, run.skill 같음, freeTradesUsed 10) → feeRate(g, 200) === 0.0001
it('옛 저장의 받은 열매는 공짜 뽑기로', ...);
  // fruitEarned 7, fruit 2, skill {...} → talisman.free 7. family 에 skill, skillPick, fruit, fruitEarned, gold 가 없고 run 에 skill 이 없다
it('열매 수가 없던 옛 저장은 지금의 열매 셈을 거친 값', ...);
  // liteFruit.test.ts:163-191 의 저장과 기대 합계를 그대로 free 로
it('talisman 이 이미 있는 저장은 다시 옮기지 않는다', ...);
  // raw.family.talisman.free 2, fruitEarned 7 → free 2
it('tree 단계에 멈춘 옛 저장도 다음 생으로 간다', ...);  // Review Focus 2
  // estate { step: 'tree', chosen: 'renounce' }, pendingEnding.lite.reward 에 fruit 와 gift
  // → nextGeneration ok, liteNewLife 뒤 막이 맞다(LX01 있으면 빚 0)
it('엔딩 보상에 열매와 가지가 없다', ...);  // recordLiteReward 결과에 fruit, gift 키가 없다
it('완납 전 가문의 옛 저장에 남은 하루 한도와 전화는 지운다', ...);
  // LX01 없음, run.dayLossLimit 50_000, run.marginCall { market: 'FLY', tick: 1 } → migrate 뒤 둘 다 null
  // LX01 있음, 같은 값 → 그대로 남는다
```

- [ ] **Step 2: 실패를 본다.** `npx vitest run tests/engine/tree_removed.test.ts`
  Expected: FAIL. 할인된 수수료, free 0, 남은 키.

- [ ] **Step 3: `fees.ts` 를 만든다.** `skilltree.ts` 의 남길 함수를 옮기고, import 하던 곳을 모두 `fees.ts`, `kit.ts`, `talisman.ts` 로 바꾼다. 그다음 `skilltree.ts` 와 `data/skilltree.json` 을 지운다. `fees.ts` 는 `data/lite.json` 을 직접 읽는다(`lite.ts` 를 가져오면 돌림 가져오기가 된다).

- [ ] **Step 4: 위 엔진 표와 데이터 표를 고친다.** 저장 옮기기도 넣는다.

- [ ] **Step 5: 위 화면 표와 CSS 를 고친다.** 지운 파일도 지운다.

- [ ] **Step 6: 시험 표대로 옛 시험을 고친다.**

- [ ] **Step 7: 전체를 돌린다.**
```bash
npm test && npx tsc --noEmit && npm --prefix ranking test && npx tsc -p ranking && npm run build
grep -rn "skilltree\|fruitEarned\|FruitIcon\|treeBuy\|applyBirth\|giveNode" src ranking/src data tests
```
  Expected:
  - 모두 통과한다.
  - grep 은 `save.ts` 의 옮기기, `liteFruit.ts` 의 `legacyFruitEarned`, `tree_removed.test.ts`, 주석만 나온다.

- [ ] **Step 8: 화면을 눈으로 본다.**
  - 빌드를 미리보기 5291 로 띄운다.
  - 390×844 로 환생 화면, 엔딩 카드, 거래 화면(완납 전과 뒤)을 찍는다. 찍는 도구는 `playwright-core` 1.60.0 을 스크래치 폴더에 깐 것을 쓴다.
  - 열매와 나무가 없고 깨진 자리가 없는지 본다.
  - 서버를 끈다.

- [ ] **Step 9: 결정 기록을 쓴다.** `docs/gdd/DECISIONS_LOG.md` 에 U-90(나무 걷어내기)을 쓴다. 설계 3.6절과 4.8절의 사용자 말과 날짜를 옮긴다.

- [ ] **Step 10: 커밋한다.** 지운 파일은 `git rm` 으로, 바꾼 파일은 이름으로 넣는다.
```bash
git rm src/engine/skilltree.ts data/skilltree.json src/ui/proto/odds.ts src/ui/proto/lite/Fruit.tsx src/ui/proto/img/icons/fruit.webp
git add src/engine/fees.ts <표의 파일들> <시험 표의 파일들> tests/engine/tree_removed.test.ts docs/gdd/DECISIONS_LOG.md
git commit -m "환생 나무와 열매를 걷어내고, 옛 열매는 점집 공짜 뽑기로(U-90)"
```

---

### Task 6: 점집 화면(그림 넣기 포함)

**Files:**
- Create (그림 변환): `docs/art/v6/shop/mkweb_shop.py`. 원본 폴더와 저장소 경로를 인자로 받는다. `docs/art/v5/mkweb_art.py` 의 `cut` 과 `full` 방식을 따른다.
- Create (그림):
  - `src/ui/proto/img/v6/shop/b_toad.webp` (높이 420)
  - `p_shop.webp` (너비 780)
  - `t_back.webp`
  - `t_wealth.webp`, `t_ward.webp`, `t_life.webp`, `t_comeback.webp`, `t_interest.webp`, `t_barn.webp` (높이 160)
- Create (화면): `src/ui/proto/lite/TalismanShop.tsx`, `src/ui/proto/lite/talismanShop.css`
- Modify:
  - `src/ui/proto/sprites.ts:4, 28-32, 68`
  - `src/ui/proto/protoStore.ts:21`: `Who` 에 `'toad'`
  - `src/ui/proto/lite/LiteLoan.tsx:127`: `.ll-list` 뒤
  - `data/talisman_lite.json`: `"ui"`
  - `src/ui/proto/Trade.tsx:204, 392-393, 685` 와 `src/ui/proto/lite/LitePosition.tsx:29-38, 103`: 결과 카드의 부적 돈 한 줄
- Test: `tests/ui/talisman_shop.test.tsx`, `tests/ui/talisman_paid.test.tsx`

그림 원본
- 원본은 git 에 없다. 본 작업 트리의 `docs/art/v6/shop/raw/` 에서 읽는다.
  - 두꺼비 반신: `b_toad.png`
  - 부적 앞면 여섯 장: `talisman_fronts.png`. 2×3 판이고 차례는 재물, 액막이, 명줄, 기사회생, 이자막이, 곳간이다.
  - 부적 뒷면: `talisman_back.png`
  - 점집 안: `shop_den.png`
- 앞면 판은 `sprite-gen slice-sheet --chroma-key none --alpha-floor 64 --fit contain` 으로 자른다.
- 원본 PNG 는 커밋하지 않는다(지금 저장소의 다른 원본과 같다).
- 등급 테두리(은, 파랑, 보라)는 그림 없이 CSS 로 그린다.

화면 글(`"ui"`, 제안). 만드는 사람이 다듬되, 세계 안의 말로 짧게 둔다.
```json
"ui": { "title": "두꺼비 점집", "closed": "빚을 다 갚은 날 문을 엽니다.", "greet": "빚 없는 넋이 왔구나.",
  "fee": "복채", "pity": "큰 부적까지 {n}번", "draw": "부적 받기", "free": "공짜로 받기 ({n})", "big": "큰 부적 {n}", "short": "복채가 모자라네.",
  "line": { "wealth": "딴 돈 +", "ward": "청산 때 돌려받기 +", "life": "청산선에서 한 숨 +", "comeback": "기사회생 축하금 +", "interest": "이자 −", "barn": "배당 +" } }
```
- 퍼센트는 `(x * 100).toFixed(x < 0.01 ? 2 : 1) + '%'` 로 쓴다.
- 결과 카드는 「{name} Lv.{n}」 아래에 「{line}{전} → {후}」.

연출. 엔진은 누르는 순간 이미 결과를 정했다.
- 0~300ms 어두워짐, 300~1500ms 섞기, 1500~2300ms 한 장이 제 칸으로 날아감, 2300~2900ms 번쩍이며 뒤집힘, 2900ms 부터 결과 카드.
- 2900ms 전에 아무 데나 누르면 결과 카드로 건너뛴다.
- 결과 카드에서 누르면 닫힌다. 그 칸의 숫자가 600ms 동안 올라간다.
- 연출이 열려 있는 동안 받기 단추는 잠긴다.

마을 칸과 점집 화면
- 1막: 마을 칸은 닫힌 문과 「빚을 다 갚은 날 문을 엽니다.」 한 줄이다.
- 2막: 두꺼비 얼굴, 「두꺼비 점집」, 열기 단추가 보인다.
- 부적이 아직 하나도 없는 가문이 점집을 열면 두꺼비 컷인 「빚 없는 넋이 왔구나.」를 띄운다. 한 생에 한 번만 띄운다(`seen.toadGreet`). 첫 부적을 받은 뒤로는 띄우지 않는다.
- 점집 화면은 위에 `p_shop`, 아래에 18칸이다. 은, 파랑, 보라 세 줄이고 줄마다 여섯 효과다. 안 뽑은 칸은 「?」, 뽑은 칸은 그림과 「Lv.n」.
- 공짜 뽑기가 남아 있으면 「부적 받기」 자리에 「공짜로 받기 (n)」을 먼저 보인다.

부적 돈 한 줄(결과 카드). 부적이 준 돈이 눈에 보여야 산 보람이 있다.
- 닫힌 판의 결과 카드(`LitePosition`)에 부적이 그 판에 준 돈을 한 줄로 보인다. 엔진이 적어 둔 `recentFinishes[market].talisman`(3번 작업)을 읽는다.
- 길은 기사회생 줄(`savePct`)과 같다: `Trade.tsx` 의 `Result` 에 담아 `LitePosition` 에 넘긴다.
- 글: 돈을 준 부적의 이름을 쉼표로 잇고 합친 돈을 붙인다. 예: 「재물부 +120」, 「재물부, 기사회생부 +240」, 「액막이부 +500」. 이름은 `talisman_lite.json` 의 `effects[].name`, 차례도 `effects` 순서다.
- 부적이 준 돈이 없으면 줄이 없다. 길잡이 판에는 없다(엔진이 적지 않는다).
- data 속성: `data-talisman-paid={합계}`.

**Interfaces:**
- Consumes: `drawTalisman` 행동, `talismanFx`, `talismanFee`, `talismanIds`, `TalismanDraw`, `inAct2`.
- Consumes: `TradeFinish.talisman` (3번 작업).
- Produces:
```ts
export function TalismanShop({ onClose }: { onClose: () => void }): JSX.Element; // 점집 화면
export function ShopCard(): JSX.Element;                                       // 마을 칸
// data 속성: data-shop-card, data-shop-closed, data-talisman-cell={id}, data-talisman-lv, data-talisman-draw, data-talisman-free, data-talisman-big, data-talisman-reveal
```

- [ ] **Step 1: 그림을 만든다.**
  - `python3 docs/art/v6/shop/mkweb_shop.py /Users/house_of_4k2b/orca/projects/future-clicker/docs/art/v6/shop/raw .` 를 돌린다.
  - 앞면은 slice-sheet 로 자른 뒤 줄인다.
  - Expected: webp 9장이 생긴다. 스크립트가 크기와 KB 를 찍는다. 합계 300KB 아래.

- [ ] **Step 2: 화면 시험을 쓴다** (`tests/ui/talisman_shop.test.tsx`).
```ts
it('1막 마을 탭: 점집은 닫힌 문과 한 줄', ...);                 // '빚을 다 갚은 날 문을 엽니다.', [data-talisman-draw] 없음
it('2막: 부적 18칸이 모두 ?, 복채 10,000', ...);
it('공짜 뽑기가 있으면 그 단추가 먼저', ...);                   // talisman.free 3 → '공짜로 받기 (3)'
it('받기를 누르면 연출 뒤 결과 카드, 누르면 닫히고 칸이 Lv.1', ...); // 가짜 시계 3000ms
it('연출 중 두 번 눌러도 한 번만 뽑힌다', ...);                  // Review Focus 4: draws 1, cash −10_000 한 번
it('돈이 모자라면 단추가 잠기고 두꺼비 한 줄', ...);              // '복채가 모자라네.'
it('화면에 확률과 메타 말이 없다', ...);                         // textContent 에 '확률', '2막' 이 없다
```

결과 카드 시험(`tests/ui/talisman_paid.test.tsx`).
```ts
it('딴 판의 결과 카드에 부적이 준 돈 한 줄', ...);   // 재물부 레벨을 넣고 따고 닫는다 → [data-talisman-paid] 의 글이 '재물부 +N', N === 현금에 더 들어온 돈
it('두 부적이 함께 주면 이름을 쉼표로 잇고 합친다', ...); // LitePosition 에 { wealth: 120, comeback: 120 } → '재물부, 기사회생부 +240'
it('부적이 준 돈이 없으면 그 줄이 없다', ...);
```

- [ ] **Step 3: 실패를 본다.** `npx vitest run tests/ui/talisman_shop.test.tsx tests/ui/talisman_paid.test.tsx`
  Expected: FAIL. `TalismanShop` 이 없고, 결과 카드에 부적 줄이 없다.

- [ ] **Step 4: 만든다.**
  - 스프라이트 등록: `toad` 반신, `shop`, `t_back`, `t_<fx>`. 반신 표(`BUST_OF`)에 `toad` 를 넣는다.
  - `Who` 에 `'toad'` 를 넣는다.
  - `ShopCard`, `TalismanShop`, CSS 를 만든다.
  - 결과 카드의 부적 돈 한 줄을 붙인다.

- [ ] **Step 5: 통과를 본다.** `npx vitest run tests/ui/talisman_shop.test.tsx tests/ui/talisman_paid.test.tsx && npm test && npx tsc --noEmit`
  Expected: 모두 PASS.

- [ ] **Step 6: 화면을 찍어 사용자에게 보낸다.**
  - 빌드를 5291 로 띄우고 390×844 로 찍는다: 1막 마을 탭, 2막 마을 탭, 점집 화면, 연출의 섞기, 번쩍, 결과 카드, 그리고 부적 돈 한 줄이 붙은 거래 결과 카드.
  - 한 장으로 붙여 SendUserFile 로 보내고 서버를 끈다.
  - 사용자가 고칠 곳을 말하면 이 작업 안에서 고친다.

- [ ] **Step 7: 커밋한다.**
```bash
git add docs/art/v6/shop/mkweb_shop.py src/ui/proto/img/v6/shop/*.webp src/ui/proto/sprites.ts src/ui/proto/protoStore.ts \
  src/ui/proto/lite/TalismanShop.tsx src/ui/proto/lite/talismanShop.css src/ui/proto/lite/LiteLoan.tsx data/talisman_lite.json tests/ui/talisman_shop.test.tsx \
  src/ui/proto/Trade.tsx src/ui/proto/lite/LitePosition.tsx tests/ui/talisman_paid.test.tsx
git commit -m "마을에 두꺼비 점집: 부적 18칸, 받기 연출(U-89)"
```

---

### Task 7: 두꺼비 표정과 점집 소리

**Files:**
- Create (그림):
  - 프롬프트: `docs/art/v6/shop/prompts/b_toad_happy.txt`, `b_toad_sigh.txt`
  - 웹 그림: `src/ui/proto/img/v6/shop/b_toad_happy.webp`, `b_toad_sigh.webp`
- Modify (소리 목록): `scripts/audio/sfx_jobs.json`
- Create (소리): `src/ui/proto/audio/talisman_*.mp3`. 목록(`manifest.json`)과 출처(`CREDITS.md`)도 갱신된다.
- Modify (화면): `src/ui/proto/sprites.ts`, `src/ui/proto/lite/TalismanShop.tsx`
- Test: `tests/ui/talisman_sound.test.ts`

**Interfaces:**
- Consumes: `TalismanShop` 의 연출 단계(6번 작업).
- Produces: 소리 id 네 개. 화면이 단계마다 `play(id)` 로 낸다.
  - `talisman_shuffle`: 섞기 시작
  - `talisman_fly`: 날아감
  - `talisman_flash`: 번쩍
  - `talisman_reveal`: 결과 카드

- [ ] **Step 1: 표정 두 장을 만든다.**
  - 명령: `sprite-gen gen --provider codex --prompt-file docs/art/v6/shop/prompts/b_toad_happy.txt --ref <raw>/b_toad.png --transparent --out <raw>/b_toad_happy.png --report <raw>/b_toad_happy.json`. sigh 도 같다.
  - 프롬프트는 v5 그림 말투를 쓴다: "clean dark warm-grey slightly hand-drawn outline, flat muted colours with one soft shade, faint paper grain, tiny dot eyes, minimal markings, chunky rounded shapes". 같은 두꺼비 A, 같은 옷, 표정만 다르게(happy: 눈을 가늘게 뜨고 웃음, sigh: 부채로 입을 가리고 한숨).
  - exit 75 이면 sprite-gen 스킬의 물음을 사용자에게 그대로 묻는다.
  - 사용자에게 보여 고른 뒤 webp 로 만든다.
- [ ] **Step 2: 소리 시험을 쓴다** (`tests/ui/talisman_sound.test.ts`).
  - `manifest` 에 네 id 가 있다.
  - 뽑기 한 번에 `play` 가 네 id 를 이 차례로 부른다(`vi.spyOn` 으로 본다).
  - 건너뛰면 `talisman_reveal` 만 한 번 더 부른다.
- [ ] **Step 3: 실패를 본다.** `npx vitest run tests/ui/talisman_sound.test.ts`
  Expected: FAIL. manifest 에 id 가 없다.
- [ ] **Step 4: 소리 일을 `sfx_jobs.json` 에 넣는다.**

  | id | 길이 | 프롬프트 |
  |---|---|---|
  | `talisman_shuffle` | 1.2초 | soft paper talisman cards shuffling on a wooden table, cozy |
  | `talisman_fly` | 0.5초 | light paper whoosh |
  | `talisman_flash` | 0.6초 | soft magical shimmer sparkle |
  | `talisman_reveal` | 1.0초 | small temple bell chime, warm, gentle |

- [ ] **Step 5: 소리를 만든다.**
  - 먼저 `node scripts/audio/gen_eleven.mjs --dry --only talisman_shuffle,talisman_fly,talisman_flash,talisman_reveal` 로 쓸 양을 본다. 그 수를 보고서에 적는다.
  - 그다음 `--dry` 없이 돌린다. 키는 `~/.config/elevenlabs/key` 에서만 읽고, 출력하지 않는다.
  - 다듬기와 −16 LUFS 맞추기는 스크립트가 한다.
- [ ] **Step 6: 화면에 잇는다.**
  - 연출 단계마다 `play` 를 부른다.
  - 보라가 나오면 `b_toad_happy` 컷인 한 줄을 띄운다. 제안: 「허허, 좋은 걸 받았네.」
  - 복채가 모자라 거절될 때는 `b_toad_sigh` 를 쓴다.
- [ ] **Step 7: 통과를 본다.** `npm test && npx tsc --noEmit`
  Expected: 모두 PASS.
- [ ] **Step 8: 커밋한다.**
```bash
git add docs/art/v6/shop/prompts/b_toad_happy.txt docs/art/v6/shop/prompts/b_toad_sigh.txt src/ui/proto/img/v6/shop/b_toad_happy.webp src/ui/proto/img/v6/shop/b_toad_sigh.webp \
  scripts/audio/sfx_jobs.json src/ui/proto/audio/manifest.json src/ui/proto/audio/CREDITS.md src/ui/proto/audio/talisman_*.mp3 \
  src/ui/proto/sprites.ts src/ui/proto/lite/TalismanShop.tsx tests/ui/talisman_sound.test.ts
git commit -m "두꺼비 표정 둘과 점집 소리 넷"
```

---

## 이 계획에서 내가 정한 것

설계가 만드는 사람에게 맡긴 것을 이렇게 정했다. 사용자가 고칠 수 있다.

1. **차례.** 부적 엔진을 나무 지우기 앞에 둔다(위 「차례」).
2. **명줄부.** 공짜 증거금은 거래 기록의 손익에 넣지 않고, 닫을 때 따로 현금으로 준다. 재물부와 같은 방식이라 랭킹 서버의 거래 검사가 그대로 맞다.
3. **재물부.** 배율과 상관없이 붙는다. 옛 축하금의 「100배 이상」 조건은 금박 인증서(완납 선물)에만 남는다.
4. **랭킹.** 2막에서 시작한 생은 `run.act2` 로 표시하고, 서버는 +11만에서 센다. 생 중간에 갚은 생은 −29만 그대로다.
   - 명줄부와 곳간부의 돈은 라이트 생의 정산당 여유(17,000 + 1,000) 안에 든다. 그래서 서버 상한은 고치지 않는다.
5. **저장 호환.**
   - 환생 단계 이름 `'tree'` 는 그대로 둔다.
   - 옛 열매는 `fruitEarned` 만 공짜 뽑기로 바꾼다. 나무 레벨까지 세면 같은 열매를 두 번 센다.
6. **따라오는 손절 끄기.** 새 단추를 만들지 않는다. 손절 칸을 비우면(없음) 따라오는 손절도 걸리지 않는다. 지금 셈이 `sl === null` 이면 아무것도 하지 않는 것을 그대로 쓴다(설계 4.8절의 「끌 수 있다」).
7. **2막 새 생의 아침.** 추심원 컷 대신 「다시, 어느 날」 카드와 까마귀 문자 한 줄이다.
8. **부적 테두리.** 등급 테두리는 그림 없이 CSS 로 그린다.
9. **계획의 자리.** 설계 문서 옆(`docs/design/`)에 둔다. 이 저장소의 문서 자리를 따른 것이다.
10. **2막의 돈줄.** 2막에서는 캐피탈과 까마귀가 모두 마을 탭에 보인다. 소개 문자를 받지 않았어도 그렇다. 까마귀만 열리고 캐피탈이 가려진 사다리는 어색하기 때문이다.
11. **부적 돈과 예고.** 이자막이부와 곳간부의 몫은 정산 예고, 증권 탭, 금리 인상 소식의 숫자에도 같은 값으로 넣는다. 화면의 숫자가 실제 정산과 어긋나지 않게 하기 위해서다.
12. **랭킹의 2막 표시.** 첫 생이 2막에서 시작했다고 보낸 기록은 서버가 거절한다.
13. **부적 돈 한 줄.** 부적이 준 돈은 닫힌 판의 결과 카드에 한 줄로 보인다(예: 「재물부 +120」). 설계에는 명줄부의 순간만 화면에 있었는데, 돈이 들어온 것이 안 보이면 부적을 산 보람이 없다. 엔진 기록은 3번, 화면은 6번 작업이 만든다(2026-12-15, 실행 중에 정함).
14. **액막이부의 셈.** 액막이부는 넣은 돈(물타기 포함) × 효과다. 처음 계획의 `(margin0 + added)` 는 물타기 돈을 두 번 셌다. 엔진의 `margin0` 에 물타기 돈이 이미 들어 있다(2026-12-15).
15. **명줄부 돈의 정산.** 명줄부 돈은 닫을 때 남은 만큼만 돌아온다. 낮은 배율에서는 공짜 증거금까지 까먹고도 청산되지 않는 구간이 있어, 그대로 다 주면 없던 돈이 생긴다. 반 익절은 명줄부 돈을 남은 반쪽에 둔다(2026-12-15).
