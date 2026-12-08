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

## 2단계: 옛 클리커 판 화면 갈래 (끝, `run.lite` 갈래는 3단계에서)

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

셋째 묶음: 본편을 지우며 부르는 곳을 잃은 내보내기와 꾸밈
- 앞 묶음에서 부르던 쪽이 지워져 아무도 부르지 않게 된 화면 내보내기 52개를 지웠다(HEAD 에서는 그 파일 밖에서 부르던 곳이 있었고 지금은 없는 것).
  - 옛 거래 화면과 집 화면의 조각: `ForestBoard.tsx` `ForestLine`(숲 소식 줄), `RankingBoard.tsx` `RankSign`(지도의 전광판 팻말), `art.tsx` 의 `Tree`, `Badger`, `Spiky`, `Round`, `Device`, `RowIcon`, `speech.tsx` `SvgSay`, `fx.ts` 의 `coinSvg`, `useCountUp`
  - 옛 첫 주문 튜토리얼과 프롤로그: `priceHistory.ts` 의 `beginScript`, `endScript`, `model.ts` 의 `tutorialPrice`, `debtLine`, `settleBar`, `text.ts` 의 `prologueTalk`, `FORCE_NUDGE`, `ledgerNote`, `guide.ts` `MOMENT`, `vm/trade.ts` 의 `tradeMode`, `tutorialLine`, `shortLine`, `marketMood`, `awayModel`, `SL_OPTIONS`, `TP_OPTIONS`
  - 옛 지도와 장부와 등급 칩: `sprites.ts` 의 `PLACE_ART`, `spriteOr`, `RETIRE_PHOTO`, `MAP_SPOTS`, `WALK_PAIR`, `STEPS_PER_SEC`, `stops.ts` 의 `planLine`, `chipCount`, `carryOf`, `journeyOf`, `ledger.ts` 의 `goldStamps`, `ledgerGoal`, `react.ts` `worthCertificate`, `frxRank.ts` 의 `goalText`, `goalShort`, `CASE_COL`, `rankFeeText`
  - 그 밖에: `tension.ts` 의 `orderOdds`, `heroMood`, `loanActs.ts` `payAllWarn`, `market.ts` `opensInText`, `bustNews.ts` `bustNewsItems`, `flyWind.ts` `windNow`, `watch.ts` `liqQuietLeft`, `audio.ts` `playTap`
- 그 탓에 다시 아무도 부르지 않게 된 것도 지웠다: `bustNews.ts` `bustHeadline`, `coins.ts` `coinImgHtml`, `tension.ts` `squeezeOf`(알바 수입을 셈에 넣던 정산 경고), 지운 것만 쓰던 import 와 작은 도우미. 다시 셈하니 화면 코드에서 더 번지는 것은 없다.
- `model.ts` `TUT`(옛 첫 주문 튜토리얼의 거래 값)는 비공개 상수 하나(`TIP_LEV = 10`)로 줄였다. 길잡이 대사 「배율은 10배로 걸려 있어요」가 이 값을 쓴다.
- 꾸밈(CSS): 지운 화면만 쓰던 클래스 207개가 든 선택자 1,025개(규칙째 930개), 그 규칙만 부르던 움직임(`@keyframes`) 32개, 그 규칙만 설명하던 주석 71개, `@property --mga-r` 를 지웠다. `proto.css` 1,092줄에서 706줄, `trade.css` 959줄에서 592줄, `tradeManga.css` 235줄에서 15줄(크게 이긴 판의 `.mga-win` 만 남았다). 빌드한 CSS 는 315KB 에서 226KB.
- 시험: 지운 함수만 보던 시험 39개를 지우고, 남은 코드와 섞여 있던 시험에서는 지운 함수의 단언만 뺐다(시험 파일 20개). `tests/ui/lite_font_floor.test.ts` 의 예외 목록에서 지운 규칙(`.pr-dev b`)을 뺐다.

넷째 묶음: 라이트 글을 기본 글로 접었다
- `src/ui/proto/lite/liteText.ts` 를 지웠다. 켤 때 장면 글을 바꿔 끼우던 함수(`applyLiteText`)와 덮어쓰기 글(`LITE_STORY`)이 없다. 영수증 두 줄(`receiptLines`, `savingsLines`)은 `text.ts` 로 옮겼다.
- `text.ts`: 장면 대사는 라이트 글 그대로다(판단 16). 아무도 부르지 않던 장면 11개(`collectorCome`, `office`, `settleLose`, `refused`, `phoneRing`, `tutIntro`, `tutLost`, `sms`, `waiverAsk`, `waiver`, `capitalSms`)와 라이트에서 줄이 없던 장면 둘(새 생 `reborn`, 까마귀 문자 `viperSms`)을 지웠다. 이름표의 불법 사채는 처음부터 까마귀 사장의 반짝 전당포다(`WHO_NAME.viper`, `PLACE.shark2`). 안 쓰던 대화 꼴(`TalkLine`)과 import 도 뺐다. 금리 인상 장면의 엄마 줄을 고쳤다(판단 17).
- `watch.ts`: 줄 없는 장면 둘을 부르던 곳(새 생 첫머리, 정산 뒤 까마귀 문자 묶음)과 거기서만 쓰던 `lenderLimit` import 를 지웠다.
- `sprites.ts`: 까마귀 그림(`b_crow.webp`, 426x420)이 `viper`, `cViper` 의 기본값이다.
- `rivals.ts`: 숲 단타방 명단에 부엉이 지점장이 없고, 독사 자리는 처음부터 까마귀 사장(이름과 대사)이다.
- `dev.ts`: 켤 때 글을 바꿔 끼우던 부름을 뺐다.
- `loanActs.ts`: 까마귀의 제안을 물릴 때의 한 줄(판단 19).
- 시험: 지운 장면만 보던 시험 5개를 지웠다(`proto_u43` 의 전화 장면과 튜토리얼 거래, `proto_u46` 의 사무소와 추심원 방문, `proto_u47` 의 확인서). 옛 기본 글을 보던 단언은 지금 게임의 글로 맞췄다(시험 파일 14개). 줄 규칙 검사(5초 안에 다 나온다, 아는 사람이 말한다)는 지금 게임의 장면 대사 전부로 돈다. 새 시험 `tests/ui/lite_text_fold.test.ts`, 그리고 `tests/ui/lite_loan_u61.test.ts` 에 하나.

남은 것
- 화면이 읽는 `run.lite` 갈래(3단계에서 엔진과 함께)
- 셋째 묶음에서 부르는 곳을 잃은 엔진 내보내기 넷(`feed/fly.ts` `flyGust`, `futures.ts` `shortInsurance`, `progression.ts` `tradeGate`, `util.ts` `abbrev`)은 3단계에서 엔진과 함께 지운다

## 3단계: 엔진의 본편 전용 규칙 (끝)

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

한 일
- 좀비 둘(소문, 채권처 제안 굴리기)만 멈춘 판을 기준 Z 로 삼고, 나머지를 지운 판을 기준 Z 와 한 틱씩 견주었다(판단 21).
- 지운 엔진 모듈 13개: `act1`, `act1Start`, `equipment`, `estate`, `friends`, `housing`, `legacy`, `mining`, `offers`, `seizure`, `snapshot`, `tips`, `upgrades`. `generation.ts` 는 라이트 환생 길만 남았다(430줄에서 48줄: 유산 화면 열기, 다음, 포기, 다음 생).
- 지운 행동 29가지: `acceptOffer`, `autoSell`, `background`, `borrowFriend`, `buyEquip`, `buyTree`, `buyWheel`, `declineOffer`, `eduPage`, `endIntro`, `foreground`, `hire`, `mockTrade`, `move`, `moveEquip`, `pawn`, `retire`, `ride`, `rollover`, `sell`, `sellEquip`, `sellWheel`, `stampFriend`, `tap`, `toggleEquip`, `toggleWheel`, `upgrade`, `view`, `visit`. 남은 행동은 25가지다(`openAccount` 는 라이트 새 생이 FRX 계좌를 여는 길이라 남겼다).
- 상태에서 지운 칸: 집, 지갑, 쳇바퀴, 설비, 친구, 세무서 빚, 빚 조각(두 번째 대출 2%), 계좌 개설 단계, 펀딩비, 튜토리얼 정산, 본편 통계. 가문의 옛 칸(`stats`, `lineage`, `gold`)은 옛 저장을 옮길 때 읽기만 하고 새로 적지 않는다.
- `run.lite` 와 1막 갈래를 라이트 쪽으로 접었다. `run.lite` 는 저장 표시로만 남는다: 옛 판 저장을 가려내는 `protoPersist.ts`, 옛 저장을 옮기는 `liteFruit.ts` 의 `migrateLitePayoff`, `migrateLiteFruit`. 랭킹에 보내는 `lite` 값은 늘 참이다(꼴은 그대로).
- 자료: 지운 파일 10개(`endings`, `endings_act1`, `equipment`, `friends`, `heirlooms`, `housing`, `legacy`, `tips`, `traits`, `upgrades`). `balance.json`, `lenders.json`, `skilltree.json` 에서 읽는 곳이 없어진 본편 칸을 지웠다(판단 30). 봉 설정(`barsKept`, `defaultAvg`)은 `tips.json` 에서 `markets.json` 으로 옮겼다.
- 스크립트: 경제 시뮬레이션(`scripts/sim`, `npm run sim:v3`, `tests/sim_v3.test.ts`)과 옛 엔딩표 만들기(`scripts/data/build_endings_v2.py`, `npm run data:endings`)를 지웠다. 둘 다 지운 규칙과 자료를 읽는다.
- 옛 메인 게임 저장 길을 지웠다(판단 26).
- 시험: 본편 규칙만 보던 시험을 지우고 남은 시험을 라이트 값으로 고쳤다(판단 32).

## 판단한 것

1. **옛 판으로 저장된 생은 이어 가지 않는다.** 저장 키가 라이트와 같아서(`fof.proto.save:hl`) 예전에는 옛 판 저장이 라이트 화면에 그대로 올라왔다. 본편 규칙을 지우면 그 생은 굴릴 수 없다. 그래서 `run.lite` 가 없는 저장을 만나면 버전이 다른 저장과 똑같이 다룬다: 「지난 기록이 이번 생과 달라 새 생으로 시작한다.」 한 줄을 띄우고 새 라이트 생을 연다. 원본은 `fof.proto.save.broken` 에 그대로 남긴다. 틀렸을 때의 값: 11월 28일 이전에만 하고 그 뒤로 안 연 사람의 생 하나가 끊긴다(원본은 남아 있어 되살릴 수 있다). 시험 `tests/ui/lite_only_save.test.ts`.
2. **옛 메인 게임의 저장(`fof.save.v2`)은 읽지 않는다.** 지우지도 않는다.
3. **개발 단추(`&cheat=1` 의 +10만, 정산 지금)는 사라졌다.** 옛 머리띠에만 달려 있어 라이트에서는 원래 안 보였다. `&cheat=1` 이 저장과 전광판을 끄는 것은 그대로다.
4. **라이트에서 늘 같은 값은 묻지 않는다.** 갈래를 지운 근거로 삼은 것: 거래소 계좌는 새 판부터 열려 있다(잠긴 화면과 읽기 전용 화면은 닿지 않는다), 첫 주문 튜토리얼 상태는 늘 끝남, 첫 대출은 늘 받은 뒤, 추심원이 기다리는 상태와 강제 거래는 켜지지 않는다, 차트가 보여 주는 시간은 늘 2분. 켜는 곳, 저장을 되살리는 곳, 다음 생으로 넘어가는 곳을 따라가 확인했다.
5. **장면 건너뛰기 `&pdev=lite_end`, `lite_book`, `lite_rebirth`, `lite_broke` 를 고쳤다.** 소개 사다리(U-65)가 생긴 뒤로 오소리 이자를 한 번 못 내도 캐피탈이 대신 내 줘서 이 장면들이 엔딩에 닿지 않았다. 캐피탈을 한도까지 빌려 둔 살림으로 시작하게 했다. 시험 `tests/ui/lite_dev_scenes.test.ts`(고치기 전 5개 실패, 고친 뒤 통과).
6. **`data-mode` 표시값을 뺐다.** 거래 화면 뿌리에 붙던 값인데 꾸밈도 시험도 읽지 않았다. 화면에서 달라진 것은 이것 하나다.
7. **나무 가지 A3a(초봉 차트)는 라이트 화면에 단추가 없다.** 접기 전에도 그랬다. 고치지 않고 적어만 둔다. 같은 날 뒤에 사용자 답 「맞춰서 바꾸기」로 단추를 달았다(판단 34).
8. **저장에는 뺀 상태 칸을 고정값으로 계속 적는다(`protoSave.ts` `LEGACY_KEPT`: 튜토리얼 끝남, 첫 대출 받음, 탭 열림).** 옛 빌드는 저장을 읽자마자 그 칸으로 판을 깐다. 빌드를 되돌렸을 때 하던 생이 그대로 열리려면 있어야 한다. 읽을 때는 버린다(지금 빌드에는 그 칸이 없다). 틀렸을 때의 값: 저장마다 글자 몇십 개.
9. **걸음 소리는 3, 4, 5 걸음 그대로다.** 저장 칸 `goalIdx` 의 값이 같아야 이어 하는 생에서 같은 소리가 두 번 나지 않는다. 0~2 걸음(추심원 맞이하기, 지도에서 사무소 찾기, 중고폰 받기)은 옛 판 것이고, 라이트의 새 판은 첫 대출 뒤 거래소가 열린 자리라 늘 3에서 시작했다.
10. **개발용 읽기(`window.__fofRead`)에서 `waiting`, `loanTaken`, `tutorial`, `unlocked` 를 뺐다.** 늘 같은 값이었다. 화면 견주기 대본은 이 값을 읽지 않는다.
11. **거래 화면의 승급 말풍선(`rankUp`)은 접기 전에도 라이트에서 뜨지 않았다.** 옛 틀에서만 그렸다. 그래서 지워도 화면이 같다. 승급은 전광판 탭이 알린다.
12. **저장을 막던 조건 중 튜토리얼, 첫 생, 추심원 기다림, 강제 거래를 뺐다.** 라이트에서 튜토리얼 표시를 「없음」으로 되돌리는 곳은 첫 생으로 다시 시작하는 갈래뿐인데, 그 갈래는 페이지가 열린 채 세대 번호가 첫 생으로 돌아갈 때만 돈다. 라이트는 그러지 않는다(처음 열 때와 도입 만화를 덮을 때는 세대 번호가 그대로이고, 환생은 올린다). 그래서 라이트의 저장은 달라지지 않는다. 남은 조건: 도입 만화 중, 고르는 장면이 떠 있을 때.
13. **이번 삭제로 부르는 곳을 잃은 것만 지웠다.** 본편을 지우기 전부터 아무도 부르지 않던 화면 내보내기 28개(`lite/LiteLoan.tsx` 의 `QuickBorrow`, `LoanIcon`, `ranking.ts` 의 시험용 훅, `shareCard.ts` 의 `saveCard`, `heldText` 등)와 HEAD 에서도 쓰지 않던 CSS 클래스 80개는 본편 것이라는 근거가 없어 두었다. 앞서 「남은 것」에 `QuickBorrow` 를 적은 것은 잘못이었다. 틀렸을 때의 값: 죽은 코드가 조금 남는다.
14. **꾸밈은 이름이 사라진 것만, 겹으로 확인하고 지웠다.** 지운 클래스는 지금 소스(TS, TSX, `data` 의 JSON, `index.html`) 어디에도 이름이 없고, 이름을 이어 붙여 만드는 앞부분(`k-`, `sw-` 등 13개)에도 맞지 않는다. 확인: 남은 규칙 2,126개가 선택자, 선언, 감싼 `@media`, 순서까지 지우기 전과 같다. 화면 견주기의 매 순간 지운 선택자를 실제 문서에 대 보았는데 걸린 요소가 없다. `:not()`, `:is()`, `:where()` 안에만 든 것은 뜻이 바뀌어 남겼다(`proto.css` 에 하나). 틀렸을 때의 값: 견주기 장면 밖의 라이트 화면에서 꾸밈 하나가 빠질 수 있다.
15. **옛 첫 주문 튜토리얼 거래 시험(`tests/ui/proto.test.ts` 「튜토리얼 거래 (U-31)」)은 지웠다.** 남아 있던 단언(두 번째 대출 금리 2%, 원금 50만, 이자 4,800)은 `tests/engine/ac_e_debt.test.ts` 가 같은 숫자로 본다.
16. **라이트 글이 기본 글이다.** 켤 때 늘 라이트 글로 덮어썼으므로, 덮어쓴 장면의 옛 기본 글은 라이트에서 한 번도 나오지 않았다. 접은 장면 24개의 몸통을 옛 실효값(덮어쓰기가 있으면 그것, 없으면 기본 글)과 구문 나무로 하나씩 견주었더니 금리 인상 하나(판단 17)만 다르다. 줄이 없던 두 장면은 장면 띄우기(`pushScene`)가 버렸으므로 부르는 곳을 지워도 화면이 같다. 단타방 명단에서는 부엉이 지점장을 켤 때 빼던 것을 처음부터 뺐다. 예전에는 이름 찾기(`rivalById`)에 부엉이가 남아 있었는데, 단타방 상태는 창구 너구리만으로 만들고 저장하지 않아 그 자리로 가는 길이 없다. 틀렸을 때의 값: 시험이 모르는 갈래에서 옛 기본 글을 기대했다면 그 장면이 다르게 나온다.
17. **금리 인상 장면의 「어머님 건 그대로예요」를 「코인 빚은 그대로예요」로 바꿨다(U-74).** 라이트는 이 장면을 덮어쓰지 않아서, 고정금리 몫(처음 30만 코인 빚)이 남아 있으면 엄마 줄이 그대로 나왔다. 라이트 장부의 말(「이제 코인 빚만 남았네요」)에 맞췄다. 시험 `tests/ui/proto_u39.test.ts`(바꾸기 전 실패), `tests/ui/lite_text_fold.test.ts`(대사 파일에 엄마, 어머님이 없다).
18. **까마귀의 소개 줄 「까악. 서류는 내가 다 했어. 손에 1,500, 장부엔 2,500.」은 말하는 데 6.5초 걸린다.** 장면 대사가 5초 안에 다 나온다는 시험(`tests/ui/proto_babble.test.ts`)을 지금 게임의 대사 전부로 넓히자 걸렸다. 까마귀 목소리가 가장 느려서다. 접기 전에도 라이트 화면에서 그대로였다. 대사는 고치지 않고 시험에 알고 남겨 둔 줄로 적었다. 시험이 보는 장면 대사 가운데 넘는 줄은 이것 하나다. 틀렸을 때의 값: 그 장면에서 글이 다 찍히기를 1.5초 더 기다린다.
19. **까마귀의 제안을 물리면 뜨는 한 줄이 「뒷골목:」으로 시작하던 것을 「반짝 전당포:」로 고쳤다.** 다른 대출 알림은 모두 가게 이름표(`PLACE`)를 쓰는데 이 줄만 옛 이름을 박아 두었다. 라이트 화면에 보이던 본편 이름이다. 시험 `tests/ui/lite_loan_u61.test.ts`(고치기 전 실패).
20. **옛 이름이 든 채 남긴 것.** 포지션 읽기(`vm/trade.ts` `positionView`)의 꼬리표(「출처 독사 대부」, 「독사에서 빌린 돈」)는 본편을 지우기 전부터 화면이 읽지 않았다(판단 13과 같이 둔다). 엔딩 실마리(`lite/fruitText.ts`)의 `lender:shark2`(독사 대부)는 라이트 엔딩이 `lender:crow` 로 바꿔 적어 닿지 않는다(이것도 지우기 전부터). 엔진 `endings.ts` 의 「독사, 뒷골목」 조건은 3단계에서 본편 엔딩과 함께 지웠다. 3단계에서 소문이 없어져 「출처 …」 꼬리표도 없어졌고, 「…에서 빌린 돈」 꼬리표는 남았다. 주석에 남은 옛 이름은 고치지 않았다.
21. **기준 Z 와 한 틱씩 견주었다.** 같은 씨앗과 같은 무작위 입력으로 두 묶음을 돌려 걸음마다 상태 전체를 견준다. 시계는 고정한다. 지운 칸(134개)은 견주지 않는다. 씨앗 60개 × 3,000걸음, 200개 × 3,000걸음, 20개 × 12,000걸음이 같고, `run.lite` 를 접은 뒤와 자료를 지운 뒤에도 60개 × 3,000걸음이 같다.
22. **고침 F1: 꼬리표 좀비를 지웠다.** 빌린 돈으로 산 것에 붙이는 꼬리표(`ensureTag`, `removeTags`, `walletTagBy`, `stats.tagBy`)가 라이트에서도 돌았다. 화면에는 나오지 않고 사건 기록에 `tag:*` 줄만 남겼는데, 청산 환급(`liq:refund`)을 최근 기록 4줄에서 찾는 곳이 그 줄 때문에 빗나갈 수 있었다. 이제 그 줄이 없다.
23. **고침 F2: 금리 인상 장면의 횟수.** 장면은 「그다음 6번」이라 했는데 엔진은 3번 매겼다. 사건 글을 라이트 글 하나로 접으면서(`events.json`) 엔진 값으로 맞췄다. 시험 `tests/ui/lite_rate_hike_times_u75.test.ts`.
24. **고침 F3: 마진콜의 「빌려서 넣기」 금리와 장부의 「N 갚으면 이자 −X」.** 둘 다 `lenders.json` 의 옛 금리 1.3%를 읽었는데 라이트가 매기는 금리는 0.8%다(U-65). 엔진 금리(`lenderRate`)를 읽게 고쳤다. 장부가 고정금리 몫을 가르는 규칙도 엔진(`interestDue`: 금리 상한이 금리보다 낮을 때)과 같게 했다. 예전 장부는 10만을 갚으면 「이자 −1,300」이라 했지만 실제로는 800 줄었다(금리 인상 중에는 2,600 과 1,600). 시험 `tests/ui/lite_office_rate_u75.test.ts`. 화면 글에는 안 나오지만 길잡이 대사에 넘기는 사무소 금리(`model.ts` `officeOffer`)도 같은 1.3%를 읽고 있어 같이 고쳤다(`tests/ui/proto_guide.test.ts`).
25. **빌드를 되돌려도 하던 생이 열리게 빈 칸을 적는다.** 옛 빌드는 저장을 읽을 때 `run.friends` 와 `family.ledger` 가 객체인지 본다. 새 저장에는 그 칸이 없으므로 `protoSave.ts` 의 `pack` 이 빈 객체(`LEGACY_SAVE_STUBS`)를 적는다. 옛 `migrate` 로 새 저장을 읽어 보는 시험을 따로 돌려 확인했다(빈 칸이 없으면 옛 빌드는 저장을 버린다). 새 빌드는 저장의 모르는 칸을 그대로 둔다(읽지 않을 뿐이다). 시험 `tests/ui/save_rollback_u75.test.ts`.
26. **옛 메인 게임 저장 길을 지웠다.** `engine/save.ts` 의 `loadGame`, `saveGame`, 키, localStorage 어댑터와 게임 가게의 저장 호출이다. 시제품은 켤 때 이 길을 꺼 두어(`persistFlag`) 한 번도 쓰지 않았다. 판단 2대로 `fof.save.v2` 에 남은 값은 지우지 않는다. 게임 가게는 처음부터 라이트 새 판을 자리표시로 만든다(켜자마자 저장한 생이나 새 생으로 바뀐다). `migrate` 는 시제품 저장이 쓰므로 남겼다.
27. **랭킹 순자산에서 지갑을 뺐다.** 라이트에는 지갑이 없어 늘 0이었다. 보내는 값의 꼴은 같다.
28. **은퇴, 압류 장면, 연체 장면의 마지막 줄을 접었다.** 은퇴는 화면이 보내지 않아 일어나지 않는다(옛 `retire` 는 엔딩을 비우기만 했다). 연체 장면의 마지막 줄은 늘 「이젠 가져갈 것도 없네요. 한 번 더 밀리면 그날로 끝이에요.」다(라이트에는 압류할 것이 없다). 파산 소식의 원인에서 소문(TIP), 친구(FRIEND), 압류(SEIZE)를 뺐다.
29. **1막, 세무서 빚, 튜토리얼 정산, 펀딩비를 접었다.** 시제품은 켤 때 늘 1막을 켜 두었으므로 1막 쪽이 실제 동작이다(펀딩비 0, 친구 규칙 꺼짐). 세무서 빚은 상속에서만 생겨 라이트에는 없다. 20초 튜토리얼 정산은 라이트 새 판이 켜지 않는다. `nextBorrowRate` 는 `lenderRate` 로 합쳤다.
30. **자료는 읽는 곳이 없어진 칸과 본편 칸만 지웠다.** 이름이나 모양은 바꾸지 않았다(`limitByHouse` 는 첫 칸만 읽지만 그대로). `balance.json` 의 `trading` 은 랭킹 서버가 가져다 써서 그대로 두고 본편 펀딩비(`fundingRate`)만 뺐다(서버가 읽는 수수료율과 최소 증거금은 그대로). 본편을 지우기 전부터 읽는 곳이 없던 본편 아닌 칸은 남겼다(판단 13과 같다): `ui.abbreviate`, `offline` 의 `replayMaxSec`, `maxSettlements`, `protectFromOverdueBankruptcy`, `trading` 의 `slRoeOptions`, `tpRoeOptions`, 나무의 `highLev`. 잔고표의 옛 지역 랭킹(`ranking`, 친구 NPC 이름이 든 표)은 본편 것이라 지웠다. `markets.json` 의 캐기 표시(`minable`, 채굴용)도 지웠다. 자료 안 설명글(`_doc`, `lite.json` 포함)도 지금 값에 맞췄다.
31. **옛 상속이 갈래를 고를 때 걸던 것을 지웠다.** 옛 코드는 생이 끝나 명세서에서 상속을 포기할 때(`chooseBranch`) 못 갚은 돈줄에 원한(그 돈줄 금리 +1%p)을, 끝난 원인에 따라 옛 가문 특성(예: 생활비 1.2배)을 걸었다. 다음 생 단추(`rebirthOverride`)가 둘 다 지웠으므로 판이 끝나 정산이 돌지 않는 사이에만 남았다. 화면 견주기에서 이 때문에 다른 곳은 환생 나무 화면 뒤에 깔린 거래 칸의 「정산 빼고」 단추 읽기 글(스크린 리더가 읽는 글)의 숫자 하나다(두 장면에서 12,547 이 8,447 로, 10,733 이 7,641 로). 보이는 글은 둘 다 「걸 돈 없음」이다. 같은 이자 셈에서 접은 이자 유예(`graceLeft`), 면제(`waivePending`), 특판(`promos`), 흥정 나무(`haggle`)는 지운 모듈(상속 승계, 채권처 제안, 옛 나무)만 켜던 것이다.
32. **시험은 라이트에서 그대로인 것만 남겼다.** 본편 규칙만 보던 시험 파일 11개(시험 293개)를 지웠다(`tests/data/endings`, `endings_generated`, `tests/engine/ac_c_mining`, `ac_d_upgrades`, `ac_f_seizure`, `ac_g_friends_housing`, `ac_j_tips`, `ac_k_generation`, `ac_l_endings`, `u46_rebirth`, `tests/sim_v3`). 남긴 파일 24개에서는 본편 갈래를 보던 시험이 64개 줄었다(펀딩비, 세금, 두 번째 대출 2%, 이자 미루기, 사전교육, 황금, 튜토리얼 20초, 1막 엔딩 거르기 등). 나머지는 라이트 값으로 고쳤다: 오소리 금리 0.8%, 생활비 1,000, 첫 10거래 무료, 못 낸 이자는 다음 돈줄이 대신 낸다(U-65), 금리 인상은 3정산, 사건은 이자 내림과 금리 인상 둘. 고침(판단 23, 24)과 저장 되돌리기(판단 25)를 지키는 시험 파일 3개(시험 8개)를 더했다. 시험이 쓰는 기본 판(`createGame`)도 1막과 `run.lite` 를 접었으므로 라이트처럼 돈다. 새로 바꾼 숫자는 자료와 엔진에서 셈해 넣었고, 미심쩍은 값은 정리 전 코드로 돌려 보아 같았다. `tests/engine/core.test.ts` 의 무작위 시험은 라이트 규칙상 2~5정산 만에 파산해 짧게 끝난다(긴 판의 비교는 판단 21이 맡는다).
33. **물어볼 것과 고치지 않은 것.** 나무의 B2 「마진콜 전화」 꼬리(전화로 빌려 넣는 돈의 금리가 준다, 상한 −0.8%p)는 U-65 뒤로 라이트에서 아무 일도 안 한다. C4 「장부 정리」(압류한 설비의 경매가를 빚에서 제한다, 꼬리: 압류될 때 담보 설비 값을 더 쳐 준다)는 라이트에 압류도 설비도 없어 아무 일도 안 하는데 나무에 보이고 열매로 살 수 있다. 둘 다 그대로 두고 묻는다. 그 밖에 정리 전부터 있던 것: 까마귀 대출의 선이자가 직접 빌리면 20%(`lite.json`), 소개로 빌리면 40%(`lenders.json`)로 둘이다. 화면 글에 가운데점이 남은 곳이 둘 있다: 리딩방 카드 부제(방장 이름과 「실시간 비밀 신호」 사이, `lite/ExpansionCards.tsx`), 청산 환급 기록(「비상금 주머니」와 「물타기」 사이, `engine/futures.ts`). 사용자 답은 「맞춰서 바꾸기」(U-80)다. 판단 34~38.

34. **「맞춰서 바꾸기」(U-80): 라이트에서 아무 일도 안 하던 나무 노드를 라이트에 맞췄다.** 노드는 비용, 도구, 망하는 모양만 바꾸고 시세, 청산 공식, 이기는 확률은 건드리지 않는다.
    - B2 꼬리(`skilltree.ts` `callTopUp`, `futures.ts` `addMargin`): 마진콜 전화를 받고 넣는 돈 × 꼬리(상한 50%)를 오소리가 얹는다. 얹은 돈은 한 번 버티기(B1)가 쓰는 오소리 몫 칸(`p.buf`)에 더한다. 넣은 돈(`margin0`)에는 들지 않고 정리할 때 먼저 갚는다(`closeBack`). 물타기(B3b)로 넣는 돈에는 얹지 않는다. 사건 기록 `callLend`, 통계 `callLent`. 마진콜 줄에 「(오소리 +N)」이 붙는다.
    - C4(`skilltree.ts` `writeOffRate`, `writeOffFor`, `clearCostFor`, `loans.ts` `stamp`): 갚은 돈 중 코인 빚 줄(`debts.shark1.inherited`)에 닿은 몫 × (5% + 꼬리, 상한 15%p)를 장부에서 더 지운다(`skilltree.json` `writeOff.base`). 갚기는 빌린 돈 줄부터라서 빌렸다 갚기로는 지우지 않는다. 다 갚게 되는 도장은 지울 몫만큼 덜 낸다. 갚기 칸의 「전부 갚기」와 한 줄 갚기 금액도 그 값으로 센다(`loans.ts` `clearCost`, `loanActs.ts` `payAmounts`). 갚은 뒤 알림에 「장부에서 N 더 지웠다.」가 붙는다. 엄마 쳇바퀴 이야기는 되살리지 않았다(U-74).
    - A2: 본문 글만 「손이 먼저 정리 단추로 간다.」로 고쳤다. 정리는 원래 한 번 누르기이고 집 화면의 포지션 줄은 없다. 꼬리는 그대로 돈다.
    - A3a(`vm/trade.ts` `chartWins`, `skilltree.ts` `longChartSec`, `Trade.tsx` 의 창 단추, `lite/liteTrade.css` `.pt-zoom`): 차트 칸 왼쪽 아래 단추로 2분, 30초, 긴 창(120초 + 꼬리, 상한 480초)을 돈다. 단추는 차트 위에 얹을 뿐이라 차트 크기는 그대로다(U-76). 나무 화면의 꼬리 글(「더 길게 보는 창이 생긴다(2분 + 상한 8분).」)과 엔딩 LE23 의 한 줄이 이제 참이다.
35. **C4 가 지운 몫은 갚은 돈이 아니다.** `repaid.*`, `repaidGross.*` 에 넣지 않고 통계 `writeOff` 에 따로 센다. 그래서 같은 빚을 다 갚아도 금박 도장이 그만큼 덜 찍힐 수 있다. 돌발 딜 `credit_trim`(그 돈을 갚고 한도를 반납한다)에는 지움을 붙이지 않았다. 따로 맺는 약속이고 이자 면제가 그 딜의 몫이다.
36. **B2 로 얹은 돈이 남은 판은 정리할 때까지 반 익절(A1)이 막힌다.** 한 번 버티기와 같은 규칙이다. 오소리 몫이 든 판은 반으로 나누지 않는다.
37. **까마귀 선이자를 20%(U-71)로 맞췄다.** 소개로 빌리는 길(`liteRefer.ts`)이 `lenders.json` 의 40%를 읽었다. 직접 빌릴 때와 같은 엔진 값(`upfrontBase`)을 읽게 했고, 빚의 유혹 장면이 받은 돈을 셀 때의 대체 값(`lite/liteBeats.ts`), `lite.json` 의 `_docLoans`, `lenders.json` 의 `upfront` 도 0.2로 맞췄다. 까마귀의 소개 줄은 금액을 받아 쓰므로 저절로 「손에 1,500, 장부엔 1,875.」가 된다. 시험 네 곳의 기대값을 고쳤다.
38. **가운데점 둘을 쉼표로 바꿨다.** 리딩방 카드 부제(`lite/ExpansionCards.tsx`), 청산 환급 기록(`engine/futures.ts`, 사건 기록이라 화면에는 나오지 않는다). 단추 아래 띠(`proto.css` 스티커 단추의 안쪽 그림자)는 그림체 §11 의 스티커 단추로 일부러 넣은 꼴이라 그대로 둔다.

## 검증

- 묶음마다 작업 사본에서 타입 검사, 전체 시험, 빌드, 랭킹 서버 시험을 돌리고, 공유 폴더에 넣은 뒤 타입 검사와 전체 시험을 다시 돌린다. 첫 묶음을 넣은 뒤: 시험 파일 116개, 시험 1,591개 통과.
- 화면 견주기: 접기 전 빌드와 접은 뒤 빌드를 같은 시계, 같은 난수로 실제 브라우저(390x844)에서 돌려 화면의 DOM 을 글자 그대로 견준다. 27개 장면, 70개쯤의 순간(방향과 배율과 증거금 고르기, 출구 걸기, 진입, 추가 진입, 청산, 두 번째 판, 200배 발도장, 강제 청산, 익절, 정산, 대출 탭, 소개, 길잡이, 도입 만화)이 전부 같았다. 다른 것은 위 6번의 표시값과 자랑 카드 그림의 임시 주소뿐이다.
- 둘째 묶음: 작업 사본에서 타입 검사, 전체 시험(파일 120개, 시험 1,653개), 빌드, 랭킹 서버 시험(35개) 통과. 화면 견주기는 37개 장면, 115개 순간과 효과음 140개(차례와 이름)가 전부 같았다(자랑 카드 그림의 임시 주소는 견주기 전에 지운다). 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(1,653개) 다시 통과.
- 셋째 묶음: 작업 사본에서 타입 검사, 전체 시험(파일 120개, 시험 1,614개), 빌드, 랭킹 서버 시험(35개) 통과. 화면 견주기 37개 장면, 115개 순간, 효과음 140개가 전부 같고, 지운 선택자 856종을 115번의 순간마다 문서에 대 보아 걸린 요소가 0개다. 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(1,614개) 다시 통과.
- 넷째 묶음: 접은 장면 24개의 몸통을 옛 실효값과 구문 나무로 견주어 금리 인상 하나만 다르다(판단 16, 17). 작업 사본에서 타입 검사, 전체 시험(파일 121개, 시험 1,615개), 빌드, 랭킹 서버 시험(35개) 통과. 화면 견주기 37개 장면, 115개 순간(새 생, 소개, 까마귀 대출, 환생 뒤 둘째 생 포함), 효과음 140개가 전부 같다. 바꾼 두 줄(판단 17, 19)은 견주기 장면에 나오지 않아 시험으로만 본다. 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(1,615개) 다시 통과.
- 다섯째 묶음(3단계): 작업 사본에서 타입 검사, 전체 시험(파일 113개, 시험 1,266개. 정리 전은 121개, 1,615개), 빌드, 랭킹 서버 시험(35개) 통과. 한 틱 견주기는 판단 21. 화면 견주기는 37개 장면, 115개 순간, 효과음 140개를 두 기준에 대 보았다. 정리 전 빌드와는 11개 순간이 다르고 모두 환생 장면이다(좀비가 쓰던 난수가 빠져 다음 생의 사정 카드와 그 뒤 판이 바뀐다). 좀비 둘만 멈춘 정리 전 빌드와는 2개 순간만 다르고, 그 둘은 판단 31의 읽기 글 숫자다. 효과음은 둘 다 같다. 쓰지 않는 import 와 지역 변수 검사(`--noUnusedLocals`)에서 정리 전보다 새로 생긴 것은 없다(시험 파일의 import 하나가 생겨 지웠다). 랭킹 서버 타입 검사도 통과. 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(파일 113개, 시험 1,266개) 다시 통과.
- 여섯째 묶음(「맞춰서 바꾸기」, 판단 34~38): 작업 사본에서 타입 검사, 전체 시험(파일 115개, 시험 1,280개), 빌드, 랭킹 서버 시험(35개)과 타입 검사 통과. `--noUnusedLocals` 에서 새로 생긴 것은 없다. 한 틱 견주기(씨앗 60개 × 3,000걸음): 새 효과를 모두 끈 빌드는 바로 앞 엔진과 같다. 켠 빌드와 처음 갈리는 곳은 세 씨앗 모두 까마귀 소개의 장부 금액이다(7,500 → 5,625 등). B2만 켜면 한 씨앗에서 전화로 넣은 판에 오소리 몫이 붙고, C4만 켜면 두 씨앗에서 「전부 갚기」로 오소리 빚을 끝낼 때 50만 대신 479,721을 내고 20,279가 지워진다(빌린 돈 줄 20만은 다 낸다). 화면 견주기 37개 장면, 115개 순간, 효과음 140개: 10개 순간이 다르고 모두 까마귀 선이자다. 장부가 625, 1,250 줄어 정산 몫으로 남겨 둘 돈(「정산 빼고 전부」)이 50, 100 줄고, 끝 만화의 빚이 609,200에서 607,950이 된다. 효과음은 같다. 초봉 차트 단추는 나무를 켠 버리는 빌드로 찍어 자리(차트 칸 왼쪽 아래, 차트 크기 그대로)와 2분, 30초, 긴 창(Lv3 에서 5.1분) 돌기를 보았다. 나무 화면의 A2, A3a, B2, C4 글도 거기서 보았다. 공유 폴더에 넣은 뒤 타입 검사와 전체 시험(파일 115개, 시험 1,280개) 다시 통과.

## 손대지 않은 것

- 닿지 않지만 본편 것이 아닌 파일: `src/engine/clock.ts`, `src/ui/proto/lite/LeverageNote.tsx`, `src/ui/proto/lite/usePortraitFade.ts`, `src/ui/proto/img/v6/hero/sheets/manifest.json`
- `src/engine/feed/flyV1.ts`: 게임 화면은 쓰지 않지만 랭킹 서버(`ranking/src/flyVersions.ts`)가 옛 기록을 검증할 때 쓴다. 지우면 안 된다.
- 본편을 지우기 전부터 아무도 부르지 않던 화면 내보내기 28개와 HEAD 에서도 쓰지 않던 CSS 클래스 80개(판단 13)
- 옛 이름이 든 채 닿지 않는 꼬리표와 엔딩 실마리(판단 20)
- 그림 파일 전부(안 쓰는 그림 목록은 작업 끝에 붙인다). 넷째 묶음 뒤로 부르는 곳이 없어진 그림: `src/ui/proto/img/v5/c_snake.webp`(독사 대부 전신, 까마귀 그림이 그 자리를 대신한다)
- 본편을 지우기 전부터 이름을 부르는 곳이 없던 그림 42개(소스의 이름과 glob 으로 찾았다): `src/ui/proto/img/` 의 `hero_phone.webp`, `hero_side.png`, `hero_sit.png`, `manga/m3.webp`, `manga/m6.webp`, `manga/m7.webp`, `manga/t_viper.webp`, `ui/` 의 19개(`bg_desk`, `board_chart`, `btn_long`, `btn_long_down`, `btn_short`, `btn_short_down`, `chip_on`, `coin_plate`, `coin_plate_on`, `info_card`, `knob_acorn`, `panel_note`, `peg`, `plaque_header`, `plaque_result`, `ruler_track`, `screen_paper`, `tab_map`, `tab_phone`), `v5/` 의 `c_hero_*` 11개, `v6/hero/` 의 `dazed_watch.webp`, `run_strip.webp`, `gif/calm_to_cold_sweat.gif`, `gif/dazed_watch.gif`, `gif/dazed_watch.png`. 3단계로 부르는 곳이 없어진 그림은 없다.
- 본편을 지우기 전부터 읽는 곳이 없던 본편 아닌 자료 칸(판단 30)과 쓰는 곳이 없던 엔진 함수(`save.ts` 의 `memoryAdapter`, `preferencesAdapter` 등, 판단 13)
- 코인 빚 줄을 가리키는 옛 이름: `ledger.ts`, `text.ts` 의 변수와 키 `momLeft`, `'mom'`. 화면 글은 「코인 빚」이다. `lenders.json` 의 까마귀 자리(shark2) 이름 「뒷골목 독사 대부」는 엔진의 사건 기록과 화면에 오르지 않는 알림 글에만 쓰인다(판단 20과 같이 둔다).
