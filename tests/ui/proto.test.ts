// 시제품(?proto=1) 읽기 모델과, 시제품이 부르는 행동만으로 한 바퀴(쳇바퀴 → 추심원 → 대출·폰 → 알바 → 튜토리얼 청산 → 두 번째 대출 → 파산 → 환생)가 도는지 시험.
import { describe, expect, it } from 'vitest';
import { A, fresh, settleOnce, tickN } from '../engine/helpers';
import { claim, currentGoal, goalAt, lifeNo, TUT, tutorialPrice } from '../../src/ui/proto/model';
import { PANEL_KEY, HERO_SPOT, VISITOR_SPOT, afterDrag, homeCam, loadPanel, savePanel } from '../../src/ui/proto/home';
import { useProto } from '../../src/ui/proto/protoStore';
import { processPrice } from '../../src/engine/futures';
import { interestDue, nextBorrowRate } from '../../src/engine/selectors';

const F0 = { everOpened: false, waiting: false, loanTaken: false };

describe('시제품 읽기 모델 (U-29·U-30)', () => {
  it('목표 사슬: 추심원 맞이하기 → 사무소에서 빌리기 → 중고폰 받기 → 첫 포지션 → 첫 상환', () => {
    const g = fresh();
    expect(currentGoal(g, 0, F0)).toBe(0);
    expect(goalAt(g, 0, F0)).toMatchObject({ need: 1, cur: 0, done: false });
    expect(currentGoal(g, 0, { ...F0, waiting: true })).toBe(1); // 추심원이 기다리면 다음 목표는 사무소
    A(g, { type: 'borrow', lender: 'shark1' });
    A(g, { type: 'openAccount', sponsor: true });
    expect(currentGoal(g, 0, F0)).toBe(3);
    expect(currentGoal(g, 0, { ...F0, everOpened: true })).toBe(4);
  });
});

describe('집 화면 배치 (U-34): 바닥 자리 · 칸 순서 · 구도 · 접힘 기억', () => {
  it('구도: 그림을 화면 너비에 맞춘다. 접히면 그림 위에 붙고(HUD 아래로 30%부터 보인다), 펴지면 바닥이 HUD 와 판 사이에 오게 올라간다', () => {
    const closed = homeCam({ w: 390, h: 730, hud: 180, cover: 44 });
    expect(closed.imgH).toBeCloseTo(390 * 1586 / 992, 5);
    expect(closed.top).toBe(0);
    expect(180 / closed.imgH).toBeGreaterThan(0.27); expect(180 / closed.imgH).toBeLessThan(0.33);
    const open = homeCam({ w: 390, h: 730, hud: 180, cover: 270 });
    expect(open.top).toBeLessThan(0);
    // 펴졌을 때 자리 여섯의 발밑은 전부 판 위에 보인다
    for (const [, y] of [HERO_SPOT, VISITOR_SPOT]) { const sy = (y * 390) / 992 + open.top; expect(sy).toBeLessThan(730 - 270); expect(sy).toBeGreaterThan(180); }
    // 작은 화면: 그림 아래를 넘겨 올리지 않는다
    const small = homeCam({ w: 360, h: 526, hud: 180, cover: 230 });
    expect(small.top).toBeGreaterThanOrEqual(526 - 230 - small.imgH);
    expect(small.top).toBeLessThan(0);
  });
  it('접힘 기억: 적힌 것이 없으면 접힌 채, 펴면 open 으로 적히고 다음에 그대로 읽힌다. 저장소가 막혀도 죽지 않는다', () => {
    const mem = new Map<string, string>();
    const st = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => { mem.set(k, v); } };
    expect(loadPanel(st)).toBe(false);
    savePanel(true, st);
    expect(mem.get(PANEL_KEY)).toBe('open');
    expect(loadPanel(st)).toBe(true);
    savePanel(false, st);
    expect(loadPanel(st)).toBe(false);
    const broken = { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); } };
    expect(loadPanel(broken)).toBe(false);
    expect(() => savePanel(true, broken)).not.toThrow();
    expect(loadPanel(null)).toBe(false);
    // 화면 상태: setPanel 이 저장소에 적는다(다음 생으로 넘어가도 그대로)
    (globalThis as { localStorage?: unknown }).localStorage = st;
    try {
      useProto.getState().setPanel(true);
      expect(useProto.getState().panelOpen).toBe(true);
      expect(mem.get(PANEL_KEY)).toBe('open');
      useProto.getState().resetLife(3, false);
      expect(useProto.getState().panelOpen).toBe(true);
      useProto.getState().setPanel(false);
      expect(mem.get(PANEL_KEY)).toBe('closed');
    } finally { delete (globalThis as { localStorage?: unknown }).localStorage; }
  });
  it('머리 줄 끌기: 위로 끌면 펴지고 아래로 끌면 접힌다. 조금 움직인 것은 탭(뒤집기)', () => {
    expect(afterDrag(-40, false)).toBe(true);
    expect(afterDrag(-40, true)).toBe(true);
    expect(afterDrag(40, true)).toBe(false);
    expect(afterDrag(40, false)).toBe(false);
    expect(afterDrag(3, false)).toBe(true);
    expect(afterDrag(-3, true)).toBe(false);
  });
});

describe('튜토리얼 거래 (U-31): 짜 둔 시세는 고른 쪽의 반대로만 간다', () => {
  for (const dir of [1, -1] as const) {
    it(`${dir === 1 ? '롱' : '숏'}을 골라도 ${TUT.maxSteps}걸음 안에 엔진이 청산한다`, () => {
      const g = fresh();
      A(g, { type: 'borrow', lender: 'shark1' });
      A(g, { type: 'openAccount', sponsor: true });
      const cash0 = g.run.cash;
      expect(A(g, { type: 'open', market: TUT.market, dir, lev: TUT.lev, margin: TUT.margin, sl: null, tp: null }).ok).toBe(true);
      const real = g.run.prices[TUT.market];
      let k = 0;
      while (g.run.positions[TUT.market] && k < TUT.maxSteps) {
        k += 1;
        const px = tutorialPrice(real, dir, k);
        expect(dir === 1 ? px < real : px > real).toBe(true);
        g.run.prices[TUT.market] = px;
        processPrice(g, TUT.market, px);
      }
      expect(g.run.positions[TUT.market]).toBeUndefined();
      expect(g.run.lastClose?.liq).toBe(true);
      expect(k).toBeLessThanOrEqual(TUT.maxSteps);
      expect(g.run.over).toBe(false); // 쳇바퀴가 있으니 그 자리에서 파산하지 않는다
      expect(cash0 - g.run.cash).toBeGreaterThanOrEqual(TUT.margin); // 넣은 돈(과 수수료)만 잃는다
      expect(cash0 - g.run.cash).toBeLessThan(TUT.margin + 500);
      console.log(`튜토리얼 ${dir === 1 ? '롱' : '숏'}: ${k}걸음(${(k * TUT.stepMs) / 1000}초)에 청산, 잃은 돈 ${Math.round(cash0 - g.run.cash)}`);
      // 두 번째 대출은 더 높은 금리
      expect(nextBorrowRate(g, 'shark1')).toBe(0.02);
      A(g, { type: 'borrow', lender: 'shark1' });
      expect(g.run.debts.shark1.principal).toBe(500000);
      expect(interestDue(g, 'shark1')).toBe(4800);
    });
  }
});

describe('시제품 한 바퀴', () => {
  it('못 낸 이자 -> 대출·폰 -> 포지션 -> 청산 -> 파산 -> 환생', () => {
    const g = fresh(7);
    expect(lifeNo(g)).toBe(1);
    expect(g.run.cash).toBeLessThan(claim(g).total);
    expect(A(g, { type: 'borrow', lender: 'shark1' }).ok).toBe(true);
    expect(A(g, { type: 'openAccount', sponsor: true }).ok).toBe(true);
    settleOnce(g);
    expect(g.run.debts.shark1.overdue).toBe(0);
    const r = A(g, { type: 'open', market: 'DTC', dir: 1, lev: 10, marginPct: 100, sl: null, tp: null });
    expect(r.ok).toBe(true);
    g.run.prices.DTC = g.run.refPrice.DTC * 0.8; // 급락 -> 10배 롱 청산
    tickN(g, 1, { DTC: g.run.prices.DTC });
    expect(Object.keys(g.run.positions)).toHaveLength(0);
    let n = 0;
    while (!g.run.over && n < 40) { settleOnce(g); n++; }
    expect(g.run.over).toBe(true);
    console.log('청산 뒤 파산까지 정산 횟수', n);
    expect(g.estate?.step).toBe('card');
    expect(A(g, { type: 'estateNext' }).ok).toBe(true);
    expect(A(g, { type: 'inherit', branch: 'renounce' }).ok).toBe(true);
    expect(g.estate?.step).toBe('tree');
    expect(A(g, { type: 'nextGeneration' }).ok).toBe(true);
    expect(g.run.over).toBe(false);
  });
});
