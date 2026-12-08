// 시제품 그림 부품: 와이어프레임 v3.1(wf.html)의 아이소 그림을 React SVG 로 옮겼다. 새 이미지 생성 없음.
// 규칙(§11): 아이소 2:1, 외곽선 #4A4640, 평면 파스텔, 왼쪽 위 빛(윗면 100%, 왼쪽 86%, 오른쪽 72%).
import { GIcon, iconHtml } from './icons';
import type { ReactNode } from 'react';

export const O = '#4A4640';
export const C = {
  grass: '#A9C77E', lot: '#BCD48E', forest1: '#6E9E63', forest2: '#7AA86B', dirt: '#D9B98A',
  wall: '#C9955C', floor: '#E3C08D', darkWood: '#9A6B45', stone: '#B9B4A6', cream: '#FBF3DC',
  paper: '#F3E7C6', card: '#FFF8E4', orange: '#F4B56A', red: '#C8553D', teal: '#2F7F86',
  gold: '#E8C24A', fur: '#D98F4E', dtc: '#B9834F', bth: '#8E79B8', mdt: '#E0B84A', sms: '#6C93C4', mint: '#9AD0C2', leaf: '#7FAE6A',
};
export const dk = (hex: string, k = 0.82): string => {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return `rgb(${(r * k) | 0},${(g * k) | 0},${(b * k) | 0})`;
};
type Pt = [number, number];
const pts = (p: Pt[]) => p.map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`).join(' ');

export const Poly = ({ p, fill, sw = 2.5, dash }: { p: Pt[]; fill: string; sw?: number; dash?: string }) => (
  <polygon points={pts(p)} fill={fill} stroke={O} strokeWidth={sw} strokeLinejoin="round" strokeDasharray={dash} strokeLinecap="round" />
);
/** 바닥 마름모. (cx, cy) = 앞 모서리(발밑), hw = 가로 반폭 */
export const Dia = ({ cx, cy, hw, fill, sw = 2.5, dash }: { cx: number; cy: number; hw: number; fill: string; sw?: number; dash?: string }) => (
  <Poly p={[[cx - hw, cy - hw / 2], [cx, cy], [cx + hw, cy - hw / 2], [cx, cy - hw]]} fill={fill} sw={sw} dash={dash} />
);
export const Cube = ({ cx, cy, hw, h, fill }: { cx: number; cy: number; hw: number; h: number; fill: string }) => (
  <g>
    <Poly p={[[cx - hw, cy - hw / 2], [cx, cy], [cx, cy - h], [cx - hw, cy - hw / 2 - h]]} fill={dk(fill, 0.86)} />
    <Poly p={[[cx, cy], [cx + hw, cy - hw / 2], [cx + hw, cy - hw / 2 - h], [cx, cy - h]]} fill={dk(fill, 0.72)} />
    <Poly p={[[cx - hw, cy - hw / 2 - h], [cx, cy - h], [cx + hw, cy - hw / 2 - h], [cx, cy - hw - h]]} fill={fill} />
  </g>
);
/** 지붕을 걷은 단면 집: 뒤쪽 벽 둘 + 바닥 */
export const Room = ({ cx, cy, hw, h, floor = C.floor, wall = C.wall, children }: { cx: number; cy: number; hw: number; h: number; floor?: string; wall?: string; children?: ReactNode }) => (
  <g>
    <Poly p={[[cx - hw, cy - hw / 2], [cx, cy - hw], [cx, cy - hw - h], [cx - hw, cy - hw / 2 - h]]} fill={wall} />
    <Poly p={[[cx, cy - hw], [cx + hw, cy - hw / 2], [cx + hw, cy - hw / 2 - h], [cx, cy - hw - h]]} fill={dk(wall, 0.88)} />
    <Dia cx={cx} cy={cy} hw={hw} fill={floor} />
    {children}
  </g>
);
export const Tent = ({ cx, cy, s = 1 }: { cx: number; cy: number; s?: number }) => (
  <g>
    <Poly p={[[cx - 60 * s, cy - 30 * s], [cx, cy], [cx, cy - 110 * s]]} fill="#D8A46A" />
    <Poly p={[[cx, cy], [cx + 60 * s, cy - 30 * s], [cx, cy - 110 * s]]} fill="#B98552" />
    <Poly p={[[cx - 12 * s, cy - 6 * s], [cx, cy], [cx, cy - 40 * s], [cx - 8 * s, cy - 30 * s]]} fill={dk('#B98552', 0.7)} sw={2} />
  </g>
);
/** 다람쥐(단짝): 회갈색 몸, 큰 꼬리, 리본 없음 */
export const Squirrel = ({ cx, cy, h, hop = false }: { cx: number; cy: number; h: number; hop?: boolean }) => (
  <g className={hop ? 'pa-hop' : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
    <ellipse cx={cx} cy={cy + 1} rx={h * 0.34} ry={h * 0.08} fill="#000" opacity={0.13} />
    <path d={`M${cx + h * 0.2} ${cy - h * 0.12} q${h * 0.5} ${-h * 0.05} ${h * 0.3} ${-h * 0.62} q${-h * 0.1} ${h * 0.08} ${-h * 0.16} ${h * 0.02} q${h * 0.08} ${h * 0.22} ${-h * 0.14} ${h * 0.4}z`} fill="#A98B6E" stroke={O} strokeWidth={2} strokeLinejoin="round" />
    <ellipse cx={cx} cy={cy - h * 0.3} rx={h * 0.28} ry={h * 0.31} fill="#9C8168" stroke={O} strokeWidth={2} />
    <ellipse cx={cx} cy={cy - h * 0.24} rx={h * 0.16} ry={h * 0.2} fill="#E8DCC6" />
    <path d={`M${cx - h * 0.24} ${cy - h * 0.92} l${h * 0.04} ${-h * 0.14} l${h * 0.12} ${h * 0.1}z M${cx + h * 0.24} ${cy - h * 0.92} l${-h * 0.04} ${-h * 0.14} l${-h * 0.12} ${h * 0.1}z`} fill="#8B7158" stroke={O} strokeWidth={2} strokeLinejoin="round" />
    <circle cx={cx} cy={cy - h * 0.68} r={h * 0.29} fill="#9C8168" stroke={O} strokeWidth={2} />
    <ellipse cx={cx} cy={cy - h * 0.58} rx={h * 0.17} ry={h * 0.11} fill="#E8DCC6" />
    <circle cx={cx - h * 0.1} cy={cy - h * 0.7} r={1.7} fill={O} />
    <circle cx={cx + h * 0.1} cy={cy - h * 0.7} r={1.7} fill={O} />
    <ellipse cx={cx} cy={cy - h * 0.62} rx={h * 0.04} ry={h * 0.028} fill={O} />
  </g>
);
/** 곰(동네 형) 얼굴만: 카드 아이콘용 */
export const BearFace = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <g>
    <circle cx={cx - r * 0.72} cy={cy - r * 0.72} r={r * 0.32} fill="#8A6445" stroke={O} strokeWidth={2} />
    <circle cx={cx + r * 0.72} cy={cy - r * 0.72} r={r * 0.32} fill="#8A6445" stroke={O} strokeWidth={2} />
    <circle cx={cx} cy={cy} r={r} fill="#A67B55" stroke={O} strokeWidth={2.2} />
    <ellipse cx={cx} cy={cy + r * 0.3} rx={r * 0.44} ry={r * 0.34} fill="#E8D2AC" />
    <ellipse cx={cx} cy={cy + r * 0.12} rx={r * 0.13} ry={r * 0.09} fill={O} />
    <circle cx={cx - r * 0.38} cy={cy - r * 0.15} r={1.8} fill={O} />
    <circle cx={cx + r * 0.38} cy={cy - r * 0.15} r={1.8} fill={O} />
  </g>
);
/** 도토리: 그림 아이콘(U-67). 공유 카드(캔버스)만 아래 acornVecSvg 를 쓴다 */
export const Acorn = ({ size = 22 }: { size?: number }) => <GIcon name="acorn" size={size} />;
export const acornSvg = (size = 20) => iconHtml('acorn', size);
export const acornVecSvg = (size = 20) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24"><ellipse cx="12" cy="14.5" rx="7.5" ry="8" fill="${C.dtc}" stroke="${O}" stroke-width="2.2"/><path d="M3.5 10.5 q8.5 -9 17 0 q-8.5 2.5 -17 0z" fill="#6B4A35" stroke="${O}" stroke-width="2.2" stroke-linejoin="round"/><path d="M12 3.2 v-2" stroke="${O}" stroke-width="2.2" stroke-linecap="round"/></svg>`;
