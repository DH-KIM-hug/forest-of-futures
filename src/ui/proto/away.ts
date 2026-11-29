// 자리를 비운 사이 보고서(U-39 ④ → U-58). 엔진의 따라잡기(offline.ts catchUp)가 돌려준 기록을 한 장으로 읽는다. 순수 함수다. 새 규칙은 없다.
// 엔진 규칙(U-58): 포지션은 비운 시간 전부 진짜 시세를 탄다(봉마다 청산 → 손절 → 익절). 정산 시계는 멈춘다(이자, 생활비, 일당, 연체, 압류 없음).
import type { AwayReport } from '../../engine/types';

const n = (x: number) => Math.round(Math.abs(x)).toLocaleString('ko-KR');
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${n(x)}`;
export function awayDur(sec: number): string {
  const m = Math.floor(sec / 60), h = Math.floor(m / 60);
  return h >= 24 ? `${Math.floor(h / 24)}일 ${h % 24}시간` : h >= 1 ? `${h}시간 ${m % 60}분` : m >= 1 ? `${m}분` : `${Math.max(1, Math.round(sec))}초`;
}

export interface AwayPurse { cash: number; debt: number }
export interface AwayRow { key: string; text: string; amount: number | null; tone: 'plain' | 'loss' | 'gain'; /** 나간 지 얼마 만에 */ after: string | null }
export interface AwayCard {
  title: string;
  rows: AwayRow[];
  /** 떠날 때 열려 있던 포지션(이름) */ left: string[];
  /** 아직 열려 있는 포지션 수 */ stillOpen: number;
  cashDelta: number; debtDelta: number;
  bankrupt: boolean;
}
const END = /^(liq|sl|tp|close)$/;

/** names = 종목 id → 이름. before/after = 떠날 때와 돌아왔을 때의 현금, 빚. openNow = 지금 열려 있는 포지션 수. interval = 정산 간격(초) */
export function awayCard(r: AwayReport, before: AwayPurse, after: AwayPurse, o: { names: Record<string, string>; openNow: number; interval: number }): AwayCard {
  const rows: AwayRow[] = [];
  for (const e of r.entries ?? []) {
    if (!END.test(e.kind)) continue; // 포지션에 일어난 일만(U-58: 정산, 연체, 압류는 비운 사이에 없다)
    const amt = e.amount ?? null;
    rows.push({
      key: `${e.tick}:${e.kind}:${rows.length}`, text: e.text, amount: amt,
      tone: e.kind === 'liq' || (amt ?? 0) < 0 ? 'loss' : (amt ?? 0) > 0 ? 'gain' : 'plain',
      after: `나간 지 ${awayDur(Math.max(0, e.tick - r.fromTick))}`,
    });
  }
  return {
    title: `자리를 비운 ${awayDur(r.awaySec)}`, rows,
    left: r.openAtLeave.map((p) => `${o.names[p.market] ?? p.market} ${p.dir === 1 ? '롱' : '숏'} ${p.lev}배`),
    stillOpen: o.openNow, cashDelta: after.cash - before.cash, debtDelta: after.debt - before.debt, bankrupt: r.bankrupt,
  };
}
export const awayMoney = signed;
