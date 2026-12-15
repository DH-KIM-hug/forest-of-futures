// 집 화면 그림 한 곳(U-33·U-34): 이름 → 그림 파일. 새 그림이 오면 여기에 한 줄만 더한다.
// 줄이 없는 이름은 화면이 예전 SVG 그림(art.tsx)으로 그린다. 원본은 docs/art/v5/golden/, 여기 것은 웹용으로 줄인 사본(webp)이다.
import homeStump from './img/home_stump.webp';
import heroPhone from './img/v6/hero/calm.webp';
import heroNear from './img/v6/hero/cold_sweat.webp';
import blinkCalm from './img/v6/hero/blink_calm.webp';
import blinkEmpty from './img/v6/hero/blink_empty.webp';
import floorPatch from './img/floor_patch.webp';
import trophyFrame from './img/trophy_frame.webp'; // 회차 13: 벽의 최고의 판 액자(종이 칸은 비어 있고 글은 화면이 얹는다). 원본 docs/art/v5/raw/trophy_frame.png

// 회차 3 그림(U-40): docs/art/v5/raw/ → img/v5/*.webp (docs/art/v5/mkweb_art.py)
import bCollector from './img/v5/b_collector.webp';
import bBoss from './img/v5/b_boss.webp';
import bWeasel from './img/v5/b_weasel.webp';
import bRaccoon from './img/v5/b_raccoon.webp';
import bOwl from './img/v5/b_owl.webp';
import bSnake from './img/v5/b_snake.webp';
import bCrow from './img/v5/b_crow.webp';
import cCollector from './img/v5/c_collector.webp';
import cBoss from './img/v5/c_boss.webp';
import cWeasel from './img/v5/c_weasel.webp';
import cRaccoon from './img/v5/c_raccoon.webp';
import cOwl from './img/v5/c_owl.webp';
import cHeroEmpty from './img/v6/hero/empty.webp';
import cHeroWalk from './img/v6/hero/walk.webp';
import cHeroSad from './img/v6/hero/wailing.webp';
import cHeroHappy from './img/v6/hero/elation.webp';
import iWallet from './img/v5/i_wallet.webp';
import iGoldcoin from './img/v5/i_goldcoin.webp';
import pOffice from './img/v5/p_office.webp';
import pCapital from './img/v5/p_capital.webp';
import pBank from './img/v5/p_bank.webp';
import pAlley from './img/v5/p_alley.webp';
import mVillage from './img/v5/m_village.webp';
import sPrologue from './img/v5/s_prologue.webp';
import eBankrupt from './img/v5/e_bankrupt.webp';
import eRetire from './img/v5/e_retire.webp';
// 회차 4 그림(U-41): docs/art/v5/mkweb_art4.py
import cHeroWalkEmpty from './img/v6/hero/walk_empty.webp';
import cHeroFrozen from './img/v6/hero/dazed.webp';
import eRetire1 from './img/v5/e_retire1.webp';
import eRetire2 from './img/v5/e_retire2.webp';
import eRetire4 from './img/v5/e_retire4.webp';
import mVillage2 from './img/v5/m_village2.webp';
// 회차 5b 그림(U-43): docs/art/v5/mkweb_art5.py — 걷는 주인공
import cHeroWalkBack from './img/v6/hero/walk_back.webp';
import cHeroWalkFront from './img/v6/hero/walk_front.webp';
// 걷기 둘째 걸음(U-46: 반대 발, mkweb_art6.py 가 첫 걸음과 같은 판 · 같은 크기로 맞춘다)
import cHeroWalkBackB from './img/v6/hero/walk_back_b.webp';
import cHeroWalkFrontB from './img/v6/hero/walk_front_b.webp';
import cHeroWalkEmptyB from './img/v6/hero/walk_empty_b.webp';
// 두꺼비 점집(U-89): docs/art/v6/shop/raw/ → img/v6/shop/*.webp (docs/art/v6/shop/mkweb_shop.py)
import bToad from './img/v6/shop/b_toad.webp';
import bToadHappy from './img/v6/shop/b_toad_happy.webp';
import bToadSigh from './img/v6/shop/b_toad_sigh.webp';
import pShop from './img/v6/shop/p_shop.webp';
import tBack from './img/v6/shop/t_back.webp';
import tWealth from './img/v6/shop/t_wealth.webp';
import tWard from './img/v6/shop/t_ward.webp';
import tLife from './img/v6/shop/t_life.webp';
import tComeback from './img/v6/shop/t_comeback.webp';
import tInterest from './img/v6/shop/t_interest.webp';
import tBarn from './img/v6/shop/t_barn.webp';

export type SpriteId =
  | 'home' //      집 그림(바닥 전체). 집 단계별 그림이 생기면 HOME_BY_LEVEL 에
  | 'hero' //      주인공(폰을 보는 자세)
  | 'heroEmpty' // 주인공: 빈손(폰을 받기 전)
  | 'heroWalk' //  주인공: 걷는다(프롤로그 · 잃는 중에 서성일 때)
  | 'heroSad' //   주인공: 주저앉았다(청산 직후)
  | 'heroHappy' // 주인공: 폰을 치켜들었다(크게 따는 중)
  | 'heroNear' //  주인공: 청산 임박(식은땀)
  | 'trophyFrame' // 벽에 거는 나무 액자(가운데 빈 종이, 오른쪽 아래 도토리 메달)
  | 'floorPatch' // 집 바닥 덮개
  | 'collector' | 'boss' | 'weasel' | 'raccoon' | 'owl' | 'viper' | 'snake' //       컷인 반신(snake = 라이트에서 까마귀 사장의 추심원 독사, U-65)
  | 'cCollector' | 'cBoss' | 'cWeasel' | 'cRaccoon' | 'cOwl' | 'cViper' // 전신(집 · 지도의 가게)
  | 'wallet' //    콜드월렛 기기
  | 'goldcoin' //  황금 실물 도토코인(옛 나무의 화폐 그림)
  | 'pOffice' | 'pCapital' | 'pBank' | 'pAlley' // 가게 안(지도에서 들렀을 때)
  | 'village' //   지도 바탕
  | 'prologue' //  프롤로그: 해 질 녘의 나무 밑동 집
  | 'endBankrupt' | 'endRetire' // 엔딩 사진
  | 'heroWalkEmpty' // 주인공: 빈손으로 걷는다(프롤로그)
  | 'heroFrozen' //   주인공: 굳었다(청산이 흔들리는 폭 안 · 청산 임박)
  | 'endRetire1' | 'endRetire2' | 'endRetire4' // 은퇴 엔딩 넷의 사진(END-R01~R04)
  | 'heroWalkBackB' | 'heroWalkFrontB' | 'heroWalkEmptyB' // 걷기 둘째 걸음(U-46)
  | 'heroWalkBack' | 'heroWalkFront' //   주인공: 멀어지며 걷는다(등) · 다가오며 걷는다(앞). 빈손
  | 'toad' //      컷인 반신: 두꺼비 점쟁이(U-89)
  | 'toadHappy' | 'toadSigh' // 두꺼비 표정 둘: 흐뭇함(보라를 받을 때), 한숨(복채가 모자랄 때)
  | 'shop' //      두꺼비 점집 안(점집 화면 위)
  | 'tBack' | 'tWealth' | 'tWard' | 'tLife' | 'tComeback' | 'tInterest' | 'tBarn' // 부적 뒷면, 앞면 여섯(효과마다 하나, 등급 테두리는 CSS)
  | 'village2'; //    지도 바탕: 빈터 다섯(조합 · 사무소 · 캐피탈 · 집 · 뒷골목)이 떨어져 있어 누를 수 있다

/** src = 파일, w·h = 그림 비율(가로/세로를 재는 데만 쓴다). n = 띠 그림의 칸 수(w·h 는 한 칸) */
export interface Sprite { src: string; w: number; h: number; n?: number }

export const SPRITES: Partial<Record<SpriteId, Sprite>> = {
  home: { src: homeStump, w: 992, h: 1586 },
  hero: { src: heroPhone, w: 166, h: 220 },
  floorPatch: { src: floorPatch, w: 270, h: 270 },
  trophyFrame: { src: trophyFrame, w: 300, h: 242 },
  collector: { src: bCollector, w: 433, h: 420 },
  boss: { src: bBoss, w: 396, h: 420 },
  weasel: { src: bWeasel, w: 254, h: 420 },
  raccoon: { src: bRaccoon, w: 403, h: 420 },
  owl: { src: bOwl, w: 361, h: 420 },
  viper: { src: bCrow, w: 426, h: 420 }, // 불법 사채는 까마귀 사장(U-65): 엔진 자리는 viper 그대로
  snake: { src: bSnake, w: 387, h: 420 },
  cCollector: { src: cCollector, w: 269, h: 300 },
  cBoss: { src: cBoss, w: 267, h: 300 },
  cWeasel: { src: cWeasel, w: 160, h: 300 },
  cRaccoon: { src: cRaccoon, w: 249, h: 300 },
  cOwl: { src: cOwl, w: 227, h: 300 },
  cViper: { src: bCrow, w: 426, h: 420 },
  heroEmpty: { src: cHeroEmpty, w: 226, h: 300 },
  heroWalk: { src: cHeroWalk, w: 233, h: 300 },
  heroSad: { src: cHeroSad, w: 233, h: 300 },
  heroHappy: { src: cHeroHappy, w: 270, h: 300 },
  wallet: { src: iWallet, w: 193, h: 220 },
  goldcoin: { src: iGoldcoin, w: 211, h: 220 },
  pOffice: { src: pOffice, w: 780, h: 1386 },
  pCapital: { src: pCapital, w: 780, h: 1247 },
  pBank: { src: pBank, w: 780, h: 1386 },
  pAlley: { src: pAlley, w: 780, h: 1247 },
  village: { src: mVillage, w: 780, h: 1386 },
  prologue: { src: sPrologue, w: 780, h: 1386 },
  endBankrupt: { src: eBankrupt, w: 640, h: 640 },
  endRetire: { src: eRetire, w: 640, h: 640 },
  heroWalkEmpty: { src: cHeroWalkEmpty, w: 243, h: 300 },
  heroNear: { src: heroNear, w: 245, h: 300 },
  heroFrozen: { src: cHeroFrozen, w: 216, h: 300 },
  endRetire1: { src: eRetire1, w: 640, h: 640 },
  endRetire2: { src: eRetire2, w: 640, h: 640 },
  endRetire4: { src: eRetire4, w: 640, h: 640 },
  village2: { src: mVillage2, w: 780, h: 1385 },
  heroWalkBack: { src: cHeroWalkBack, w: 198, h: 300 },
  heroWalkFront: { src: cHeroWalkFront, w: 229, h: 300 },
  heroWalkBackB: { src: cHeroWalkBackB, w: 198, h: 300 },
  heroWalkFrontB: { src: cHeroWalkFrontB, w: 229, h: 300 },
  heroWalkEmptyB: { src: cHeroWalkEmptyB, w: 243, h: 300 },
  toad: { src: bToad, w: 545, h: 420 },
  toadHappy: { src: bToadHappy, w: 549, h: 420 },
  toadSigh: { src: bToadSigh, w: 497, h: 420 },
  shop: { src: pShop, w: 780, h: 585 },
  tBack: { src: tBack, w: 111, h: 160 },
  tWealth: { src: tWealth, w: 96, h: 160 },
  tWard: { src: tWard, w: 96, h: 160 },
  tLife: { src: tLife, w: 96, h: 160 },
  tComeback: { src: tComeback, w: 94, h: 160 },
  tInterest: { src: tInterest, w: 94, h: 160 },
  tBarn: { src: tBarn, w: 94, h: 160 },
};
/** 컷인에 나오는 사람 → 반신 그림 */
export const BUST_OF: Partial<Record<string, SpriteId>> = { collector: 'collector', boss: 'boss', weasel: 'weasel', raccoon: 'raccoon', owl: 'owl', viper: 'viper', snake: 'snake', toad: 'toad' };
/** 집 단계(run.house)별 집 그림. 지금은 전부 나무 밑동 집 하나. */
export const HOME_BY_LEVEL: Sprite[] = [SPRITES.home!];

export const sprite = (id: SpriteId): Sprite | null => SPRITES[id] ?? null;

// ── 눈 감은 그림(U-43): 눈 뜬 그림 위에 겹쳐 잠깐 보인다(눈 둘레만 든 그림이라 바꿔 껴도 테두리가 안 떤다). 파일이 있는 것만 깜빡인다 ──
const BLINK_FILES = import.meta.glob('./img/v5/blink_*.webp', { eager: true, import: 'default' }) as Record<string, string>;
const BLINK_STEM: Partial<Record<SpriteId, string>> = { cCollector: 'c_collector', cWeasel: 'c_weasel', cRaccoon: 'c_raccoon', cOwl: 'c_owl' };
/** 그 그림의 눈 감은 겹(없으면 null) */
export const blinkOf = (id: SpriteId): string | null => {
  if (id === 'hero') return blinkCalm;
  if (id === 'heroEmpty') return blinkEmpty;
  const stem = BLINK_STEM[id];
  return stem ? BLINK_FILES[`./img/v5/blink_${stem}.webp`] ?? null : null;
};

export const STRIDE = 0.3;
/** 글라이드(거리 dist, 키 h, 걸리는 초 dur)에 맞는 한 쌍(두 걸음)의 길이(초). 걸음 수는 거리 ÷ 보폭을 반올림(적어도 2), 빠르기는 4~7 걸음/초 안 */
export function walkPeriod(dist: number, h: number, dur: number): number {
  const steps = Math.max(2, Math.round(dist / Math.max(1, h * STRIDE)));
  const rate = Math.min(7, Math.max(4, steps / Math.max(0.1, dur)));
  return 2 / rate;
}
