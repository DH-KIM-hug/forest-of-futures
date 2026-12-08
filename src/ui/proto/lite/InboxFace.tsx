// 문자함의 얼굴: 보낸 이마다 동그란 얼굴 하나. 반신 그림이 있는 이는 그 얼굴을 오려 쓰고, 없는 이는 글자 하나.
import bBoss from '../img/v5/b_boss.webp';
import bCollector from '../img/v5/b_collector.webp';
import bCrow from '../img/v5/b_crow.webp';
import bRaccoon from '../img/v5/b_raccoon.webp';
import bWeasel from '../img/v5/b_weasel.webp';

/** 보낸 이 → 반신 그림과 얼굴 자리(그림에서 얼굴이 있는 곳 %) */
const BUST: Record<string, { src: string; pos: string; size: string }> = {
  boss: { src: bBoss, pos: '38% 10%', size: '170%' },
  collector: { src: bCollector, pos: '38% 8%', size: '160%' },
  teller: { src: bRaccoon, pos: '48% 14%', size: '165%' },
  crow: { src: bCrow, pos: '34% 12%', size: '175%' },
  weasel: { src: bWeasel, pos: '50% 5%', size: '150%' },
};
/** 그림이 없는 이의 글자와 바탕 */
const MARK: Record<string, { t: string; bg: string }> = {
  frx: { t: 'F', bg: '#DCE8D2' },
  unknown: { t: '?', bg: '#E4E0D6' },
  gone: { t: '?', bg: '#D8D4CC' },
  bot1: { t: '햄', bg: '#F6DDB4' },
  bot2: { t: '토', bg: '#F3D0D6' },
  bot3: { t: '오', bg: '#CFE3EE' },
  me: { t: '다', bg: '#F4C98A' },
  sys: { t: '!', bg: '#E4E0D6' },
};

export function Face({ who, size = 28 }: { who: string; size?: number }) {
  const b = BUST[who];
  const style = { width: size, height: size };
  if (b) return <i className="pi-face" data-face={who} aria-hidden="true" style={{ ...style, backgroundImage: `url(${b.src})`, backgroundPosition: b.pos, backgroundSize: b.size }} />;
  const m = MARK[who] ?? MARK.unknown;
  return <i className="pi-face mark" data-face={who} aria-hidden="true" style={{ ...style, background: m.bg, fontSize: Math.round(size * 0.5) }}>{m.t}</i>;
}

/** 봉투(문자함의 표시). 그림 아이콘이 생기기 전까지 선으로 그린다 */
export function Envelope({ size = 24 }: { size?: number }) {
  return (
    <svg className="pi-env" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2.5" y="5" width="19" height="14" rx="2.5" fill="#FFF8E4" stroke="#4A3B2A" strokeWidth="1.8" />
      <path d="M3.5 7l8.5 6.5L20.5 7" fill="none" stroke="#4A3B2A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
