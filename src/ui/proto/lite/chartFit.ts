// 라이트 차트의 세로 배율과 가격 꼬리표 자리(순수 함수).
// 꼬리표가 겹칠 때 옆 열을 늘리면 차트가 좁아져 시세 선이 안 보인다(2026-12-08 사용자 지시):
// 꼬리표는 늘 한 열에 세우고, 세로 배율을 스스로 맞춰 겹칠 일을 줄인다.

/** 꼬리표 하나의 높이(px) */
export const LITE_TAG_HEIGHT = 22;
/** 한 열에서 두 꼬리표 가운데가 떨어져야 하는 거리: 맞붙지 않게 틈 2px */
export const LITE_TAG_PITCH = LITE_TAG_HEIGHT + 2;
/** 포지션 자리(청산가에서 진입가까지, 이익 중이면 지금 값까지)가 차트 높이에서 차지하는 최소 몫 */
export const FOCUS_MIN = 0.3;
/** 세로 범위 위아래에 붙이는 여백(범위 대비) */
export const RANGE_PAD = 0.1;

export interface ChartTag { key: string; cls: string; label: string; price: number; edge?: 'up' | 'down' }
/** at = 그 가격의 높이(px), y = 꼬리표가 실제로 서는 높이(px). 둘이 다르면 비켜 선 것 */
export type PlacedTag<T extends ChartTag = ChartTag> = T & { y: number; at: number };

/**
 * 포지션이 있을 때의 세로 범위(여백 전).
 * 시세 폭이 포지션 자리에 견주어 너무 넓으면(자리가 높이의 FOCUS_MIN 아래로 납작해지면) 먼 쪽 옛 시세를 잘라 그만큼만 당긴다.
 * 위아래로 다 넘치면 넘친 만큼 비례해서 나눈다. 좁으면 예전처럼 시세와 진입가, 청산가를 모두 담는다.
 */
export function liteChartRange(dataLo: number, dataHi: number, last: number, pos: { entry: number; liq: number }): { lo: number; hi: number } {
  const fLo = Math.min(pos.entry, pos.liq, last), fHi = Math.max(pos.entry, pos.liq, last);
  const lo0 = Math.min(dataLo, fLo), hi0 = Math.max(dataHi, fHi);
  const focus = fHi - fLo;
  const cap = focus / FOCUS_MIN / (1 + RANGE_PAD * 2);
  if (!(focus > 0) || hi0 - lo0 <= cap) return { lo: lo0, hi: hi0 };
  const up = hi0 - fHi, dn = fLo - lo0;
  const k = (cap - focus) / (up + dn);
  return { lo: fLo - dn * k, hi: fHi + up * k };
}

/** 겹칠 때 누가 제자리를 지키나: 청산 > 지금 값 > 진입 > 익절, 손절 */
const WEIGHT: Record<string, number> = { liq: 1e6, now: 1000, entry: 10, tp: 1, sl: 1 };
/** 차트가 낮아 다 못 서면 이 순서로 남긴다(급한 것부터) */
const KEEP = ['liq', 'now', 'entry', 'tp', 'sl'];
/** 롱의 위에서 아래 순서(숏은 거꾸로): 높이가 같을 때의 순서이자, 지금 값이 아직 넘지 않은 것으로 치는 순서 */
const LONG_ORDER = ['tp', 'entry', 'now', 'sl', 'liq'];
/** 지금 값이 다른 선을 이만큼(px) 넘어가야 꼬리표가 자리를 바꾼다: 진입가를 살짝 넘나들 때 튀지 않게 */
const SWAP_PX = 4;

/** 무게를 준 단조 맞춤(이웃끼리 순서가 뒤집히면 한 덩이로 묶어 무게 평균에 둔다) */
function isotonic(z: number[], w: number[]): number[] {
  const blocks: { sum: number; w: number; n: number }[] = [];
  for (let i = 0; i < z.length; i++) {
    let b = { sum: z[i] * w[i], w: w[i], n: 1 };
    while (blocks.length && blocks[blocks.length - 1].sum / blocks[blocks.length - 1].w > b.sum / b.w) {
      const p = blocks.pop()!;
      b = { sum: p.sum + b.sum, w: p.w + b.w, n: p.n + b.n };
    }
    blocks.push(b);
  }
  return blocks.flatMap((b) => Array<number>(b.n).fill(b.sum / b.w));
}

/**
 * 꼬리표를 한 열에 세운다. 겹치지 않으면 제 가격 높이에, 겹치면 순서를 지킨 채 위아래로 비킨다.
 * 범위 밖 가격(edge)은 위아래 끝의 화살표 자리에서 시작한다. 돌려주는 순서는 위에서 아래.
 */
export function placeLiteChartTags<T extends ChartTag>(tags: T[], project: (price: number) => number, height: number): PlacedTag<T>[] {
  const T_ = LITE_TAG_PITCH;
  const inset = Math.min(LITE_TAG_HEIGHT / 2, height / 2);
  const urgency = (key: string) => { const i = KEEP.indexOf(key); return i < 0 ? KEEP.length : i; };
  let items = tags.map((t) => ({ ...t, at: t.edge === 'up' ? inset : t.edge === 'down' ? height - inset : project(t.price) }));
  const room = Math.floor(Math.max(0, height) / T_) + 1;
  if (items.length > room) {
    const keep = new Set([...items].sort((a, b) => urgency(a.key) - urgency(b.key)).slice(0, room));
    items = items.filter((t) => keep.has(t));
  }
  const liq = items.find((t) => t.key === 'liq'), entry = items.find((t) => t.key === 'entry');
  const short = liq ? (entry ? liq.at < entry.at : liq.at < height / 2) : false;
  const rank = (key: string) => { const i = LONG_ORDER.indexOf(key); return short ? -i : i; };
  items.sort((a, b) => a.at - b.at || rank(a.key) - rank(b.key));
  for (let moved = true, guard = 0; moved && guard < 8; guard++) {
    moved = false;
    const i = items.findIndex((t) => t.key === 'now');
    if (i < 0) break;
    const me = items[i], up = items[i - 1], dn = items[i + 1];
    if (up && rank(up.key) > rank('now') && me.at - up.at < SWAP_PX) { items[i - 1] = me; items[i] = up; moved = true; }
    else if (dn && rank(dn.key) < rank('now') && dn.at - me.at < SWAP_PX) { items[i + 1] = me; items[i] = dn; moved = true; }
  }
  const fit = isotonic(items.map((t, i) => t.at - i * T_), items.map((t) => WEIGHT[t.key] ?? 1));
  const zMax = Math.max(0, height - (items.length - 1) * T_);
  return items.map((t, i) => {
    const y = Math.min(zMax, Math.max(0, fit[i])) + i * T_;
    return { ...t, y: Math.abs(y - t.at) < 1e-9 ? t.at : y };
  });
}
