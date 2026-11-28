// 도토리일보 시세면(U-41, 회차 4): 지난 몇 시간 동안 종목이 얼마나 움직였는지를 한 장으로 보여 준다.
// 숫자는 전부 받은 시세에서 센 것이다(실시간 판 = 시작할 때 받아 온 지난 24시간의 1분 봉 + 그 뒤의 실시간 값, 연습 시세 판 = 이 판이 시작된 뒤의 값).
// 시세는 건드리지 않는다. 예측도 하지 않는다. 평소보다 시끄러운지, 지금 어느 코인이 제일 시끄러운지만 말한다.
import { josa } from '../../engine/util';
import { useProto } from './protoStore';

import { type MinBar } from '../dayHistory';
export { setDayHistory, pushDayPrice, dayBars, resetDay, DAY_MINUTES, type MinBar } from '../dayHistory';
export const dayNoteOpen = (on: boolean): void => useProto.getState().patch({ dayNote: on });

// ── 읽기(순수 함수) ─────────────────────────────────────────────────────
const med = (a: number[]): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export interface NoteRow {
  id: string; name: string;
  /** 지난 1시간 · 6시간 · 24시간의 오르내림(%). 기록이 모자라면 null */ h1: number | null; h6: number | null; h24: number | null;
  /** 지난 6시간(모자라면 있는 만큼)의 고저 폭(%) */ range: number | null;
  /** 지금(지난 30분)의 1분 폭 가운데 값(%) · 지난 하루 전체의 가운데 값(%) */ now1m: number | null; day1m: number | null;
  /** 지금이 평소의 몇 배인가 */ ratio: number | null;
}
export interface DayNote {
  /** 기록의 길이(분) */ spanMin: number;
  rows: NoteRow[];
  /** 오소리 대부의 한마디(표에서 센 것만) */ boss: string;
}

function rowOf(id: string, name: string, bars: MinBar[], now: number): NoteRow {
  const out: NoteRow = { id, name, h1: null, h6: null, h24: null, range: null, now1m: null, day1m: null, ratio: null };
  if (bars.length < 3) return out;
  const last = bars[bars.length - 1];
  const chg = (min: number): number | null => {
    const from = now - min * 60000;
    if (bars[0].t > from + min * 60000 * 0.1) return null; // 그 창의 9할은 있어야 한다
    const b = bars.find((x) => x.t >= from) ?? bars[0];
    return (last.c / b.o - 1) * 100;
  };
  out.h1 = chg(60); out.h6 = chg(360); out.h24 = chg(1380);
  const win = bars.filter((b) => b.t >= now - 360 * 60000);
  if (win.length >= 3) out.range = ((Math.max(...win.map((b) => b.h)) - Math.min(...win.map((b) => b.l))) / last.c) * 100;
  const r1 = (b: MinBar) => ((b.h - b.l) / b.c) * 100;
  const recent = bars.filter((b) => b.t >= now - 30 * 60000);
  if (recent.length >= 5) out.now1m = med(recent.map(r1));
  if (bars.length >= 60) out.day1m = med(bars.map(r1));
  if (out.now1m !== null && out.day1m !== null && out.day1m > 0) out.ratio = out.now1m / out.day1m;
  return out;
}

const pc = (x: number, d = 2) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(Math.abs(x) >= 10 ? 1 : d)}%`;

/** 시세면 한 장. markets = [{id, name}] (화면 순서), bars = 종목마다 1분 봉(시간순) */
export function dayNote(markets: { id: string; name: string }[], bars: Record<string, MinBar[]>, now: number): DayNote {
  const rows = markets.map((m) => rowOf(m.id, m.name, bars[m.id] ?? [], now));
  const spanMin = Math.max(0, ...markets.map((m) => { const b = bars[m.id] ?? []; return b.length ? (now - b[0].t) / 60000 : 0; }));
  const got = rows.filter((r) => r.range !== null);
  if (!got.length) return { spanMin, rows, boss: '아직 찍힌 시세가 없어요. 조금 있다 다시 펴 봐요.' };
  // 오소리 대부: 지금이 평소보다 조용한가(가운데 값의 비), 지금 제일 시끄러운 코인은 어디인가
  const rs = rows.filter((r) => r.ratio !== null);
  let boss: string;
  if (rs.length >= 3) {
    const avg = rs.reduce((a, r) => a + r.ratio!, 0) / rs.length;
    const hot = rs.reduce((a, b) => (b.now1m! > a.now1m! ? b : a));
    boss = avg < 0.6 ? '오늘은 다들 조용하네요. 심심하면 제일 날뛰는 놈한테 가 봐요.'
      : `지금은 ${josa(hot.name, '이', '가')} 제일 시끄러워요. 돈 냄새 나죠?`;
  } else boss = spanMin < 60 ? '한 시간쯤 있다가 다시 펴 봐요.' : '조금만 더 있으면 다 보여요.';
  return { spanMin, rows, boss };
}
/** 표의 한 칸: "+0.42%" 또는 "–" */
export const cell = (x: number | null): string => (x === null ? '–' : pc(x));
/** 거래소를 처음 펼 때 한 줄: 신문이 나왔다고만 알린다. 표의 숫자를 되풀이하지 않는다 */
export const noteToast = (): string => '[도토리일보] 오늘 신문이 나왔다. 펴 보세요.';
