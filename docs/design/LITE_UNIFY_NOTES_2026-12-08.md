# 라이트 통일 작업 기록 (2026-12-08)

지시: 「라이트로 통일 본편은 다 삭제」 (2026-12-08). 결정 기록은 `docs/gdd/DECISIONS_LOG.md` U-75.

이 문서는 무엇을 지웠고 무엇을 남겼는지, 그 사이에 내린 판단을 적는다. 작업이 끝날 때까지 계속 고친다.

## 원칙

- 라이트의 동작은 바꾸지 않는다. 지우는 것은 라이트에서 닿지 않는 코드, 시험, 자료뿐이다.
- 문서(`docs/`)와 그림 파일은 지우지 않는다. 안 쓰는 그림은 목록만 적는다.
- 랭킹 서버(`ranking/`)는 건드리지 않고 배포하지 않는다.
- 다른 세션이 같은 폴더에서 재미 확장 3, 4, 5단계를 만들고 있다. 그래서 삭제는 따로 떠 둔 작업 사본에서 하고, 거기서 검사를 다 통과한 묶음만 공유 폴더에 넣는다. 넣기 직전에 그 세션이 바꾼 것을 세 갈래 병합으로 끌어오고, 넣기 전후로 그 세션에 파일 목록을 알린다.
- 단계마다 숨은 안전 사본을 둔다(`refs/snapshots/fun/*`, 가지와 색인은 건드리지 않는다).
- 묶음을 넣기 전에 접기 전 빌드와 접은 뒤 빌드를 실제 브라우저에서 나란히 돌려 화면이 같은지 본다(아래 「검증」).

## 1단계: 옛 메인 게임과 디버그 화면 (끝)

주소 `?proto=0` 으로 열던 옛 메인 게임과 `?debug=1` 디버그 화면.

지운 것
- `src/ui/Game.tsx`, `src/DebugApp.tsx`, `src/NetBadge.tsx`, `src/ui/assets.ts`, `src/ui/styles.css`
- `src/ui/common/`, `src/ui/overlays/`, `src/ui/trade/`, `src/ui/village/`
- `src/ui/vm/village.ts`, `src/ui/vm/records.ts`
- 시험: `tests/ui/m7_village.test.ts`, `tests/ui/m9_records.test.ts`, `tests/ui/m8_trade.test.ts` 의 옛 화면 조각(사전교육 3장, 차트 상자, 속보 띠)

고친 것
- `src/App.tsx`, `src/main.tsx`: 라이트 화면 하나만 켠다.
- `src/ui/proto/config.ts`: 진입 갈래 값(`entry`, `isProto`)을 없앴다. `?proto=0`, `?classic=1`, `?lite=0`, `?debug=1` 을 붙여도 라이트가 열린다.
- `src/store/gameStore.ts`: 시세 출처 기본값은 늘 실시간(hl).
- `tests/ui/entry.test.ts`: 어떤 주소로 와도 라이트라는 시험으로 다시 썼다.

## 2단계: 옛 클리커 판 화면 갈래 (첫 묶음과 둘째 묶음 끝, 깊은 정리 남음)

주소 `&classic=1` 로 열던 옛 클리커 판(집 탭, 지도 탭, 쳇바퀴, 채굴, 엄마 빚 프롤로그).

지운 것
- `src/ui/proto/Lot.tsx`(집 탭), `src/ui/proto/World.tsx`(집 안 그림), `src/ui/proto/Wallet.tsx`(콜드월렛 시트)
- `src/ui/proto/Prologue.tsx`(엄마 빚 프롤로그)와 거기서만 쓰던 `HeroLoop.tsx`, `WalkFrames.tsx`
- `src/ui/dev.ts`(옛 메인 게임의 장면 조립). 이것을 빌려 쓰던 시험 둘은 라이트 새 판(`createLiteGame` + `liteAfterLoan`)으로 바꿨다.
- `src/ui/proto/Tabs.tsx` 의 지도 탭(`MapTab`, `VillageMap`, 상환 장부, 캐피탈 조건표)
- `src/ui/proto/ProtoApp.tsx` 의 옛 머리띠(`Hud`), 옛 탭 줄, 개발 단추(`DevBar`: 옛 머리띠 안에만 있어 라이트에서는 원래 안 보였다), 옛 영수증 알림, 강제 거래 갈래
- `src/ui/proto/Ending.tsx` 의 옛 엔딩 카드(폴라로이드)와 황금 도토코인 보상 줄. 환생 화면의 나무는 그대로 쓴다.
- `src/ui/proto/NewsSheet.tsx` 의 옛 시세면(`ClassicDayNote`, 「오늘 망한 자들」 옛 목록)
- `src/ui/proto/ProfitPrompt.tsx` 의 옛 차트 아래 붙이기
- `src/ui/proto/Trade.tsx` 의 옛 거래 화면 전부(1,424줄에서 740줄쯤으로): 옛 배치, 잠긴 화면과 읽기 전용 화면, 옛 차트 꼬리표 자리 잡기, 차트 확대와 구간 고르기, 옛 주문 시트, 옛 첫 주문 튜토리얼 띠, 등급 카드, 포지션 쟁반
- `src/ui/proto/watch.ts` 의 옛 장면: 추심원이 문 앞에 온 장면(낼 돈이 없을 때), 전화가 울리는 장면, 돌려보내기, 문자 장면, 금박 도장 알림, 집과 지도 탭의 설명 장면
- `src/ui/proto/dev.ts` 의 옛 장면 건너뛰기(`scene()`, `midgame()`), `&pguide`, `&prank`
- `src/ui/proto/guide.ts` 의 집과 지도 화면 설명 네 줄과 그 화면 조각 이름(목표 막대, 사무소 카드, 빌리기와 갚기 단추), 집 아래 판을 여닫던 값(`hlPanel`)

고친 것
- 라이트인지 묻던 값(`isLite`)이 없어졌다. `src` 어디에도 그 이름이 없다(`tests/ui/entry.test.ts` 가 지킨다).
- 접은 파일: `Trade.tsx`, `watch.ts`, `dev.ts`, `loanActs.ts`, `rivals.ts`, `NameSign.tsx`, `forestWatch.ts`, `ForestBoard.tsx`, `guide.ts`, `CutIn.tsx`, `lite/FlyTutorial.tsx`, `lite/CoinTutorial.tsx`, `lite/liteUnlock.ts`
- 열린 포지션 읽기(`useOpenPositions`)를 `src/ui/proto/openPositions.ts` 로 옮겼다.
- 차트 컴포넌트(`PChart`)가 받는 값은 종목, 시세, 포지션, 보이는 시간뿐이다.

고친 시험
- `tests/ui/proto_u54.test.ts`: 훅 순서 시험이 없어진 이른 반환 두 줄을 붙잡고 있었다. 「거래 화면은 이른 반환 뒤에 훅을 부르지 않는다」를 직접 보는 시험으로 다시 썼고, 일부러 틀린 코드 두 개를 넣어 잡아내는지도 본다.
- `tests/ui/proto_guide.test.ts`: 화면 조각 시험이 라이트 폴더까지 읽는다. 옛 첫 생 대본(프롤로그, 추심원, 첫 주문)의 「약속한 설명이 다 있다」 시험은 그 대본이 화면에 나오지 않아 지웠다.
- `tests/ui/proto_u59_rank_unlock.test.ts`, `tests/ui/proto_ranking.test.ts`: 살림이 라이트 새 판(빚 40만, 손에 10만)이 되어 숫자 두 군데를 맞췄다(순자산이 0 위가 되려면 60만, 파산 소식의 `lite` 값은 참).
- `tests/ui/trade_share.test.ts`: `isLite` 를 꾸며 넣던 줄을 뺐다.

둘째 묶음: 라이트에서 늘 같은 값이던 화면 상태를 접었다
- 화면 상태(`protoStore.ts`)에서 뺀 것: `visited`, `everUnlocked`, `collector`, `wallet`, `waiting`, `loanTaken`, `sentAwayAt`, `tutorial`, `panelOpen`과 `setPanel`, `treePing`, `rankUp`, `rankSeen`, `forceTrade`. 장면의 `unlock`, 터짐의 `rankUp` 도 뺐다.
- 지운 파일: `src/ui/proto/guided.ts`(옛 이끄는 길), `tutorial.ts`(옛 첫 주문 튜토리얼, 출구 지우기 한 줄은 `tutTrade.ts` 로 옮겼다), `home.ts`(집 아래 판), 시험 `tests/ui/proto_u46_guided.test.ts`.
- 걸음 소리의 걸음(`model.ts`)은 함수 하나(`currentGoal`)로 줄였다. 옛 목표 사슬(`Goal`, `goalAt`)은 지웠다.
- 아는 돈줄(`loanActs.ts` `knownLenders`)은 첫 대출 여부를 묻지 않는다. 옛 계약서 열기(`openMainSign`)와 그 갈래를 지웠다. 계약서(`NameSign.tsx`)는 라이트 종이 하나다.
- 전광판에 보내는 판 고르기(`rankingCore.ts`)에서 튜토리얼 표시를 뺐다. 보내는 값의 꼴은 그대로다.
- 접은 파일: `watch.ts`(튜토리얼, 첫 대출, 강제 거래 갈래, 추심원 방문 패치, 돌려보내기, 집 방문 표시), `forestWatch.ts`, `ProtoApp.tsx`(이끄는 길 효과 둘, `data-guided`), `CutIn.tsx`(탭 열림 줄), `Juice.tsx`, `Trade.tsx`, `AudioUi.tsx`(`data-always`), `loanSign.ts`, `protoSave.ts`, `protoPersist.ts`, `lite/liteDev.ts`, `lite/LiteLoan.tsx`, `lite/FlyTutorial.tsx`, `proto.css`(이끄는 길 꾸밈, 탭 열림 줄 꾸밈)
- 새 시험 `tests/ui/lite_state_fold.test.ts`(저장 호환 칸, 걸음 소리, 아는 돈줄). `tests/ui/entry.test.ts` 가 지운 파일과 뺀 상태 이름이 돌아오지 않는지 지킨다.

남은 것(깊은 정리, 같은 방법으로 묶어 넣는다)
- 아무도 부르지 않는 내보내기: `model.ts` 의 짜 둔 시세(`TUT`, `tutorialPrice`)와 옛 팁(`tipArgs`, `officeOffer` 등), `text.ts` 의 옛 대사(`STORY` 의 쓰지 않는 줄, 프롤로그 대사, `ledgerNote`, `FORCE_NUDGE`), `guide.ts` 의 나머지 설명 줄, `vm/trade.ts` 의 옛 문턱 문구, 시세 기록 스크립트 함수, 거래 화면에 놓이지 않는 빠른 빌리기 상자(`lite/LiteLoan.tsx` `QuickBorrow`)
- 라이트 글 덮어쓰기(`LITE_STORY`, `applyLiteText`)를 기본 글로 접고, `STORY.rateHike` 의 엄마 줄을 고친다(U-74)
- 화면이 읽는 `run.lite` 갈래(3단계에서 엔진과 함께)
- 안 쓰게 된 화면 꾸밈(CSS) 정리

## 3단계: 엔진의 본편 전용 규칙 (지울 목록 확정, 아직 안 지움)

라이트 새 판을 무작위 입력으로 오래 돌려 엔진의 어느 줄이 실제로 도는지 재고, 한 번도 안 도는 것을 지울 목록으로 삼았다. 목록은 다른 세션이 확인했다.

한 번도 돌지 않는 것
- 설비와 업그레이드, 스냅샷, 집, 친구(1막에서 꺼져 있다), 채굴, 채권처 제안의 수락과 거절, 압류, 엔딩 200개 쪽 절반, 사전교육과 모의 거래, 정산 뒤 자리 비움 방문, 빚 미루기, 상속의 대부분(나무 사기, 은퇴, 전당포), 화면이 보내지 않는 행동 29가지

보이지 않게 돌고 있는 것(좀비)
- 정보통의 소문(`tips.ts`)과 채권처 제안 굴리기(`offers.ts`)는 라이트 화면에 나오지 않는데도 정산마다 돌면서 게임의 난수를 쓴다. 지우면 그 뒤의 난수 흐름이 달라진다(같은 씨앗의 사건 순서가 바뀐다).
- 판단: 지운다. 난수 흐름은 저장된 생을 이어 갈 때 다음 사건이 달라지는 정도이고, 랭킹 검증은 시세 함수만 다시 계산해 영향이 없다. 틀렸을 때의 값: 같은 씨앗으로 다시 돌려 보는 개발용 비교가 이 지점 앞뒤로 안 맞는다.

차례
1. 좀비를 멈춘다(나머지 동작은 「좀비만 멈춘 기준」과 한 틱씩 견준다).
2. 죽은 규칙, 행동, 자료, 시험을 지운다(기준과 한 틱씩 같아야 한다).
3. 1막 갈래와 `run.lite` 갈래를 라이트 쪽으로 접는다. `run.lite` 값은 저장 표시로 남겨 옛 판 저장을 계속 알아본다.

꼭 남기는 것(랭킹 서버가 가져다 쓴다): `src/engine/feed/fly.ts`, `src/engine/feed/flyV1.ts`, `src/engine/kst.ts`, `data/balance.json` 의 `trading`, `data/skilltree.json` 의 `premium`, 랭킹에 보내는 값의 꼴.

## 판단한 것

1. **옛 판으로 저장된 생은 이어 가지 않는다.** 저장 키가 라이트와 같아서(`fof.proto.save:hl`) 예전에는 옛 판 저장이 라이트 화면에 그대로 올라왔다. 본편 규칙을 지우면 그 생은 굴릴 수 없다. 그래서 `run.lite` 가 없는 저장을 만나면 버전이 다른 저장과 똑같이 다룬다: 「지난 기록이 이번 생과 달라 새 생으로 시작한다.」 한 줄을 띄우고 새 라이트 생을 연다. 원본은 `fof.proto.save.broken` 에 그대로 남긴다. 틀렸을 때의 값: 11월 28일 이전에만 하고 그 뒤로 안 연 사람의 생 하나가 끊긴다(원본은 남아 있어 되살릴 수 있다). 시험 `tests/ui/lite_only_save.test.ts`.
2. **옛 메인 게임의 저장(`fof.save.v2`)은 읽지 않는다.** 지우지도 않는다.
3. **개발 단추(`&cheat=1` 의 +10만, 정산 지금)는 사라졌다.** 옛 머리띠에만 달려 있어 라이트에서는 원래 안 보였다. `&cheat=1` 이 저장과 전광판을 끄는 것은 그대로다.
4. **라이트에서 늘 같은 값은 묻지 않는다.** 갈래를 지운 근거로 삼은 것: 거래소 계좌는 새 판부터 열려 있다(잠긴 화면과 읽기 전용 화면은 닿지 않는다), 첫 주문 튜토리얼 상태는 늘 끝남, 첫 대출은 늘 받은 뒤, 추심원이 기다리는 상태와 강제 거래는 켜지지 않는다, 차트가 보여 주는 시간은 늘 2분. 켜는 곳, 저장을 되살리는 곳, 다음 생으로 넘어가는 곳을 따라가 확인했다.
5. **장면 건너뛰기 `&pdev=lite_end`, `lite_book`, `lite_rebirth`, `lite_broke` 를 고쳤다.** 소개 사다리(U-65)가 생긴 뒤로 오소리 이자를 한 번 못 내도 캐피탈이 대신 내 줘서 이 장면들이 엔딩에 닿지 않았다. 캐피탈을 한도까지 빌려 둔 살림으로 시작하게 했다. 시험 `tests/ui/lite_dev_scenes.test.ts`(고치기 전 5개 실패, 고친 뒤 통과).
6. **`data-mode` 표시값을 뺐다.** 거래 화면 뿌리에 붙던 값인데 꾸밈도 시험도 읽지 않았다. 화면에서 달라진 것은 이것 하나다.
7. **나무 가지 A3a(초봉 차트)는 라이트 화면에 단추가 없다.** 접기 전에도 그랬다. 고치지 않고 적어만 둔다.
8. **저장에는 뺀 상태 칸을 고정값으로 계속 적는다(`protoSave.ts` `LEGACY_KEPT`: 튜토리얼 끝남, 첫 대출 받음, 탭 열림).** 옛 빌드는 저장을 읽자마자 그 칸으로 판을 깐다. 빌드를 되돌렸을 때 하던 생이 그대로 열리려면 있어야 한다. 읽을 때는 버린다(지금 빌드에는 그 칸이 없다). 틀렸을 때의 값: 저장마다 글자 몇십 개.
9. **걸음 소리는 3, 4, 5 걸음 그대로다.** 저장 칸 `goalIdx` 의 값이 같아야 이어 하는 생에서 같은 소리가 두 번 나지 않는다. 0~2 걸음(추심원 맞이하기, 지도에서 사무소 찾기, 중고폰 받기)은 옛 판 것이고, 라이트의 새 판은 첫 대출 뒤 거래소가 열린 자리라 늘 3에서 시작했다.
10. **개발용 읽기(`window.__fofRead`)에서 `waiting`, `loanTaken`, `tutorial`, `unlocked` 를 뺐다.** 늘 같은 값이었다. 화면 견주기 대본은 이 값을 읽지 않는다.
11. **거래 화면의 승급 말풍선(`rankUp`)은 접기 전에도 라이트에서 뜨지 않았다.** 옛 틀에서만 그렸다. 그래서 지워도 화면이 같다. 승급은 전광판 탭이 알린다.
12. **저장을 막던 조건 중 튜토리얼, 첫 생, 추심원 기다림, 강제 거래를 뺐다.** 라이트에서 튜토리얼 표시를 「없음」으로 되돌리는 곳은 첫 생으로 다시 시작하는 갈래뿐인데, 그 갈래는 페이지가 열린 채 세대 번호가 첫 생으로 돌아갈 때만 돈다. 라이트는 그러지 않는다(처음 열 때와 도입 만화를 덮을 때는 세대 번호가 그대로이고, 환생은 올린다). 그래서 라이트의 저장은 달라지지 않는다. 남은 조건: 도입 만화 중, 고르는 장면이 떠 있을 때.

## 검증

- 묶음마다 작업 사본에서 타입 검사, 전체 시험, 빌드, 랭킹 서버 시험을 돌리고, 공유 폴더에 넣은 뒤 타입 검사와 전체 시험을 다시 돌린다. 첫 묶음을 넣은 뒤: 시험 파일 116개, 시험 1,591개 통과.
- 화면 견주기: 접기 전 빌드와 접은 뒤 빌드를 같은 시계, 같은 난수로 실제 브라우저(390x844)에서 돌려 화면의 DOM 을 글자 그대로 견준다. 27개 장면, 70개쯤의 순간(방향과 배율과 증거금 고르기, 출구 걸기, 진입, 추가 진입, 청산, 두 번째 판, 200배 발도장, 강제 청산, 익절, 정산, 대출 탭, 소개, 길잡이, 도입 만화)이 전부 같았다. 다른 것은 위 6번의 표시값과 자랑 카드 그림의 임시 주소뿐이다.
- 둘째 묶음: 작업 사본에서 타입 검사, 전체 시험(파일 120개, 시험 1,653개), 빌드, 랭킹 서버 시험(35개) 통과. 화면 견주기는 37개 장면, 115개 순간과 효과음 140개(차례와 이름)가 전부 같았다(자랑 카드 그림의 임시 주소는 견주기 전에 지운다). 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(1,653개) 다시 통과.

## 손대지 않은 것

- 닿지 않지만 본편 것이 아닌 파일: `src/engine/clock.ts`, `src/ui/proto/lite/LeverageNote.tsx`, `src/ui/proto/lite/usePortraitFade.ts`, `src/ui/proto/img/v6/hero/sheets/manifest.json`
- `src/engine/feed/flyV1.ts`: 게임 화면은 쓰지 않지만 랭킹 서버(`ranking/src/flyVersions.ts`)가 옛 기록을 검증할 때 쓴다. 지우면 안 된다.
- 그림 파일 전부(안 쓰는 그림 목록은 작업 끝에 붙인다)
