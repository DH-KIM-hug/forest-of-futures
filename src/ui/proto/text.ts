// 시제품의 사람, 장소 이름과 대사(docs/gdd/LITE_MANGA.md). 숫자는 엔진 값을 받아 끼운다.
// 게임은 라이트 하나다(U-75): 다로미는 오소리 사무소 돈 30만으로 날다람쥐코인을 샀다가 반 토막을 맞았다. 엄마 이야기는 없다(U-74).
// 불법 사채는 까마귀 사장의 반짝 전당포다(U-65).
import type { Line, Who } from './protoStore';
import type { TipArgs } from './guide';
import { josa } from '../../engine/util';
import { SAVINGS } from '../../engine/liteFruit';

export const COLLECTOR_NAME = '오소리 추심원';
export const BOSS_NAME = '오소리 대부';

export const WHO_NAME: Record<Who, string> = {
  collector: COLLECTOR_NAME, boss: BOSS_NAME, weasel: '족제비 상인', hero: '다로미', sms: '문자', note: '',
  raccoon: '창구 너구리', viper: '까마귀 사장', owl: '부엉이 지점장', news: '도토리일보', snake: '독사 추심원', toad: '두꺼비 점쟁이',
};

/** 돈줄의 이야기 쪽 이름(엔진 채권처 id → 가게와 사람). 데이터의 채권처 이름과 다르다. 불법 사채(shark2)는 엔진 자리 그대로, 이름과 얼굴만 까마귀다 */
export const PLACE: Record<string, { name: string; npc: string }> = {
  shark1: { name: '오소리 사무소', npc: '오소리 대부' },
  capital: { name: '숲속 캐피탈', npc: '창구 너구리' },
  bank: { name: '숲속중앙조합', npc: '부엉이 지점장' },
  shark2: { name: '반짝 전당포', npc: '까마귀 사장' },
};

const n = (x: number) => Math.round(x).toLocaleString('ko-KR');
const man = (x: number) => (x % 10000 === 0 ? `${x / 10000}만` : n(x));
const won = (x: number, a: string, b: string) => josa(n(x), a, b);
const L = (who: Who, text: string, mood?: Line['mood']): Line => ({ who, text, mood });
/** 두 판 손실 장면의 대사. 마지막 줄의 현금은 그 줄이 뜰 때 읽는다(장면이 대기열에 있는 동안 정산이 돌아도 맞게) */
export function lossRunLines(o: { sum: number; spins: number | null; due: number }, cashNow: () => number): Line[] {
  const at = (cash: number) => STORY.lossRun({ ...o, cash });
  const first = at(Math.floor(cashNow()));
  const last = first.length - 1;
  return first.map((l, i) => (i === last ? { ...l, textOf: () => at(Math.floor(cashNow()))[last].text } : l));
}

/** 가문이 처음 빚을 다 갚은 날(U-89)부터 까마귀가 먼저 문자를 보낸다. 2막의 새 생도 이 문자로 연다 */
export const CROW_WELCOME = '[반짝 전당포] 깨끗한 신용 축하드립니다. 반짝 전당포는 언제든 열려 있습니다.';

/** 다 갚은 장면 끝의 영수증: 오소리 대부의 완납 선물 한 줄, 까마귀의 문자, 다음 도장까지 남은 돈 */
export function receiptLines(debtFreeCash: number): Line[] {
  const left = SAVINGS[0].at - Math.floor(debtFreeCash);
  const lines = [L('note', '완납 영수증을 받았다.'), L('boss', '완납 손님 전용 단추요. 이제 선수시네.'), L('sms', CROW_WELCOME)];
  if (left > 0) lines.push(L('note', `다음 도장까지 ${man(left)} 도토리.`));
  return lines;
}
/** 빚 없는 생에서 모은 돈이 고비를 넘었다: 영수증의 도장 */
export const savingsLines = (k: number): Line[] => [L('note', `영수증에 도장. ${SAVINGS[k].name}.`)];

// 말투: 추심원은 용건부터, 금액은 정확하게. 오소리 대부는 반쯤만 답하고 언성을 높이지 않는다. 까마귀 사장은 반말로 숫자를 말한다.
export const STORY = {
  /** 빌린 뒤 첫 정산 */
  firstSettle: (interest: number, A: TipArgs): Line[] => [
    L('collector', `이자 ${n(interest)}, 생활비 ${n(A.living)}. 받았어요. 다음 종 칠 때 또 와요.`),
    L('hero', '1분마다 오는 거예요?'),
    L('collector', '네. 1분마다요.', 'flat'),
  ],
  /** 다음 생의 첫 정산 */
  rebornSettle: (interest: number): Line[] => [L('collector', `이자 ${n(interest)} 받았어요. 표정 보니 이거 처음 아니시네요.`)],
  settleWin: (interest: number): Line[] => [L('collector', `이자 ${n(interest)} 받았습니다. 영수증 문 옆에 둘게요.`, 'smile')],
  /** 첫 상환 */
  repay: (): Line[] => [
    L('boss', '받았어요. 원금 갚은 영수증이에요. 이게 제일 귀한 종이예요.', 'smile'),
    L('hero', '처음 받아 보는 종이예요.'),
  ],
  /** 마지막 상환: 추심원이 장부를 덮는다. 고르는 단추는 watch.ts 가 붙인다 */
  clear: (): Line[] => [
    L('note', '추심원이 장부를 덮는다.'),
    L('collector', '완납입니다.', 'flat'),
    L('hero', '…한 거래만 더 할까.'),
  ],
  /** [계속 산다]를 고른 뒤 */
  act2Hook: (): Line[] => [
    L('sms', '[FRX 숲거래소] 빚 없는 고객님께만 드리는 혜택. 200배 무료 체험 쿠폰 ♥'),
    L('hero', '…이걸로 시작했었지.'),
  ],

  // ── 세상이 반응한다. 아래 장면은 전부 실제로 일어난 일(엔진 값)에 붙는다 ──
  /** 빌린 뒤에 이자를 못 낸 정산: 얼마가 모자라는지, 다음은 끝이라는 것 */
  overdue: (o: { interest: number; nth: number; living?: number; locked?: number; livingCapital?: number; short?: number; lender?: string }): Line[] => {
    const short = Math.max(1, Math.round(o.short ?? o.interest));
    return [
      L('collector', `다시 세 봐도 ${n(short)} 모자라요.${o.nth > 1 ? ` 연체 ${o.nth}번째예요.` : ''}`, 'flat'),
      // 돈이 없어서가 아니라 거래에 묶여 있어서 못 낸 정산: 그렇다고 말해 준다
      ...(o.locked && o.locked >= short ? [L('collector', `${won(o.locked, '은', '는')} 거래에 걸려 있잖아요. 그건 못 받아요.`, 'flat')] : []),
      L('collector', '못 받은 건 원금에 얹었어요.', 'flat'),
      // 생활비를 숲속 캐피탈이 대신 냈다: 대납 영수증 한 장
      ...(o.livingCapital ? [L('note', `영수증: 미납 생활비 ${n(o.livingCapital)}, 숲속 캐피탈에 갚을 돈.`)] : []),
      // 가져갈 집도 지갑도 설비도 없다(라이트): 다음은 끝이다
      L('collector', '이젠 가져갈 것도 없네요. 한 번 더 밀리면 그날로 끝이에요.', 'flat'),
    ];
  },
  /** 마진콜 전화(완납 선물, kit.ts) */
  marginCall: (o: { name: string; dir: 1 | -1; lev: number; broke: boolean }): Line[] => [
    L('boss', `오소리예요. ${o.name} 켜 보세요.`, 'smile'),
    L('boss', `${o.dir === 1 ? '롱' : '숏'} ${o.lev}배로 거신 거, 조금만 더 밀리면 청산이에요.`, 'smile'),
    L('boss', o.broke ? '아… 지금은 보탤 돈이 없군요. 예, 끊을게요.' : '증거금 보태실래요?', 'smile'),
  ],
  /** 금리 인상: 이자가 얼마에서 얼마가 되는지 */
  rateHike: (o: { text: string; from: number; to: number; times: number; fixed?: number }): Line[] => [
    L('news', o.text),
    // 사건은 예고 다음 정산이 끝난 뒤부터 붙는다(engine events.ts decayEffects): 다음 한 번은 그대로다
    L('collector', `이번엔 ${n(o.from)} 그대로 준비하세요. 그다음 ${o.times}번은 ${n(o.to)}씩이에요.`, 'flat'),
    // 코인 빚(처음 30만)은 고정금리다
    ...(o.fixed ? [L('collector', '코인 빚은 그대로예요. 처음부터 금리를 정해 둔 거라서요.', 'flat')] : []),
  ],
  // ── FRX 숲거래소 오픈 기념 수수료 무료(2026-12-08: 정산 60번 → 첫 10거래) ──
  /** 진짜 시세로 거래를 시작할 때 오는 문자(생마다 한 번, 새 생은 새 계좌다) */
  feeEventSms: (o: { left: number; reborn: boolean }): Line[] => [
    L('sms', `[FRX 숲거래소] 새 계좌가 열렸어요 ♥ 앞으로 ${o.left}거래는 수수료 무료.`),
    L('hero', o.reborn ? `이 문자, 또 ${o.left}번 공짜네.` : '무료라는 글씨가 금액보다 크네.'),
  ],
  /** 한 판에 넣은 돈만큼 넘게 땄다(ROE +100% 이상, 이번 생 처음, 11-28 결정): 추심원 → 다로미. 숫자는 전부 그 거래와 지금 살림의 것 */
  winClaim: (o: { first: string; pnl: number; spins: number | null; stampLeft: number | null; momLeft: number }): Line[] => [
    L('collector', o.first, 'smile'),
    L('hero', `+${n(o.pnl)}. 손가락 한 번이었다.`),
    // 금박 도장은 없다(U-62): 남은 오소리 빚을 그대로 말한다. 다 갚았으면 갚는 얘기는 빠진다
    ...(o.momLeft > 0 ? [L('hero', '지금 갚으면 다음번엔 덜 내겠지.'), L('hero', `오소리 빚 ${n(o.momLeft)} 남았다.`)] : []),
  ],
  /** 넣은 돈만큼 넘게 딴 판(ROE +100% 이상)이 두 판 연달아(이번 생에 한 번, 11-28 결정) */
  winRun: (o: { sum: number; stampPct: number | null }): Line[] => [
    L('boss', `두 거래 합쳐 +${won(o.sum, '이네요', '네요')}. 장부 펴 놓을까요?`, 'smile'),
    L('hero', '첫 거래 끝났을 땐 갚으려고 했는데.'),
  ],
  /** 넣은 돈의 반 넘게 잃은 판(ROE −50% 이하, 청산 포함)이 두 판 연달아(이번 생에 한 번, 11-28 결정) */
  lossRun: (o: { sum: number; spins: number | null; cash: number; due: number }): Line[] => [
    L('collector', `두 거래 손실이 ${won(o.sum, '이네요', '네요')}.`, 'flat'),
    // due = 다음 정산에 나갈 돈 전부(이자 + 생활비). 장면을 부른 문턱이 아니라 실제로 나가는 돈이다
    L('hero', o.cash >= o.due ? `${n(o.cash)} 남았다. 이번 정산은 낼 수 있어.` : `${n(o.cash)} 남았다. 이번 정산에 ${n(o.due)} 필요한데.`),
  ],
  /** 포지션을 든 채 처음 정산을 넘겼다: 무슨 일이 있었는지 한 줄(펀딩비는 없다) */
  carried: (o: { paid: number }): string => `현금에서 ${n(o.paid)} 납부. 포지션 유지.`,
  /** 무료 거래를 다 썼다(2026-12-08: 첫 10거래): 얼마를 아꼈는지, 이제 얼마를 내는지(숫자는 전부 실제 값). trades = 쓴 무료 거래 수 */
  feeEventEnd: (o: { ratePct: number; trades: number; saved: number; lev: number }): Line[] => [
    L('sms', `[FRX 숲거래소] 무료 ${o.trades}거래를 다 쓰셨어요. 다음 주문부터 수수료 ${o.ratePct}%.`),
    L('sms', `아낀 수수료 ${n(o.saved)}. 이용해 주셔서 고마워요 ♥`),
    L('hero', `${o.lev}배면 들어갈 때마다, 나올 때마다 넣은 돈의 ${+(o.ratePct * o.lev).toFixed(2)}%씩 나가네.`),
  ],
  /** 빚 없는 생을 이어 가는 동안 모은 돈의 고비 */
  /** 소개(U-65): 못 낸 돈을 다음 돈줄이 대신 냈다. 오소리 추심원이 캐피탈을, 캐피탈 너구리가 까마귀를. 연체가 아니다 */
  refer: (o: { from: 'shark1' | 'capital'; to: 'capital' | 'shark2'; paid: number; signed: number; first: boolean }): Line[] => o.from === 'shark1' ? [
    L('collector', `${n(o.paid)} 모자라네요. 괜찮아요, 좋은 데 소개해 드릴게요.`, 'smile'),
    L('note', `영수증: 숲속 캐피탈에서 빌려 오소리에 냈다.`),
  ] : [
    L('raccoon', `어머, ${n(o.paid)} 밀리셨네요. 반짝이는 거 좋아하는 분 아세요? 소개해 드릴게요.`, 'smile'),
    L('viper', `까악. 서류는 내가 다 했어. 손에 ${n(o.paid)}, 장부엔 ${n(o.signed)}.`, 'smile'),
    L('snake', '사장님 몫은 내가 걷는다. 1분마다.', 'flat'),
    L('note', `영수증: 반짝 전당포에서 빌려 캐피탈에 냈다.`),
  ],
  /** 숲속 캐피탈에서 처음 빌렸다(창구 너구리) */
  capitalIntro: (o: { amount: number; ratePct: number }): Line[] => [
    L('raccoon', `네, ${man(o.amount)} 들어갔어요. 금액 맞는지 한번 봐 주세요.`, 'smile'),
    L('raccoon', `1분마다 ${n(Math.ceil((o.amount * o.ratePct) / 100 - 1e-9))}씩 빠져요. 밀리시면 반짝이는 거 좋아하는 분 소개해 드려요.`, 'smile'),
  ],
  /** 반짝 전당포의 처음: 까마귀 사장이 조건부터 말한다(까마귀는 소개로만 안다) */
  viperOffer: (o: { unit: number; got: number; ratePct: number }): Line[] => [
    L('viper', `까악. 세 봐. 손에 쥐는 건 ${josa(man(o.got), '이야', '야')}.`, 'flat'),
    L('hero', `여기엔 ${josa(man(o.unit), '이라고', '라고')} 적혔는데요.`),
    L('viper', `반짝이 수수료 ${man(o.unit - o.got)} 먼저 떼. 이자는 1분마다 ${o.ratePct}%.`, 'flat'),
    L('snake', '여긴 소개해 줄 데 없다. 한 번 밀리면 내가 간다.', 'flat'),
  ],
  owlRefuse: (): Line[] => [L('owl', '담보로 잡으려면 본인 명의 집이 있어야 합니다.', 'flat'), L('owl', '지금 계신 오두막으로는 어렵습니다.', 'flat')],
  /** 오소리 장부(ledger.ts LedgerBeat): 갚아 나가는 길에 줄이 지워질 때마다 한마디. 엄마의 뒷이야기는 없다(2026-12-08 사용자: 「엄마 이야기 단서 이런건 없애요 별로임」) */
  ledger: (beat: string, o: { otherDebt: number; momLeft?: number }): Line[] => {
    switch (beat) {
      case 'firstCleared': return [L('boss', '새로 빌린 건 다 갚으셨어요. 이제 코인 빚만 남았네요.', 'smile')];
      case 'mom20': return [L('boss', o.momLeft ? `코인 빚 ${won(o.momLeft, '이', '가')} 남았어요. 반 토막보다는 작네요.` : '코인 빚 줄을 반쯤 그었어요.', 'smile')];
      case 'mom10': return [L('boss', '코인 빚이 십만 밑이에요. 이러다 진짜 갚겠어요.', 'smile')];
      default: return [
        L('note', '장부 마지막 줄에 붉은 도장. 「완납」.'),
        L('boss', '날다람쥐코인 사신 날부터 오늘까지, 다 끝났어요.', 'smile'),
        ...(o.otherDebt > 0 ? [L('hero', `다른 데 갚을 돈이 ${won(o.otherDebt, '이', '가')} 남았다.`)] : [L('hero', '이 종이, 액자에 넣을 거예요.')]),
      ];
    }
  },
};
