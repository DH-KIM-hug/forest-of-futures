import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BRIDGE_CLIPS,
  INTERRUPT_CLIPS,
  INTERRUPT_PORTRAITS,
  LOOP_PORTRAITS,
  LOOP_TIMELINES,
  loopDurationMs,
} from '../../src/ui/proto/lite/daromiTimeline';
import {
  computeBridges,
  createStageState,
  requestPortrait,
  sampleStageFrame,
  tickStage,
} from '../../src/ui/proto/lite/daromiStage';

const manifest: Record<string, { frames: number; w: number; h: number }> = JSON.parse(
  readFileSync(resolve('src/ui/proto/img/v6/hero/sheets/manifest.json'), 'utf8'),
);

describe('다로미 20초+ 멀티-프레이즈 타임라인 무결성', () => {
  it('모든 23개 루프 상태는 최소 20초(20,000ms) 이상이며 가라오케 시트를 쓰지 않는다', () => {
    for (const p of LOOP_PORTRAITS) {
      const total = loopDurationMs(p);
      expect(total, `${p} total=${total}ms`).toBeGreaterThanOrEqual(20_000);
      for (const ph of LOOP_TIMELINES[p]) {
        for (const st of ph.steps) {
          expect(st.sheet).not.toContain('karaoke');
          const entry = manifest[st.sheet];
          expect(entry, `manifest missing ${st.sheet}`).toBeDefined();
          expect(st.cel, `${p}/${ph.id} ${st.sheet} cel=${st.cel}`).toBeGreaterThanOrEqual(0);
          expect(st.cel, `${p}/${ph.id} ${st.sheet} cel=${st.cel}`).toBeLessThan(entry.frames);
        }
      }
    }
  });

  it('모든 브리지와 즉시 끼어들기 클립의 셀 인덱스가 manifest 범위 안이다', () => {
    for (const [id, steps] of Object.entries(BRIDGE_CLIPS)) {
      for (const st of steps) {
        const entry = manifest[st.sheet];
        expect(entry, `bridge ${id} missing ${st.sheet}`).toBeDefined();
        expect(st.cel).toBeGreaterThanOrEqual(0);
        expect(st.cel).toBeLessThan(entry.frames);
      }
    }
    for (const id of INTERRUPT_PORTRAITS) {
      for (const st of INTERRUPT_CLIPS[id]) {
        const entry = manifest[st.sheet];
        expect(entry, `interrupt ${id} missing ${st.sheet}`).toBeDefined();
        expect(st.cel).toBeGreaterThanOrEqual(0);
        expect(st.cel).toBeLessThan(entry.frames);
      }
    }
  });

  it('모든 루프 상태의 착지 전환점(exit: true) 간격은 최대 2.2초 이내다', () => {
    for (const p of LOOP_PORTRAITS) {
      const phrases = LOOP_TIMELINES[p];
      let sinceExit = 0;
      let maxGap = 0;
      let exits = 0;
      for (const ph of phrases) {
        for (const st of ph.steps) {
          sinceExit += st.ms;
          if (st.exit) {
            maxGap = Math.max(maxGap, sinceExit);
            sinceExit = 0;
            exits++;
          }
        }
      }
      expect(exits, `${p} exits`).toBeGreaterThanOrEqual(10);
      expect(maxGap, `${p} max exit gap=${maxGap}ms`).toBeLessThanOrEqual(2_200);
    }
  });

  it('+200~300% 구간(gain_karaoke 키)은 elation_200 행진과 gain_kick 하이킥으로 완전 대체되었다', () => {
    const sheets = new Set(LOOP_TIMELINES.gain_karaoke.flatMap(ph => ph.steps.map(st => st.sheet)));
    expect(sheets.has('elation_200')).toBe(true);
    expect(sheets.has('gain_kick')).toBe(true);
    expect(sheets.has('elation')).toBe(true);
    expect(manifest['gain_karaoke' as string]).toBeUndefined();
    expect(manifest['a30_gain_karaoke' as string]).toBeUndefined();
  });
});

describe('박자 끝 착지 전환점 & 즉시 끼어들기 상태 머신 (daromiStage)', () => {
  it('점프 도중 수익률 구간이 바뀌어도 공중에서 끊지 않고 착지(exit)까지 기다린 뒤 prep을 거쳐 전환한다', () => {
    let st = createStageState('gain_star_jump');
    // Advance ~350ms -> mid-air inside first starJumpArc phrase!
    st = tickStage(st, 200);
    st = tickStage(st, 150);
    expect(sampleStageFrame(st).dy).toBeLessThan(-10); // clearly mid-air!

    // Request +200% mid-jump!
    st = requestPortrait(st, 'gain_karaoke');
    expect(st.mode).toBe('loop');
    expect(st.active).toBe('gain_star_jump');
    expect(st.settled).toBe('gain_star_jump');

    // Still mid-jump 200ms later -> still finishing gain_star_jump cleanly!
    st = tickStage(st, 200);
    expect(st.active).toBe('gain_star_jump');

    // Advance until landing triggers prep_offer bridge
    let sawPrep = false;
    for (let i = 0; i < 40; i++) {
      st = tickStage(st, 60);
      if (st.mode === 'bridge' && st.bridgeQueue[0] === 'prep_offer') {
        sawPrep = true;
        break;
      }
    }
    expect(sawPrep).toBe(true);
    expect(st.settled).toBe('gain_star_jump'); // dialogue updates right as new pose lands

    // Finish 350ms prep_offer -> launches gain_karaoke cleanly at frame 0!
    for (let i = 0; i < 10; i++) st = tickStage(st, 50);
    expect(st.mode).toBe('loop');
    expect(st.active).toBe('gain_karaoke');
    expect(st.settled).toBe('gain_karaoke');
  });

  it('착지 전에 수익률이 원래 구간으로 되돌아오면 전환을 취소하고 동작을 끊지 않는다', () => {
    let st = createStageState('gain_star_jump');
    st = tickStage(st, 200);
    st = tickStage(st, 150); // mid-air
    st = requestPortrait(st, 'gain_overhead');
    st = tickStage(st, 150);
    // Wobbles right back to +100% before landing!
    st = requestPortrait(st, 'gain_star_jump');

    // Finish the phrase -> should continue cleanly into phraseIndex 1 of gain_star_jump!
    for (let i = 0; i < 25; i++) st = tickStage(st, 60);
    expect(st.mode).toBe('loop');
    expect(st.active).toBe('gain_star_jump');
    expect(st.phraseIndex).toBe(1);
  });

  it('-5% 폰 경계를 넘나들 때 phone_to_tail 정방향/역방향 브리지를 탄다', () => {
    expect(computeBridges('loss_nod', 'loss_tail_sweat')).toEqual(['phone_to_tail_lower']);
    expect(computeBridges('loss_gasp', 'gain_smile')).toEqual(['phone_to_tail_lift']);
    expect(computeBridges('loss_gasp', 'gain_star_jump')).toEqual(['phone_to_tail_lift', 'prep_crouch']);
  });

  it('강제 청산(liq_shock)과 손절(sl_flinch)은 공중제비 한가운데여도 즉시 끼어든다', () => {
    // 1. Mid-somersault liquidation interrupt!
    let st = createStageState('gain_flip_encore');
    st = tickStage(st, 200);
    st = tickStage(st, 200);
    expect(sampleStageFrame(st).dy).toBeLessThan(-15); // upside down mid-flip!

    st = requestPortrait(st, 'liq_shock');
    expect(st.mode).toBe('interrupt');
    expect(st.active).toBe('liq_shock');
    expect(st.settled).toBe('liq_shock');
    expect(st.stepIndex).toBe(0);

    // Queue liq_down while shock is playing -> finishes full 400ms shock then enters liq_down!
    st = requestPortrait(st, 'liq_down');
    st = tickStage(st, 200);
    expect(st.mode).toBe('interrupt'); // still playing impact!
    st = tickStage(st, 250);
    expect(st.mode).toBe('loop');
    expect(st.active).toBe('liq_down');
    expect(st.settled).toBe('liq_down');

    // 2. Mid-bridge stop-loss interrupt!
    let st2 = createStageState('loss_tail_sweat');
    st2 = requestPortrait(st2, 'gain_smile');
    for (let i = 0; i < 30 && st2.mode !== 'bridge'; i++) st2 = tickStage(st2, 60);
    expect(st2.mode).toBe('bridge');

    st2 = requestPortrait(st2, 'sl_flinch_floor');
    expect(st2.mode).toBe('interrupt');
    expect(st2.active).toBe('sl_flinch_floor');
    expect(st2.settled).toBe('sl_flinch_floor');

    st2 = requestPortrait(st2, 'sl_idle_a');
    st2 = tickStage(st2, 260);
    expect(st2.mode).toBe('loop');
    expect(st2.active).toBe('sl_idle_a');
  });
});
