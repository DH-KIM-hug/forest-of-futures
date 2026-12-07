import { pnlPoses, type PnlPose } from '../../../tradePortrait';
import { gainRiseFor } from './elationTiers';
import { transitionFor } from './portraitTransition';
import {
  BRIDGE_CLIPS,
  FLOOR_PHONE_LOOPS,
  INTERRUPT_CLIPS,
  LOOP_TIMELINES,
  isInterruptPortrait,
  type BridgeClipId,
  type CelStep,
  type LoopPortrait,
  type SheetName,
  type StagePortrait,
} from './daromiTimeline';

export interface StepTransform {
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  sweatY?: number;
}

export interface StageState {
  active: StagePortrait;
  settled: StagePortrait;
  desired: StagePortrait;
  mode: 'loop' | 'bridge' | 'interrupt';
  phraseIndex: number;
  stepIndex: number;
  stepElapsed: number;
  bridgeQueue: BridgeClipId[];
  bridgeTarget: LoopPortrait | null;
  interruptNext: LoopPortrait | null;
  interruptDone: boolean;
  prevTransform: StepTransform | null;
}

export interface RenderFrame {
  sheet: SheetName;
  cel: number;
  dx: number;
  dy: number;
  sx: number;
  sy: number;
  rot: number;
  floorPhone: boolean;
  sweatY?: number;
}

const isPnlPose = (p: StagePortrait): p is PnlPose =>
  (pnlPoses as readonly string[]).includes(p);

export function transformOf(st: CelStep): StepTransform {
  return {
    dx: st.dx ?? 0,
    dy: st.dy ?? 0,
    sx: st.sx ?? 1,
    sy: st.sy ?? 1,
    rot: st.rot ?? 0,
    sweatY: st.sweatY,
  };
}

export function currentStepOf(state: StageState): CelStep {
  if (state.mode === 'interrupt') {
    const clip = INTERRUPT_CLIPS[state.active as keyof typeof INTERRUPT_CLIPS];
    return clip[Math.min(state.stepIndex, clip.length - 1)];
  }
  if (state.mode === 'bridge') {
    const clip = BRIDGE_CLIPS[state.bridgeQueue[0]];
    return clip[Math.min(state.stepIndex, clip.length - 1)];
  }
  const phrases = LOOP_TIMELINES[state.active as LoopPortrait];
  const ph = phrases[state.phraseIndex % phrases.length];
  return ph.steps[Math.min(state.stepIndex, ph.steps.length - 1)];
}

export function computeBridges(from: LoopPortrait, to: LoopPortrait): BridgeClipId[] {
  if (from === to) return [];
  const bridges: BridgeClipId[] = [];

  if (isPnlPose(from) && isPnlPose(to)) {
    const tr = transitionFor(from, to);
    if (tr.phone === 'lower') bridges.push('phone_to_tail_lower');
    if (tr.phone === 'lift') bridges.push('phone_to_tail_lift');
    if ('prep' in tr && tr.prep) bridges.push(tr.prep as BridgeClipId);
    return bridges;
  }

  // Cross-idle floor-phone boundary (e.g. calm -> loss_tail_sweat or loss_gasp -> calm), excluding liq_down
  if (from !== 'liq_down' && to !== 'liq_down') {
    const fromFloor = FLOOR_PHONE_LOOPS.has(from);
    const toFloor = FLOOR_PHONE_LOOPS.has(to);
    if (!fromFloor && toFloor) bridges.push('phone_to_tail_lower');
    if (fromFloor && !toFloor) bridges.push('phone_to_tail_lift');
  }

  // Rising directly from non-PnL idle (e.g. calm) into a prep-gated elation tier
  if (isPnlPose(to)) {
    const rise = gainRiseFor('gain_smile', to);
    if (rise?.prep && from !== 'liq_down') bridges.push(rise.prep as BridgeClipId);
  }

  return bridges;
}

export function createStageState(initial: StagePortrait): StageState {
  const interrupt = isInterruptPortrait(initial);
  return {
    active: initial,
    settled: initial,
    desired: initial,
    mode: interrupt ? 'interrupt' : 'loop',
    phraseIndex: 0,
    stepIndex: 0,
    stepElapsed: 0,
    bridgeQueue: [],
    bridgeTarget: null,
    interruptNext: null,
    interruptDone: false,
    prevTransform: null,
  };
}

export function requestPortrait(
  state: StageState,
  target: StagePortrait,
  opts?: { immediate?: boolean },
): StageState {
  // 1. 강제 청산 / 손절 체결은 즉시 끼어들기! (ZERO wait, cuts mid-air / mid-dance!)
  if (isInterruptPortrait(target)) {
    if (state.mode === 'interrupt' && state.active === target) return state;
    return {
      active: target,
      settled: target,
      desired: target,
      mode: 'interrupt',
      phraseIndex: 0,
      stepIndex: 0,
      stepElapsed: 0,
      bridgeQueue: [],
      bridgeTarget: null,
      interruptNext: null,
      interruptDone: false,
      prevTransform: null,
    };
  }

  // 2. Hard reset (e.g. fresh new trade opened out of liq_down / sl_idle_*)
  if (opts?.immediate) {
    if (state.mode === 'loop' && state.active === target && state.desired === target) return state;
    return createStageState(target);
  }

  // 3. Currently playing an interrupt clip -> chain cleanly into target once impact finishes
  if (state.mode === 'interrupt') {
    if (state.interruptDone) {
      return {
        ...createStageState(target),
        prevTransform: transformOf(currentStepOf(state)),
      };
    }
    return {
      ...state,
      desired: target,
      interruptNext: target,
    };
  }

  // 4. Currently playing a grounded bridge clip -> keep updating target smoothly
  if (state.mode === 'bridge') {
    return {
      ...state,
      desired: target,
      bridgeTarget: target,
    };
  }

  // 5. Normal loop -> NEVER cut mid-motion! Store desired and wait for next grounded exit: true frame.
  //    If target wobbles back to active before landing, desired === active cancels the transition cleanly!
  if (state.desired === target) return state;
  return {
    ...state,
    desired: target,
  };
}

export function tickStage(input: StageState, rawDtMs: number): StageState {
  const dt = Math.max(0, Math.min(rawDtMs, 250));
  if (dt === 0) return input;

  let state: StageState = { ...input, stepElapsed: input.stepElapsed + dt };
  let guard = 0;

  while (guard++ < 32) {
    const cur = currentStepOf(state);
    if (state.stepElapsed < cur.ms) break;

    const overflow = state.stepElapsed - cur.ms;
    const prevT = transformOf(cur);

    if (state.mode === 'interrupt') {
      const clip = INTERRUPT_CLIPS[state.active as keyof typeof INTERRUPT_CLIPS];
      if (state.stepIndex + 1 < clip.length) {
        state = {
          ...state,
          stepIndex: state.stepIndex + 1,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
      } else if (state.interruptNext) {
        const next = state.interruptNext;
        state = {
          active: next,
          settled: next,
          desired: next,
          mode: 'loop',
          phraseIndex: 0,
          stepIndex: 0,
          stepElapsed: overflow,
          bridgeQueue: [],
          bridgeTarget: null,
          interruptNext: null,
          interruptDone: false,
          prevTransform: prevT,
        };
      } else {
        // Hold final impact frame cleanly until caller advances to liq_down / sl_idle_*
        state = {
          ...state,
          stepElapsed: cur.ms,
          interruptDone: true,
        };
        break;
      }
      continue;
    }

    if (state.mode === 'bridge') {
      const clip = BRIDGE_CLIPS[state.bridgeQueue[0]];
      if (state.stepIndex + 1 < clip.length) {
        state = {
          ...state,
          stepIndex: state.stepIndex + 1,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
        continue;
      }
      const finishedBridge = state.bridgeQueue[0];
      const rest = state.bridgeQueue.slice(1);
      if (rest.length > 0) {
        state = {
          ...state,
          bridgeQueue: rest,
          stepIndex: 0,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
        continue;
      }
      // All bridge clips finished -> guard against mid-bridge phone-boundary whipsaw!
      const next = (state.bridgeTarget ?? state.desired) as LoopPortrait;
      if (finishedBridge === 'phone_to_tail_lower' && !FLOOR_PHONE_LOOPS.has(next)) {
        state = {
          ...state,
          bridgeQueue: ['phone_to_tail_lift'],
          stepIndex: 0,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
        continue;
      }
      if (finishedBridge === 'phone_to_tail_lift' && FLOOR_PHONE_LOOPS.has(next)) {
        state = {
          ...state,
          bridgeQueue: ['phone_to_tail_lower'],
          stepIndex: 0,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
        continue;
      }
      state = {
        active: next,
        settled: next,
        desired: next,
        mode: 'loop',
        phraseIndex: 0,
        stepIndex: 0,
        stepElapsed: overflow,
        bridgeQueue: [],
        bridgeTarget: null,
        interruptNext: null,
        interruptDone: false,
        prevTransform: prevT,
      };
      continue;
    }

    // mode === 'loop'
    if (cur.exit && state.desired !== state.active && !isInterruptPortrait(state.desired)) {
      const target = state.desired as LoopPortrait;
      const bridges = computeBridges(state.active as LoopPortrait, target);
      if (bridges.length > 0) {
        state = {
          ...state,
          mode: 'bridge',
          bridgeQueue: bridges,
          bridgeTarget: target,
          stepIndex: 0,
          stepElapsed: overflow,
          prevTransform: prevT,
        };
      } else {
        state = {
          active: target,
          settled: target,
          desired: target,
          mode: 'loop',
          phraseIndex: 0,
          stepIndex: 0,
          stepElapsed: overflow,
          bridgeQueue: [],
          bridgeTarget: null,
          interruptNext: null,
          interruptDone: false,
          prevTransform: prevT,
        };
      }
      continue;
    }

    const phrases = LOOP_TIMELINES[state.active as LoopPortrait];
    const ph = phrases[state.phraseIndex % phrases.length];
    if (state.stepIndex + 1 < ph.steps.length) {
      state = {
        ...state,
        stepIndex: state.stepIndex + 1,
        stepElapsed: overflow,
        prevTransform: prevT,
      };
    } else {
      state = {
        ...state,
        phraseIndex: (state.phraseIndex + 1) % phrases.length,
        stepIndex: 0,
        stepElapsed: overflow,
        prevTransform: prevT,
      };
    }
  }

  return state;
}

const smooth = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Sample current cel + buttery 60fps interpolated secondary motion transform. */
export function sampleStageFrame(state: StageState): RenderFrame {
  const cur = currentStepOf(state);
  const target = transformOf(cur);
  const prev = state.prevTransform;
  if (!prev) {
    return {
      sheet: cur.sheet,
      cel: cur.cel,
      dx: target.dx,
      dy: target.dy,
      sx: target.sx,
      sy: target.sy,
      rot: target.rot,
      floorPhone: Boolean(cur.floorPhone),
      sweatY: target.sweatY,
    };
  }
  const rawT = cur.ms > 0 ? Math.min(1, state.stepElapsed / (cur.ms * 0.72)) : 1;
  const t = smooth(Math.max(0, rawT));
  const sweatY = target.sweatY === undefined
    ? undefined
    : (prev.sweatY !== undefined && target.sweatY >= prev.sweatY
        ? lerp(prev.sweatY, target.sweatY, t)
        : target.sweatY);

  return {
    sheet: cur.sheet,
    cel: cur.cel,
    dx: lerp(prev.dx, target.dx, t),
    dy: lerp(prev.dy, target.dy, t),
    sx: lerp(prev.sx, target.sx, t),
    sy: lerp(prev.sy, target.sy, t),
    rot: lerp(prev.rot, target.rot, t),
    floorPhone: Boolean(cur.floorPhone),
    sweatY,
  };
}
