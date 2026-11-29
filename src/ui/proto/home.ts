/** 집 그림 원본 크기(docs/art/v5/golden/home_stump.png). 아래 좌표는 전부 이 그림의 픽셀이다. */
export const HOME_IMG = { w: 992, h: 1586 };
export type Pt = [number, number];

/** 원본 배경에 쓰는 바닥 덮개. */
export const FLOOR_PATCH: [number, number, number, number] = [350, 825, 270, 270];
export const HERO_SPOT: Pt = [588, 1098];
export const HERO_H = Math.round(HOME_IMG.h * 0.07);
/** 손님(추심원)이 서는 곳: 뒷벽 둥근 문 앞 */
export const VISITOR_SPOT: Pt = [700, 925];
/** 콜드월렛 기기를 올려 둔 곳: 작은 상자 위 */
export const WALLET_SPOT: Pt = [762, 990];
export const FLOOR_MID = 0.61;
/** 집 그림을 화면 너비에 맞췄을 때의 높이와, 세로로 올리는 양(px, 0 이하).
 *  w·h = 세상 칸 크기, hud = 위를 덮는 HUD 높이, cover = 아래를 덮는 판 높이.
 *  그림이 보이는 칸보다 작으면 위에 붙인다(HUD 가 지붕을 덮어 그림의 30% 아래가 보인다 — 사용자가 고른 구도). 크면 바닥이 HUD 와 판 사이 가운데에 오게 올린다. */
export function homeCam(o: { w: number; h: number; hud: number; cover: number }): { imgH: number; top: number } {
  const imgH = (o.w * HOME_IMG.h) / HOME_IMG.w;
  const vis = Math.max(0, o.h - o.cover);
  if (imgH <= vis) return { imgH, top: 0 };
  const mid = (Math.min(o.hud, vis) + vis) / 2;
  const top = Math.max(vis - imgH, Math.min(0, mid - imgH * FLOOR_MID));
  return { imgH, top: Math.round(top) };
}

// ── 판을 접었는지 기억한다(다음 접속에도) ─────────────────────────────────
export const PANEL_KEY = 'fof.proto.panel.v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const store = (): Store | null => { try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; } };
/** 마지막에 펴 두었는가. 적힌 것이 없으면 접힌 채(세상이 크게 보이고). */
export function loadPanel(s: Store | null = store()): boolean {
  try { return s?.getItem(PANEL_KEY) === 'open'; } catch { return false; }
}
export function savePanel(open: boolean, s: Store | null = store()): void {
  try { s?.setItem(PANEL_KEY, open ? 'open' : 'closed'); } catch { /* 저장소 막힘: 이번 실행 동안만 기억한다 */ }
}

/** 끌기 판정: 손가락이 이만큼(px) 넘게 위·아래로 움직였으면 끌기, 아니면 탭 */
export const DRAG_PX = 14;
export function dragIntent(dy: number, open: boolean): 'open' | 'close' | 'toggle' {
  if (dy <= -DRAG_PX) return 'open';
  if (dy >= DRAG_PX) return 'close';
  return 'toggle';
}
export const afterDrag = (dy: number, open: boolean): boolean => { const k = dragIntent(dy, open); return k === 'toggle' ? !open : k === 'open'; };
