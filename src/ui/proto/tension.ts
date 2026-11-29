// 포지션을 들고 있는 동안의 긴장(U-39 ①). 순수 함수다(엔진·저장소를 부르지 않는다). 시세·청산 공식은 건드리지 않고, 이미 있는 숫자를 "지금 흔들리는 폭"에 견줘 읽어 줄 뿐이다.
//   - 청산까지의 거리 = 지난 1분에 움직인 폭의 몇 배인가(멀다 · 보인다 · 한 번 출렁이면 닿는다 · 흔들리는 폭 안)
//   - 들어가기 전: 이 판으로 이자 한 번 치를 벌려면 시세가 얼마나 가야 하는가, 청산은 얼마나 먼가
//   - 들고 있는 동안: 주인공의 몸(폰만 본다 · 서성인다 · 들썩인다 · 굳는다)과 속마음 한 줄(포지션마다 한 번씩)
const n = (x: number) => Math.round(Math.abs(x)).toLocaleString('ko-KR');

/** 창(초) 동안의 시세 폭(최고 − 최저)을 지금 값에 견준 %. 기록이 짧으면 null. */
export function recentRange(hist: number[], win = 60): number | null {
  const h = hist.slice(-win);
  if (h.length < 10) return null;
  const last = h[h.length - 1];
  if (!(last > 0)) return null;
  return ((Math.max(...h) - Math.min(...h)) / last) * 100;
}
/** 폭이 0에 가까울 때 배수가 터지지 않게 두는 바닥(%) */
export const RANGE_FLOOR = 0.005;
/** 거리(%)가 지난 1분 폭의 몇 배인가 */
export const stepsOf = (distPct: number, rangePct: number | null): number | null => (rangePct === null ? null : Math.abs(distPct) / Math.max(RANGE_FLOOR, rangePct));

export type Reach = 'far' | 'seen' | 'tight' | 'edge';
/** 배수 → 네 단계. edge = 지금 흔들리는 폭 안(1배 미만), tight = 한두 번 출렁이면(3배 미만), seen = 보이는 거리(8배 미만), far = 한참 멀다 */
export function reachOf(steps: number | null): Reach {
  if (steps === null) return 'far';
  return steps < 1 ? 'edge' : steps < 3 ? 'tight' : steps < 8 ? 'seen' : 'far';
}
export const REACH_TEXT: Record<Reach, string> = { far: '한참 멀다', seen: '최근 변동 폭과 비교', tight: '한 번 출렁이면 닿는다', edge: '지금 흔들리는 폭 안이다' };
const times = (k: number) => (k >= 100 ? '100배 넘게' : k >= 10 ? `${Math.round(k)}배` : `${k.toFixed(1)}배`);

/** 그 종목의 평소 1분 폭(%): 지난 몇 분을 1분씩 끊어 잰 폭의 가운데 값(U-49). 방금 한 번 튄 급등락에 게이지가 끌려다니지 않게.
 *  기록이 2분이 안 되면 지난 1분 폭 그대로 */
export function typicalRange(hist: number[], maxMin = 10): number | null {
  if (hist.length < 120) return recentRange(hist);
  const rs: number[] = [];
  for (let end = hist.length; end - 60 >= 0 && rs.length < maxMin; end -= 60) {
    const r = recentRange(hist.slice(end - 60, end));
    if (r !== null) rs.push(r);
  }
  if (!rs.length) return recentRange(hist);
  rs.sort((a, b) => a - b);
  return rs[Math.floor(rs.length / 2)];
}
/** 평소대로 흔들리면 그 거리에 닿을 법한 시간(초): 흔들림은 시간의 제곱근으로 넓어진다(1분 폭의 k배 = 약 k² 분). 약속이 아니라 눈대중이다 */
export const reachSecOf = (steps: number): number => 60 * steps * steps;
/** 시간 → 게이지 점(다섯 개). 배율이 몇이든, 종목이 얼마나 출렁이든 같은 잣대(U-49: 200배 날다람쥐에서 늘 꽉 차던 것) */
export function dotsOfSec(sec: number): number {
  return sec < 20 ? 5 : sec < 45 ? 4 : sec < 120 ? 3 : sec < 600 ? 2 : sec < 1800 ? 1 : 0;
}
/** 시간 → 한 마디 */
export function soonText(sec: number): string {
  return sec < 20 ? '몇 초면 닿는다' : sec < 45 ? '1분 안에도 닿는다' : sec < 120 ? '1, 2분이면 닿는다' : sec < 600 ? '몇 분이면 닿는다' : sec < 1800 ? '한동안은 버틴다' : '한참 멀다';
}

export interface Tension { rangePct: number | null; steps: number | null; reach: Reach; /** 점 다섯 개 가운데 찬 수(가까울수록 많다) */ dots: number; /** 평소대로 흔들리면 닿을 법한 시간(초) */ sec: number | null; /** 한 줄: "평소 1분 폭 0.60%의 0.7배, 1분 안에도 닿는다" */ text: string }
/** 열린 포지션의 청산까지 거리를 그 종목의 평소 1분 폭에 견준다(U-49: 배율과 종목에 맞춘 잣대 — 점은 닿을 법한 시간으로 찬다). */
export function tensionOf(liqDistPct: number, hist: number[]): Tension {
  const rangePct = typicalRange(hist);
  const steps = stepsOf(liqDistPct, rangePct);
  const reach = reachOf(steps);
  const sec = steps === null ? null : reachSecOf(steps);
  const dots = sec === null ? 0 : dotsOfSec(sec);
  const text = steps === null ? '시세를 모으는 중' : `평소 1분 폭(${rangePct!.toFixed(2)}%)의 ${times(steps)}, ${soonText(sec!)}`;
  return { rangePct, steps, reach, dots, sec, text };
}

/** 이긴 판의 등급(U-48). 터지지 않으면 null. U-67(사용자: "이자 한 번 버는 거 의미 없어"): 「이자 벌었다」 등급은 뺐다. 터지는 판은 ROE 등급뿐이다 */
export function burstTier(pnl: number, margin: number): WinTier | null {
  if (!(pnl > 0)) return null;
  const t = winTier((pnl / Math.max(1, margin)) * 100);
  return t.lv > 0 ? t : null;
}

export interface Odds {
  /** 이자 한 번 치(수수료까지)를 벌려면 시세가 가야 하는 폭 % */ needPct: number;
  /** 청산까지 % */ liqPct: number;
  /** 그 폭이 지난 1분 폭의 몇 배인가 */ needSteps: number | null; liqSteps: number | null;
  /** 이자보다 청산이 가깝다 */ liqFirst: boolean;
  text: string;
  /** 청산이 평소 1분 폭 안이면 한 줄 경고(U-49) */ tight: string | null;
}
/** 들어가기 전의 셈: 이 증거금 · 이 배율이면 claim(목표 돈: 익절, 없으면 넣은 돈의 반, U-67)까지 시세가 얼마나 가야 하는가. 거짓 약속이 아니라 나눗셈이다. */
export function orderOdds(o: { margin: number; lev: number; claim: number; feeRate: number; maintenanceRate: number; hist: number[] }): Odds | null {
  const notional = o.margin * o.lev;
  if (!(notional > 0) || !(o.claim > 0)) return null;
  const needPct = (o.claim / notional) * 100 + o.feeRate * 2 * 100; // 들어갈 때·나올 때 수수료만큼 더 가야 한다
  const liqPct = (1 / o.lev - o.maintenanceRate) * 100;
  const r = typicalRange(o.hist);
  const needSteps = stepsOf(needPct, r), liqSteps = stepsOf(liqPct, r);
  const liqFirst = needPct >= liqPct;
  const pc = (x: number) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2));
  const text = liqFirst
    ? `+${n(o.claim)} 벌려면 유리한 쪽으로 ${pc(needPct)}%, 반대쪽 ${pc(liqPct)}%에 청산`
    : `+${n(o.claim)} 벌려면 유리한 쪽으로 ${pc(needPct)}%${needSteps !== null ? ` (최근 1분 폭의 ${times(needSteps)})` : ''}, 청산까지 ${pc(liqPct)}%`;
  // 청산 거리가 평소 1분 폭보다 좁다(U-49: 200배 날다람쥐): 배율 상한은 그대로 두고, 들어가기 전에 있는 그대로 말한다
  const tight = liqSteps !== null && liqSteps < 1
    ? `청산 ${pc(liqPct)}%가 평소 1분 폭(${pc(r!)}%) 안이다, ${soonText(reachSecOf(liqSteps))}. +${n(o.claim)}까지는 ${pc(needPct)}%`
    : null;
  return { needPct, liqPct, needSteps, liqSteps, liqFirst, text, tight };
}

// 「이자의 ±N%」(claimShare, 포지션 카드의 한 줄)는 뺐다(U-67, 사용자: "이자 한 번 버는 거 의미 없어")

// ── 주인공의 몸 ──────────────────────────────────────────────────────────
/** idle = 포지션 없음, phone = 폰만 본다, pace = 쳇바퀴 옆을 서성인다(잃는 중), hop = 들썩인다(따는 중), frozen = 굳었다(청산이 흔들리는 폭 안) */
export type HeroMood = 'idle' | 'phone' | 'pace' | 'hop' | 'frozen';
/** 크게 따는 중, 크게 잃는 중: 넣은 돈의 25%(11-28 결정: 정산 청구액에 견주던 갈래는 뺐다) */
export const MOOD_BIG_ROE = 25;
export function heroMood(o: { hasPos: boolean; roe: number; pnl: number; reach: Reach; nearLiq: boolean }): HeroMood {
  if (!o.hasPos) return 'idle';
  if (o.nearLiq || o.reach === 'edge') return 'frozen';
  const big = Math.abs(o.roe) >= MOOD_BIG_ROE;
  if (big && o.pnl < 0) return 'pace';
  if (big && o.pnl > 0) return 'hop';
  return o.reach === 'tight' ? 'pace' : 'phone';
}

// ── 들고 있는 동안의 속마음(포지션마다 한 번씩) ──────────────────────────
export interface HoldSnap {
  /** 지금 정리하면 넣은 돈에 더해지거나 빠지는 돈 */ pnl: number;
  roe: number; heldSec: number; reach: Reach;
  /** 다음 정산에 낼 돈(이자 + 생활비). 들고 있는 사이 쳇바퀴를 굴린 돈(rolled)에만 견준다. 손익의 크기는 ROE 로 잰다(11-28 결정) */ claim: number;
  /** 이 포지션에서 본 가장 큰 이익(돈, ROE %), 가장 깊은 손실(ROE %) */ peakPnl: number; peakRoe: number; lowRoe: number;
  /** 들고 있는 사이 지나간 정산 수 */ settles: number;
  /** 다음 정산에 낼 돈이 포지션에 묶여 있다(그리고 정산이 1분 안이다) */ squeezed?: boolean;
  /** 이 포지션에 낸 수수료(0 이면 오픈 기념 무료 — "수수료만 냈다"는 말은 거짓이 된다) */ feesPaid?: number;
  /** 이 판을 들고 있는 동안 쳇바퀴를 굴려 번 돈(U-42) */ rolled?: number;
}
/** 같은 열쇠의 줄을 포지션마다 번갈아 쓴다(U-40): nth = 이번 생에 연 포지션 순번. 첫 줄은 회차 2 의 줄 그대로다. */
const rot = (nth: number, ...v: string[]): string => v[((nth % v.length) + v.length) % v.length];
export interface HoldBeat { key: string; text: string }
/** 들고 있는 동안의 속마음 문턱(넣은 돈에 견준 %, 11-28 결정): big = 닫으면 내 거다, gaveBack = 이만큼 떴다가 3할 아래로 토해 냈다, flatPeak = 이보다 높이 뜬 적이 없어야 「안 움직인다」 */
export const HOLD_ROE = { big: 50, gaveBack: 25, flatPeak: 8 } as const;
/** 포지션 하나를 들고 있는 동안 주인공이 속으로 하는 말. 위에서부터 처음 맞는 것 하나, 포지션마다 열쇠당 한 번. 전부 실제 숫자에서 나온다. */
export function holdBeat(s: HoldSnap, seen: Record<string, boolean>, nth = 0): HoldBeat | null {
  const claim = Math.max(1, s.claim);
  const B = (key: string, ...v: string[]): HoldBeat | null => (seen[key] ? null : { key, text: rot(nth, ...v) });
  const free = s.feesPaid === 0;
  return (s.reach === 'edge' ? B('edge', '아까만큼만 움직여도 끝인데.') : null)
    ?? (s.reach === 'tight' && s.pnl < 0 ? B('tight', '저 선까지만은 오지 마라.') : null)
    ?? (s.squeezed ? B('squeeze', '종 칠 텐데. 꺼내려면 지금 청산해야 해.') : null)
    ?? (s.roe >= 100 ? B('double', '건 돈만큼 벌었다. 손가락만 떼면 내 건데.') : null)
    ?? (s.roe >= HOLD_ROE.big ? B('big', `지금 청산하면 ${n(s.pnl)}. 손가락만 떼면 내 거다.`) : null)
    ?? (s.peakRoe >= HOLD_ROE.gaveBack && s.pnl <= s.peakPnl * 0.3 ? B('gaveBack', `아까 +${n(s.peakPnl)} 떴을 때 왜 그냥 봤지.`) : null)
    ?? (s.roe <= -50 ? B('half', '반이나 없어졌어.') : null)
    ?? (s.lowRoe <= -25 && s.pnl >= 0 ? B('even', '아까는 본전만 오면 나간다 그랬는데.') : null)
    ?? ((s.rolled ?? 0) >= claim * 0.05 ? B('rolled', `기다리면서 ${n(s.rolled!)} 벌었다. 낼 돈의 ${Math.round((s.rolled! / claim) * 100)}%쯤.`) : null)
    ?? (s.settles >= 1 ? B('settled', '종 벌써 쳤네. 이건 아직 그대로네.') : null)
    ?? (s.heldSec >= 75 && Math.abs(s.roe) < 4 && s.lowRoe > -8 && s.peakRoe < HOLD_ROE.flatPeak
      ? (free ? B('flat', '폰 멈췄나?', '딴 종목도 이런가.')
        : B('flat', '값은 그대론데 수수료만 나갔다.', '들어온 값이랑 똑같네. 들어온 돈은 아니고.')) : null);
}

// ── 정산 때 낼 돈이 포지션에 묶여 있는가 ───────────────────────────────
// 회차 2 에서 실제로 겪은 일: 가진 돈을 전부 걸고 3분을 들고 있었더니 정산 때 이자를 낼 돈이 없어 연체가 됐다(돈은 포지션 안에 있었다).
// 규칙은 그대로 두고(추심원은 거래소 안의 돈을 못 걷는다), 들어가기 전과 들고 있는 동안에 그 사실을 숫자로 말해 준다.
export interface Squeeze { /** 정산 때 낼 돈(이자 + 생활비 + 일당) */ due: number; /** 그때 손에 있을 돈(지금 가진 돈 + 알바가 캐서 판 값) */ have: number; short: number; text: string }
/** cash = 주문을 넣고 난 뒤(또는 지금) 손에 남는 돈, income = 정산 때 알바가 캐서 팔리는 값, due = 이자 + 생활비 + 일당. 모자라지 않으면 null */
export function squeezeOf(o: { cash: number; income: number; due: number; settleIn: number; holding: boolean }): Squeeze | null {
  const have = Math.floor(o.cash + o.income);
  if (!(o.due > 0) || have >= o.due) return null;
  const mm = `${Math.floor(Math.max(0, o.settleIn) / 60)}:${String(Math.max(0, o.settleIn) % 60).padStart(2, '0')}`;
  const text = o.holding
    ? `${mm} 뒤 낼 돈 ${n(o.due)}, 손에 ${n(have)}. 청산해야 낼 수 있다`
    : `걸고 나면 손에 ${n(have)}. ${mm} 뒤 낼 돈 ${n(o.due)}, 모자라면 연체`;
  return { due: Math.round(o.due), have, short: Math.round(o.due - have), text };
}

// ── 손맛(회차 7, U-48): 청산까지 얼마나 왔나, 들고 있는 동안의 고비, 이긴 판의 등급 ─────────────
/** 들어갈 때의 청산 거리(%) 대비 지금 얼마나 다가왔나: 0 = 진입가, 1 = 청산가. 화면의 붉은 가장자리와 심장 박동의 세기 */
export function dangerOf(liqDistPct: number, lev: number, maintenanceRate: number): number {
  const init = (1 / Math.max(1, lev) - maintenanceRate) * 100;
  if (!(init > 0)) return 0;
  return Math.max(0, Math.min(1, 1 - Math.max(0, liqDistPct) / init));
}
/** 청산 임박 게이트의 문턱(dangerOf 0.7 = 진입 때 청산 거리의 70%를 지나 청산가 쪽으로 갔다). 「청산이 코앞」 컷(MangaCut near)이 뜨는 때와 같다 */
export const NEAR_GATE_DANGER = 0.7;
/** 열린 판 가운데 하나라도 청산 임박 문턱을 넘었나(거래소 말 · 알림 · 장면을 기다리게 할 때 쓴다). ps = 판마다 청산까지 %와 배율 */
export function nearGate(ps: { liqDistPct: number; lev: number }[], maintenanceRate: number): boolean {
  return ps.some((p) => dangerOf(p.liqDistPct, p.lev, maintenanceRate) >= NEAR_GATE_DANGER);
}
/** 들고 있는 동안 넘으면 숫자 옆에 터지는 고비(수수료까지 넣은 ROE %). 넣은 돈의 몇 배가 됐는지로 읽는다 */
export const ROE_MILESTONES: { at: number; text: string }[] = [
  { at: 50, text: '+50%' }, { at: 100, text: '두 배!' }, { at: 200, text: '세 배!' }, { at: 300, text: '네 배!' }, { at: 500, text: '여섯 배!' }, { at: 1000, text: '열한 배!' },
];
/** 지금까지 넘은 가장 높은 고비(best, 없으면 0)와 지금 ROE → 새로 넘은 고비(여럿을 한 번에 넘으면 가장 높은 것) */
export function nextMilestone(best: number, roe: number): { at: number; text: string } | null {
  let hit: { at: number; text: string } | null = null;
  for (const m of ROE_MILESTONES) if (m.at > best && roe >= m.at) hit = m;
  return hit;
}
/** 이긴 판의 등급(수수료까지 넣은 ROE %): 0 = 잔돈(결과 카드만), 1~5 = 화면이 터지는 크기 */
export interface WinTier { lv: 0 | 1 | 2 | 3 | 4 | 5; word: string; rain: number }
export function winTier(roe: number): WinTier {
  if (roe >= 1000) return { lv: 5, word: '전설', rain: 46 };
  if (roe >= 300) return { lv: 4, word: '대박', rain: 36 };
  if (roe >= 100) return { lv: 3, word: '두 배', rain: 26 };
  if (roe >= 50) return { lv: 2, word: '한 방', rain: 16 };
  if (roe >= 15) return { lv: 1, word: '짭짤하다', rain: 9 };
  return { lv: 0, word: '', rain: 0 };
}

// ── 느린 판(U-51): 실제 시세의 조용한 종목에서 손 놓고 기다리지 않게 ──
/** 시간(초) → "12분", "1.5시간", "하루 넘게" */
export function waitText(sec: number): string {
  if (sec >= 86400) return '하루 넘게';
  if (sec >= 3600) return `${(sec / 3600).toFixed(1).replace(/\.0$/, '')}시간`;
  return `${Math.max(1, Math.round(sec / 60))}분`;
}
/** 지금 판(또는 고른 판)이 목표까지 평소대로면 오래 걸리는가: 5분 넘게면 그렇다고 말하고, 지금 더 빨리 움직이는 종목이 있으면 그 이름과 1분 폭을 같이 적는다.
 *  셈은 게이지와 같다(평소 1분 폭의 k배 ≈ k² 분). 약속이 아니라 눈대중이다 — 시세는 바꾸지 않고, 없는 출렁임을 말하지 않는다.
 *  alt 는 지난 1분 폭이 지금 종목의 두 배 넘을 때만 적는다 */
export const SLOW_SEC = 300;
export function slowHint(o: { needPct: number; rangePct: number | null; goal: string; alt: { name: string; r: number } | null; ownR: number | null }): { sec: number; text: string; alt: boolean } | null {
  const steps = stepsOf(o.needPct, o.rangePct);
  if (steps === null || !(o.needPct > 0)) return null;
  const sec = reachSecOf(steps);
  if (sec < SLOW_SEC) return null;
  const alt = !!o.alt && o.alt.r >= Math.max(RANGE_FLOOR, o.ownR ?? 0) * 2;
  const head = `평소대로면 ${o.goal}까지 ${sec >= 86400 ? '하루 넘게 걸린다' : `${waitText(sec)}쯤`}`;
  return { sec, alt, text: alt ? `${head}. 지금 빠른 곳은 ${o.alt!.name} (1분 ${o.alt!.r < 0.095 ? o.alt!.r.toFixed(2) : o.alt!.r.toFixed(1)}%)` : `${head}.` };
}
