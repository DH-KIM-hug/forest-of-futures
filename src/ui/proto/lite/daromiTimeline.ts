import type { Portrait } from './positionPortrait';

/** All 56 normalized 192x232 RGBA WebP strips in src/ui/proto/img/v6/hero/sheets/. */
export type SheetName =
  | 'floor_phone' | 'sweat_drop'
  | 'calm' | 'calm_watch' | 'cold_sweat' | 'wailing' | 'wailing_watch' | 'a30_wailing'
  | 'loss_nod' | 'a30_loss_nod' | 'dazed'
  | 'loss_tail_sweat' | 'tail_grip' | 'deep_loss' | 'a30_loss_tail_sweat'
  | 'loss_gasp' | 'a30_loss_gasp'
  | 'loss_stagger' | 'a30_loss_stagger'
  | 'loss_curl_cry' | 'a30_loss_curl_cry'
  | 'a30_gain_smile' | 'gain_bounce' | 'gain_tail' | 'a30_gain_hug' | 'a30_gain_heel'
  | 'gain_hum' | 'a30_gain_hum'
  | 'gain_overhead' | 'a30_gain_overhead'
  | 'gain_star_jump' | 'a30_gain_star_jump' | 'elation' | 'gain_kick'
  | 'elation_200'
  | 'gain_turn' | 'a30_gain_turn' | 'gain_spin_solo' | 'elation_300'
  | 'gain_flip_encore' | 'a30_gain_flip_encore' | 'elation_500'
  | 'liq_down' | 'a30_sl_idle_a' | 'sl_idle_b'
  | 'prep_stretch' | 'prep_phone' | 'prep_crouch' | 'prep_offer' | 'prep_twist' | 'prep_tuck'
  | 'phone_to_tail'
  | 'liq_shock' | 'liq_shock_floor' | 'sl_flinch' | 'sl_flinch_floor';

export const LOOP_PORTRAITS = [
  'calm', 'calm_watch', 'cold_sweat', 'wailing', 'wailing_watch',
  'loss_nod', 'loss_tail_sweat', 'loss_gasp', 'loss_stagger', 'loss_curl_cry',
  'gain_smile', 'gain_tail', 'gain_hug', 'gain_heel', 'gain_hum',
  'gain_overhead', 'gain_star_jump', 'gain_karaoke', 'gain_turn', 'gain_flip_encore',
  'liq_down', 'sl_idle_a', 'sl_idle_b',
] as const;

export type LoopPortrait = typeof LOOP_PORTRAITS[number];

export const INTERRUPT_PORTRAITS = [
  'liq_shock', 'liq_shock_floor', 'sl_flinch', 'sl_flinch_floor',
] as const;

export type InterruptPortrait = typeof INTERRUPT_PORTRAITS[number];

export type StagePortrait = LoopPortrait | InterruptPortrait;

export type BridgeClipId =
  | 'prep_stretch' | 'prep_phone' | 'prep_crouch' | 'prep_offer' | 'prep_twist' | 'prep_tuck'
  | 'phone_to_tail_lower' | 'phone_to_tail_lift';

export interface CelStep {
  sheet: SheetName;
  cel: number;
  ms: number;
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
  rot?: number;
  floorPhone?: boolean;
  sweatY?: number;
  /** Grounded beat / landing frame where a pending pose change can seamlessly launch. */
  exit?: boolean;
}

export interface Phrase {
  id: string;
  steps: CelStep[];
}

export const FLOOR_PHONE_LOOPS = new Set<LoopPortrait>([
  'loss_tail_sweat', 'loss_gasp', 'loss_stagger', 'loss_curl_cry', 'liq_down',
]);

export function isInterruptPortrait(p: StagePortrait): p is InterruptPortrait {
  return (INTERRUPT_PORTRAITS as readonly string[]).includes(p);
}

const LEGACY_TO_STAGE: Partial<Record<Portrait, StagePortrait>> = {
  loss_dazed: 'loss_tail_sweat',
  loss_dazed_watch: 'loss_tail_sweat',
  tail_grip: 'loss_gasp',
  deep_loss: 'loss_stagger',
  crash: 'loss_curl_cry',
  gain_bounce: 'gain_overhead',
  elation: 'gain_star_jump',
  gain_kick: 'gain_karaoke',
  elation_200: 'gain_karaoke',
  gain_spin_solo: 'gain_turn',
  elation_300: 'gain_turn',
  elation_500: 'gain_flip_encore',
};

export function canonicalStagePortrait(p: Portrait): StagePortrait {
  const mapped = LEGACY_TO_STAGE[p] ?? p;
  if ((INTERRUPT_PORTRAITS as readonly string[]).includes(mapped)) return mapped as InterruptPortrait;
  if ((LOOP_PORTRAITS as readonly string[]).includes(mapped)) return mapped as LoopPortrait;
  return 'calm';
}

// ---------------------------------------------------------------------------
// Step & Phrase builders (volume-preserving squash/stretch around (96, 212))
// ---------------------------------------------------------------------------
interface StepOpts {
  dx?: number;
  dy?: number;
  sx?: number;
  sy?: number;
  rot?: number;
  floorPhone?: boolean;
  sweatY?: number;
  exit?: boolean;
}

function step(sheet: SheetName, cel: number, ms: number, opts?: StepOpts): CelStep {
  const out: CelStep = { sheet, cel, ms };
  if (opts?.dx) out.dx = opts.dx;
  if (opts?.dy) out.dy = opts.dy;
  if (opts?.sy !== undefined) {
    out.sy = opts.sy;
    out.sx = opts.sx ?? Number((1 / Math.sqrt(opts.sy)).toFixed(4));
  } else if (opts?.sx !== undefined) {
    out.sx = opts.sx;
  }
  if (opts?.rot) out.rot = opts.rot;
  if (opts?.floorPhone) out.floorPhone = true;
  if (opts?.sweatY !== undefined) out.sweatY = opts.sweatY;
  if (opts?.exit) out.exit = true;
  return out;
}

function phrase(id: string, steps: CelStep[]): Phrase {
  const copy = steps.map((st, idx) => (idx === steps.length - 1 ? { ...st, exit: true } : st));
  return { id, steps: copy };
}

// ===========================================================================
// Reusable Choreographic Phrase Motifs (each 0.9s – 1.85s, ending grounded!)
// ===========================================================================

// --- Calm & Watch motifs ---
const calmBreathe = (sheet: 'calm' | 'calm_watch', id: string, dir = 1): Phrase => phrase(id, [
  step(sheet, 0, 380, { sy: 1.0 }),
  step(sheet, 1, 420, { sy: 1.018, rot: 0.9 * dir }),
  step(sheet, 0, 380, { sy: 0.992 }),
  step(sheet, 0, 320, { sy: 1.0 }),
]);

const calmBlink = (sheet: 'calm' | 'calm_watch', id: string, double = false): Phrase => phrase(id, double ? [
  step(sheet, 0, 260),
  step(sheet, 2, 70), step(sheet, 3, 100), step(sheet, 4, 70),
  step(sheet, 0, 240, { sy: 1.01 }),
  step(sheet, 2, 70), step(sheet, 3, 100), step(sheet, 4, 70),
  step(sheet, 1, 360, { sy: 1.014 }),
  step(sheet, 0, 260),
] : [
  step(sheet, 0, 340),
  step(sheet, 2, 75), step(sheet, 3, 115), step(sheet, 4, 75),
  step(sheet, 1, 420, { sy: 1.016, rot: -1.1 }),
  step(sheet, 0, 375),
]);

const calmCuriousTilt = (sheet: 'calm' | 'calm_watch', id: string, dir = 1): Phrase => phrase(id, [
  step(sheet, 0, 260),
  step(sheet, 1, 320, { sy: 1.02, rot: 2.2 * dir }),
  step(sheet, 1, 420, { sy: 1.01, rot: 2.6 * dir }),
  step(sheet, 0, 300, { sy: 0.99, rot: 0.5 * dir }),
  step(sheet, 0, 280),
]);

// --- Cold Sweat & Dazed motifs ---
const coldSweatShiver = (id: string, intense = false): Phrase => phrase(id, [
  step('cold_sweat', 0, 180, { dx: 0, sy: 1.0 }),
  step('cold_sweat', 1, 140, { dx: intense ? -2.2 : -1.2, sy: 0.985, sweatY: 82 }),
  step('cold_sweat', 2, 140, { dx: intense ? 2.2 : 1.2, sy: 0.98, sweatY: 92 }),
  step('cold_sweat', 3, 160, { dx: intense ? -1.8 : -1.0, sy: 0.975, sweatY: 104 }),
  step('cold_sweat', 4, 150, { dx: intense ? 1.8 : 1.0, sy: 0.985, sweatY: 114 }),
  step('cold_sweat', 5, 190, { dx: 0, sy: 0.995 }),
  step('cold_sweat', 0, 260, { dx: 0, sy: 1.0 }),
]);

const coldSweatGulp = (id: string): Phrase => phrase(id, [
  step('cold_sweat', 0, 220, { sy: 1.015 }),
  step('cold_sweat', 2, 240, { sy: 0.96, rot: -1.4, sweatY: 86 }),
  step('cold_sweat', 3, 280, { sy: 0.975, rot: 1.2, sweatY: 98 }),
  step('cold_sweat', 4, 240, { sy: 1.01, sweatY: 112 }),
  step('cold_sweat', 5, 220, { sy: 0.995 }),
  step('cold_sweat', 0, 240),
]);

const dazedSway = (id: string, slow = false): Phrase => {
  const t = slow ? 140 : 105;
  return phrase(id, [
    step('dazed', 0, t, { rot: 0 }),
    step('dazed', 1, t, { rot: -1.4, sy: 0.99 }),
    step('dazed', 2, t, { rot: -2.4, sy: 0.98 }),
    step('dazed', 3, t, { rot: -1.8, sy: 0.99 }),
    step('dazed', 4, t, { rot: 0, sy: 1.01 }),
    step('dazed', 5, t, { rot: 1.4, sy: 0.99 }),
    step('dazed', 6, t, { rot: 2.4, sy: 0.98 }),
    step('dazed', 7, t, { rot: 1.8, sy: 0.99 }),
    step('dazed', 8, t, { rot: 0.6, sy: 1.0 }),
    step('dazed', 9, t, { rot: -1.0, sy: 0.99 }),
    step('dazed', 10, t, { rot: -0.5, sy: 1.0 }),
    step('dazed', 11, t + 60, { rot: 0, sy: 1.0 }),
  ]);
};

// --- Wailing motifs ---
const wailingSob = (sheet: 'wailing' | 'wailing_watch', id: string, deep = false): Phrase => phrase(id, [
  step(sheet, 0, 220, { sy: 1.0 }),
  step(sheet, 1, 180, { dx: -1.4, sy: 0.985 }),
  step(sheet, 2, 180, { dx: 1.4, sy: deep ? 0.96 : 0.98 }),
  step(sheet, 3, 220, { dx: -1.6, sy: deep ? 0.955 : 0.975 }),
  step(sheet, 4, 180, { dx: 1.4, sy: 0.985 }),
  step(sheet, 5, 200, { dx: 0, sy: 1.005 }),
  step(sheet, 0, 260, { sy: 1.0 }),
]);

const wailingPawWipe = (id: string): Phrase => phrase(id, [
  step('a30_wailing', 0, 190),
  step('a30_wailing', 1, 200, { sy: 0.99 }),
  step('a30_wailing', 2, 200, { sy: 0.98 }),
  step('a30_wailing', 3, 240, { dx: -1.2, sy: 0.97 }),
  step('a30_wailing', 4, 280, { sy: 1.01, rot: -1.5 }), // cute paw wiping tears!
  step('a30_wailing', 5, 220, { sy: 0.985 }),
  step('a30_wailing', 6, 220, { sy: 0.99 }),
  step('a30_wailing', 7, 250, { sy: 1.0 }),
]);

// --- Loss motifs ---
const lossNodPhrase = (id: string, double = false): Phrase => phrase(id, double ? [
  step('loss_nod', 0, 200),
  step('loss_nod', 1, 150, { sy: 0.985 }),
  step('loss_nod', 2, 170, { sy: 0.968, rot: 1.2 }),
  step('loss_nod', 3, 170, { sy: 0.995 }),
  step('loss_nod', 4, 160, { sy: 0.972, rot: 1.0 }),
  step('loss_nod', 5, 190, { sy: 1.005 }),
  step('loss_nod', 0, 260),
] : [
  step('loss_nod', 0, 260),
  step('loss_nod', 1, 200, { sy: 0.99 }),
  step('loss_nod', 2, 240, { sy: 0.97, rot: 1.4 }),
  step('loss_nod', 3, 220, { sy: 0.985 }),
  step('loss_nod', 4, 220, { sy: 1.005 }),
  step('loss_nod', 5, 260),
]);

const lossNodDeepFrown = (id: string): Phrase => phrase(id, [
  step('a30_loss_nod', 0, 200),
  step('a30_loss_nod', 1, 190, { sy: 0.99 }),
  step('a30_loss_nod', 2, 190, { sy: 0.975 }),
  step('a30_loss_nod', 3, 280, { sy: 0.955, rot: 1.8 }), // deep solemn nod
  step('a30_loss_nod', 4, 200, { sy: 0.985 }),
  step('a30_loss_nod', 5, 200, { sy: 1.005 }),
  step('a30_loss_nod', 7, 320, { sy: 0.98, rot: -1.0 }), // worried frown!
  step('a30_loss_nod', 6, 220, { sy: 1.0 }),
]);

const tailSweatTremble = (id: string, drop = true): Phrase => phrase(id, [
  step('loss_tail_sweat', 0, 200, { floorPhone: true }),
  step('loss_tail_sweat', 1, 170, { dx: -1.6, sy: 0.985, floorPhone: true, sweatY: drop ? 84 : undefined }),
  step('loss_tail_sweat', 2, 170, { dx: 1.6, sy: 0.98, floorPhone: true, sweatY: drop ? 94 : undefined }),
  step('loss_tail_sweat', 3, 180, { dx: -1.8, sy: 0.975, floorPhone: true, sweatY: drop ? 105 : undefined }),
  step('loss_tail_sweat', 4, 170, { dx: 1.4, sy: 0.985, floorPhone: true, sweatY: drop ? 116 : undefined }),
  step('loss_tail_sweat', 5, 200, { dx: 0, sy: 0.995, floorPhone: true }),
  step('loss_tail_sweat', 0, 250, { floorPhone: true }),
]);

const tailGripPeek = (id: string): Phrase => phrase(id, [
  step('tail_grip', 0, 220, { floorPhone: true, sweatY: 84 }),
  step('tail_grip', 1, 180, { dx: -1.2, sy: 0.985, floorPhone: true, sweatY: 94 }),
  step('tail_grip', 2, 190, { dx: 1.4, sy: 0.98, floorPhone: true, sweatY: 104 }),
  step('tail_grip', 3, 210, { dx: -1.4, sy: 0.975, floorPhone: true, sweatY: 114 }),
  step('tail_grip', 4, 190, { dx: 1.0, sy: 0.99, floorPhone: true }),
  step('tail_grip', 5, 210, { floorPhone: true }),
  step('tail_grip', 0, 240, { floorPhone: true }),
]);

const deepLossBrace = (id: string): Phrase => phrase(id, [
  step('deep_loss', 0, 190, { floorPhone: true }),
  step('deep_loss', 1, 160, { dx: -1.8, sy: 0.975, floorPhone: true }),
  step('deep_loss', 2, 160, { dx: 1.8, sy: 0.97, floorPhone: true }),
  step('deep_loss', 3, 180, { dx: -2.0, sy: 0.965, floorPhone: true }),
  step('deep_loss', 4, 160, { dx: 1.6, sy: 0.975, floorPhone: true }),
  step('deep_loss', 5, 190, { dx: 0, sy: 0.99, floorPhone: true }),
  step('deep_loss', 0, 240, { floorPhone: true }),
]);

const a30TailNibble = (id: string): Phrase => phrase(id, [
  step('a30_loss_tail_sweat', 0, 220, { floorPhone: true }),
  step('a30_loss_tail_sweat', 1, 190, { sy: 0.99, floorPhone: true }),
  step('a30_loss_tail_sweat', 2, 180, { dx: -1.5, sy: 0.98, floorPhone: true }),
  step('a30_loss_tail_sweat', 3, 180, { dx: 1.5, sy: 0.975, floorPhone: true }),
  step('a30_loss_tail_sweat', 4, 240, { sy: 0.985, rot: -1.2, floorPhone: true }), // nervous tail nibble!
  step('a30_loss_tail_sweat', 5, 200, { floorPhone: true }),
  step('a30_loss_tail_sweat', 6, 200, { sy: 0.99, floorPhone: true }),
  step('a30_loss_tail_sweat', 7, 230, { floorPhone: true }),
]);

const lossGaspPhrase = (id: string, sharp = false): Phrase => phrase(id, [
  step('loss_gasp', 0, 160, { floorPhone: true }),
  step('loss_gasp', 1, 120, { sy: 1.03, dy: -2, floorPhone: true }),
  step('loss_gasp', 2, 130, { sy: 1.05, dy: sharp ? -4 : -2.5, floorPhone: true }),
  step('loss_gasp', 3, 150, { sy: 1.03, rot: -1.5, floorPhone: true }),
  step('loss_gasp', 4, 160, { sy: 0.98, rot: -2.0, floorPhone: true }),
  step('loss_gasp', 5, 150, { sy: 0.97, dx: -1.2, floorPhone: true }),
  step('loss_gasp', 6, 150, { sy: 0.98, dx: 1.2, floorPhone: true }),
  step('loss_gasp', 7, 150, { sy: 0.99, floorPhone: true }),
  step('loss_gasp', 8, 170, { sy: 0.985, floorPhone: true }),
  step('loss_gasp', 9, 220, { floorPhone: true }),
]);

const a30GaspSigh = (id: string): Phrase => phrase(id, [
  step('a30_loss_gasp', 0, 190, { floorPhone: true }),
  step('a30_loss_gasp', 1, 180, { sy: 1.015, floorPhone: true }),
  step('a30_loss_gasp', 2, 190, { sy: 1.035, dy: -2, floorPhone: true }),
  step('a30_loss_gasp', 3, 240, { sy: 1.045, dy: -3, rot: -1.5, floorPhone: true }), // big gasp!
  step('a30_loss_gasp', 4, 190, { sy: 0.99, floorPhone: true }),
  step('a30_loss_gasp', 5, 260, { sy: 0.96, rot: 1.4, floorPhone: true }), // closed-eye sigh
  step('a30_loss_gasp', 6, 230, { sy: 0.975, floorPhone: true }), // sad gaze at phone
  step('a30_loss_gasp', 7, 240, { floorPhone: true }),
]);

const lossStaggerPhrase = (id: string, dir = 1): Phrase => phrase(id, [
  step('loss_stagger', 0, 160, { floorPhone: true }),
  step('loss_stagger', 1, 140, { dx: -3 * dir, rot: -2.5 * dir, sy: 0.98, floorPhone: true }),
  step('loss_stagger', 2, 150, { dx: -5 * dir, rot: -4.0 * dir, sy: 0.96, floorPhone: true }),
  step('loss_stagger', 3, 150, { dx: -2 * dir, rot: -2.0 * dir, sy: 0.98, floorPhone: true }),
  step('loss_stagger', 4, 140, { dx: 2 * dir, rot: 2.0 * dir, sy: 1.01, floorPhone: true }),
  step('loss_stagger', 5, 160, { dx: 5 * dir, rot: 4.0 * dir, sy: 0.96, floorPhone: true }),
  step('loss_stagger', 6, 150, { dx: 3 * dir, rot: 2.5 * dir, sy: 0.98, floorPhone: true }),
  step('loss_stagger', 7, 150, { dx: -2 * dir, rot: -1.5 * dir, sy: 0.985, floorPhone: true }),
  step('loss_stagger', 8, 160, { dx: 1 * dir, rot: 0.8 * dir, sy: 0.995, floorPhone: true }),
  step('loss_stagger', 9, 220, { floorPhone: true }),
]);

const a30StaggerReach = (id: string): Phrase => phrase(id, [
  step('a30_loss_stagger', 0, 190, { floorPhone: true }),
  step('a30_loss_stagger', 1, 180, { dx: 1.5, rot: 1.2, floorPhone: true }),
  step('a30_loss_stagger', 2, 190, { dx: 3.0, rot: 2.4, sy: 0.985, floorPhone: true }),
  step('a30_loss_stagger', 3, 210, { dx: 4.5, dy: -3, rot: 3.6, sy: 1.02, floorPhone: true }), // loses balance!
  step('a30_loss_stagger', 4, 210, { dx: 2.5, rot: 2.2, sy: 0.96, floorPhone: true }),
  step('a30_loss_stagger', 5, 200, { dx: 1.5, rot: 1.5, sy: 0.975, floorPhone: true }),
  step('a30_loss_stagger', 6, 200, { dx: 0.5, rot: 0.6, sy: 0.99, floorPhone: true }),
  step('a30_loss_stagger', 7, 240, { floorPhone: true }),
]);

const lossCurlCryPhrase = (id: string, shiver = 1.6): Phrase => phrase(id, [
  step('loss_curl_cry', 0, 180, { floorPhone: true }),
  step('loss_curl_cry', 1, 150, { dx: -shiver, sy: 0.98, floorPhone: true }),
  step('loss_curl_cry', 2, 150, { dx: shiver, sy: 0.97, floorPhone: true }),
  step('loss_curl_cry', 3, 170, { dx: -shiver * 1.1, sy: 0.965, floorPhone: true }),
  step('loss_curl_cry', 4, 150, { dx: shiver * 1.1, sy: 0.975, floorPhone: true }),
  step('loss_curl_cry', 5, 170, { dx: -shiver * 0.8, sy: 0.985, floorPhone: true }),
  step('loss_curl_cry', 6, 170, { dx: shiver * 0.6, sy: 0.99, floorPhone: true }),
  step('loss_curl_cry', 7, 240, { floorPhone: true }),
]);

const a30WaterfallCry = (id: string): Phrase => phrase(id, [
  step('a30_loss_curl_cry', 0, 190, { floorPhone: true }),
  step('a30_loss_curl_cry', 1, 190, { sy: 0.98, floorPhone: true }),
  step('a30_loss_curl_cry', 2, 190, { dx: -1.4, sy: 0.975, floorPhone: true }),
  step('a30_loss_curl_cry', 3, 210, { dx: 1.4, sy: 0.97, floorPhone: true }),
  step('a30_loss_curl_cry', 4, 240, { dx: -1.8, sy: 0.96, floorPhone: true }), // waterfall tears!
  step('a30_loss_curl_cry', 5, 240, { dx: 1.8, sy: 0.965, floorPhone: true }), // waterfall shaking!
  step('a30_loss_curl_cry', 6, 230, { sy: 0.985, floorPhone: true }), // sniffle
  step('a30_loss_curl_cry', 7, 250, { floorPhone: true }), // deflated hush
]);

// --- Gain motifs (+0% .. +500%+) ---
const gainSmilePhrase = (id: string, dir = 1): Phrase => phrase(id, [
  step('a30_gain_smile', 0, 260),
  step('a30_gain_smile', 1, 220, { sy: 1.01 }),
  step('a30_gain_smile', 2, 200, { dy: -1.5, sy: 1.022, rot: -1.4 * dir }),
  step('a30_gain_smile', 3, 380, { dy: -2.0, sy: 1.026, rot: -1.8 * dir }),
  step('a30_gain_smile', 4, 220, { dy: -1.0, sy: 1.01, rot: -0.6 * dir }),
  step('a30_gain_smile', 5, 240, { sy: 0.992 }),
  step('a30_gain_smile', 7, 240),
]);

const gainBounceSway = (id: string, lively = false): Phrase => {
  const t = lively ? 160 : 210;
  const lift = lively ? -3.5 : -2.0;
  return phrase(id, [
    step('gain_bounce', 0, t, { sy: 0.975 }),
    step('gain_bounce', 1, t + 40, { dx: 2.5, dy: lift, sy: 1.03, rot: 2.2 }),
    step('gain_bounce', 2, t, { sy: 0.975 }),
    step('gain_bounce', 3, t + 40, { dx: -2.5, dy: lift, sy: 1.03, rot: -2.2 }),
    step('gain_bounce', 0, t + 40, { sy: 0.985 }),
    step('gain_bounce', 0, t, { sy: 1.0 }),
  ]);
};

const gainTailWag = (id: string, fast = false): Phrase => {
  const t = fast ? 120 : 155;
  return phrase(id, [
    step('gain_tail', 0, t, { sy: 0.985 }),
    step('gain_tail', 1, t, { dy: -1.5, sy: 1.02, rot: -1.6 }),
    step('gain_tail', 2, t, { dy: -2.5, sy: 1.03, rot: -2.4 }),
    step('gain_tail', 3, t + 30, { dy: -3.0, sy: 1.035, rot: -2.6 }),
    step('gain_tail', 4, t, { dy: -1.5, sy: 1.01, rot: -0.8 }),
    step('gain_tail', 5, t, { sy: 0.98, rot: 0.8 }),
    step('gain_tail', 6, t + 30, { dy: -2.5, sy: 1.03, rot: 2.2 }),
    step('gain_tail', 7, t + 60, { sy: 1.0 }),
  ]);
};

const gainHugNuzzle = (id: string, dir = 1): Phrase => phrase(id, [
  step('a30_gain_hug', 0, 200),
  step('a30_gain_hug', 1, 180, { dy: -1.5, sy: 1.022 }),
  step('a30_gain_hug', 2, 180, { dy: -1.0, sy: 1.015, rot: -1.5 * dir }),
  step('a30_gain_hug', 3, 220, { dy: -1.8, sy: 1.025, rot: -3.2 * dir }),
  step('a30_gain_hug', 4, 260, { sy: 0.975, rot: -4.0 * dir }),
  step('a30_gain_hug', 3, 200, { dy: -1.5, sy: 1.02, rot: 2.8 * dir }),
  step('a30_gain_hug', 5, 200, { sy: 0.99 }),
  step('a30_gain_hug', 7, 240),
]);

const gainHeelTap = (id: string, double = false): Phrase => phrase(id, double ? [
  step('a30_gain_heel', 0, 140, { sy: 0.97 }),
  step('a30_gain_heel', 1, 130, { dy: -2.5, sy: 1.03, rot: -1.5 }),
  step('a30_gain_heel', 2, 150, { dy: -4.0, sy: 1.04, rot: -2.2 }),
  step('a30_gain_heel', 3, 130, { sy: 0.965 }),
  step('a30_gain_heel', 4, 140, { dy: -2.5, sy: 1.03, rot: 1.5 }),
  step('a30_gain_heel', 5, 160, { dy: -4.5, sy: 1.045, rot: 2.2 }),
  step('a30_gain_heel', 6, 150, { sy: 0.975 }),
  step('a30_gain_heel', 7, 200),
] : [
  step('a30_gain_heel', 0, 200),
  step('a30_gain_heel', 1, 180, { dy: -2.0, sy: 1.025 }),
  step('a30_gain_heel', 2, 220, { dy: -3.5, sy: 1.035, rot: -1.8 }),
  step('a30_gain_heel', 3, 190, { sy: 0.975 }),
  step('a30_gain_heel', 5, 220, { dy: -3.5, sy: 1.035, rot: 1.8 }),
  step('a30_gain_heel', 6, 190, { sy: 0.985 }),
  step('a30_gain_heel', 7, 240),
]);

const gainHumSway = (id: string, dir = 1): Phrase => phrase(id, [
  step('gain_hum', 0, 180, { sy: 0.985 }),
  step('gain_hum', 1, 160, { dy: -1.5, sy: 1.02, rot: -2.0 * dir }),
  step('gain_hum', 2, 180, { dy: -2.5, sy: 1.03, rot: -3.0 * dir }),
  step('gain_hum', 3, 170, { dy: -1.0, sy: 1.0, rot: -1.0 * dir }),
  step('gain_hum', 4, 170, { sy: 0.98, rot: 1.0 * dir }),
  step('gain_hum', 5, 180, { dy: -2.5, sy: 1.03, rot: 3.0 * dir }),
  step('gain_hum', 6, 170, { dy: -1.0, sy: 1.01, rot: 1.2 * dir }),
  step('gain_hum', 7, 210),
]);

const a30HumTailFan = (id: string): Phrase => phrase(id, [
  step('a30_gain_hum', 0, 220),
  step('a30_gain_hum', 1, 200, { dy: -1.5, sy: 1.02 }),
  step('a30_gain_hum', 2, 280, { dy: -3.0, sy: 1.035, rot: -2.5 }), // fluffy fanned-out tail happy hum!
  step('a30_gain_hum', 3, 280, { dy: -1.5, sy: 1.02, rot: 2.2 }),   // cozy closed-eye hum!
  step('a30_gain_hum', 4, 220, { sy: 0.99 }),
  step('a30_gain_hum', 5, 240),
]);

const gainOverheadHop = (id: string, high = false): Phrase => {
  const lift = high ? -11 : -8;
  return phrase(id, [
    step('gain_overhead', 0, 140, { sy: 0.95 }),
    step('gain_overhead', 1, 110, { dy: lift * 0.4, sy: 1.03 }),
    step('gain_overhead', 2, 120, { dy: lift * 0.85, sy: 1.045, rot: -2.0 }),
    step('gain_overhead', 3, 140, { dy: lift, sy: 1.04, rot: 0 }),
    step('gain_overhead', 4, 130, { dy: lift * 0.9, sy: 1.03, rot: 2.0 }),
    step('gain_overhead', 5, 110, { dy: lift * 0.4, sy: 1.01 }),
    step('gain_overhead', 6, 140, { sy: 0.94 }),
    step('gain_overhead', 7, 150, { dy: -3, sy: 1.02, rot: -1.5 }),
    step('gain_overhead', 8, 150, { dy: -3, sy: 1.02, rot: 1.5 }),
    step('gain_overhead', 9, 180),
  ]);
};

const a30OverheadDoubleHop = (id: string): Phrase => phrase(id, [
  step('a30_gain_overhead', 0, 160),
  step('a30_gain_overhead', 1, 150, { sy: 0.94 }),
  step('a30_gain_overhead', 2, 160, { dy: -8, sy: 1.04, rot: -2.0 }),
  step('a30_gain_overhead', 3, 180, { dy: -11, sy: 1.05, rot: 2.0 }),
  step('a30_gain_overhead', 4, 160, { sy: 0.95 }),
  step('a30_gain_overhead', 5, 160, { dy: -4, sy: 1.02, rot: -1.5 }),
  step('a30_gain_overhead', 6, 160, { dy: -4, sy: 1.02, rot: 1.5 }),
  step('a30_gain_overhead', 7, 200),
]);

const starJumpArc = (id: string, lift = 22): Phrase => phrase(id, [
  step('gain_star_jump', 0, 120, { sy: 0.94 }),
  step('gain_star_jump', 1, 100, { sy: 0.91 }),
  step('gain_star_jump', 2, 95, { dy: -lift * 0.45, sy: 1.05 }),
  step('gain_star_jump', 3, 100, { dy: -lift * 0.85, sy: 1.06, rot: -2.0 }),
  step('gain_star_jump', 4, 115, { dy: -lift, sy: 1.04, rot: 0 }),
  step('gain_star_jump', 5, 120, { dy: -lift, sy: 1.03, rot: 2.0 }),
  step('gain_star_jump', 6, 115, { dy: -lift * 0.9, sy: 1.02, rot: 0 }),
  step('gain_star_jump', 7, 100, { dy: -lift * 0.65, sy: 1.01 }),
  step('gain_star_jump', 8, 95, { dy: -lift * 0.3, sy: 1.0 }),
  step('gain_star_jump', 9, 110, { sy: 0.92 }),
  step('gain_star_jump', 10, 130, { sy: 1.02 }),
  step('gain_star_jump', 11, 160),
]);

const patagiumStarGlide = (id: string): Phrase => phrase(id, [
  step('a30_gain_star_jump', 0, 160),
  step('a30_gain_star_jump', 1, 150, { sy: 0.92 }), // crouch anticipation
  step('a30_gain_star_jump', 2, 160, { dy: -16, sy: 1.05, rot: -2.5 }), // star-eyes takeoff!
  step('a30_gain_star_jump', 3, 280, { dy: -24, sy: 1.03, rot: 1.5 }),  // FLYING-SQUIRREL PATAGIUM WINGS GLIDE!!
  step('a30_gain_star_jump', 4, 170, { dy: -8, sy: 0.97 }),
  step('a30_gain_star_jump', 5, 220, { sy: 0.94 }), // proud star-eyes land!
  step('a30_gain_star_jump', 6, 190, { sy: 1.01 }),
  step('a30_gain_star_jump', 7, 200),
]);

const elationCheer = (id: string, double = true): Phrase => phrase(id, double ? [
  step('elation', 0, 140, { sy: 0.95 }),
  step('elation', 1, 130, { dy: -6, sy: 1.04, rot: -2.5 }),
  step('elation', 2, 160, { dy: -10, sy: 1.05 }),
  step('elation', 3, 150, { dy: -6, sy: 1.02, rot: 2.5 }),
  step('elation', 0, 130, { sy: 0.94 }),
  step('elation', 2, 170, { dy: -11, sy: 1.05, rot: -2.0 }),
  step('elation', 3, 160, { dy: -7, sy: 1.03, rot: 2.0 }),
  step('elation', 0, 180),
] : [
  step('elation', 0, 170, { sy: 0.96 }),
  step('elation', 1, 160, { dy: -5, sy: 1.03, rot: -2.0 }),
  step('elation', 2, 220, { dy: -9, sy: 1.045 }),
  step('elation', 3, 200, { dy: -5, sy: 1.02, rot: 2.0 }),
  step('elation', 0, 220),
]);

// +200~300% replacement stars: Marching High-Step Strut (elation_200) & High Side-Kick Jump (gain_kick)!
const marchingStrut = (id: string, fast = false): Phrase => {
  const t = fast ? 95 : 115;
  return phrase(id, [
    step('elation_200', 2, t, { sy: 0.96 }),
    step('elation_200', 0, t, { dy: -3.5, sy: 1.03, rot: -2.2 }),
    step('elation_200', 1, t, { dy: -1.5, sy: 1.01, rot: -1.0 }),
    step('elation_200', 3, t, { dy: -4.0, sy: 1.035, rot: -2.5 }),
    step('elation_200', 4, t, { dy: -1.5, sy: 1.01, rot: -1.0 }),
    step('elation_200', 5, t, { sy: 0.955 }),
    step('elation_200', 6, t, { dy: -3.5, sy: 1.03, rot: 2.2 }),
    step('elation_200', 7, t, { dy: -1.5, sy: 1.01, rot: 1.0 }),
    step('elation_200', 8, t, { sy: 0.965 }),
    step('elation_200', 9, t, { dy: -4.0, sy: 1.035, rot: 2.5 }),
    step('elation_200', 10, t, { dy: -1.5, sy: 1.01, rot: 1.0 }),
    step('elation_200', 11, t + 45, { sy: 0.98 }),
  ]);
};

const highSideKick = (id: string, side: 'right' | 'left' | 'both' = 'both'): Phrase => {
  const rightKick: CelStep[] = [
    step('gain_kick', 0, 120, { sy: 0.93 }),
    step('gain_kick', 1, 95, { dy: -10, sy: 1.03, rot: 2.0 }),
    step('gain_kick', 2, 100, { dy: -16, sy: 1.04, rot: 3.0 }),
    step('gain_kick', 3, 140, { dy: -18, sy: 1.03, rot: 3.5 }),
    step('gain_kick', 4, 100, { dy: -13, sy: 1.01, rot: 2.0 }),
    step('gain_kick', 5, 95, { dy: -7, sy: 0.99, rot: 1.0 }),
    step('gain_kick', 6, 130, { sy: 0.94 }),
  ];
  const leftKick: CelStep[] = [
    step('gain_kick', 6, 120, { sy: 0.93 }),
    step('gain_kick', 7, 95, { dy: -10, sy: 1.03, rot: -2.0 }),
    step('gain_kick', 8, 100, { dy: -16, sy: 1.04, rot: -3.0 }),
    step('gain_kick', 9, 140, { dy: -18, sy: 1.03, rot: -3.5 }),
    step('gain_kick', 10, 100, { dy: -13, sy: 1.01, rot: -2.0 }),
    step('gain_kick', 11, 95, { dy: -7, sy: 0.99, rot: -1.0 }),
    step('gain_kick', 0, 140, { sy: 0.96 }),
  ];
  if (side === 'right') return phrase(id, [...rightKick, step('gain_kick', 0, 140)]);
  if (side === 'left') return phrase(id, [...leftKick, step('gain_kick', 0, 140)]);
  return phrase(id, [...rightKick, ...leftKick]);
};

// --- +300% Turn / Spin motifs ---
const gainTurn360 = (id: string, lift = 18, fast = false): Phrase => {
  const t = fast ? 75 : 92;
  return phrase(id, [
    step('gain_turn', 0, t + 20, { sy: 0.94 }),
    step('gain_turn', 1, t, { dy: -lift * 0.35, sy: 1.03 }),
    step('gain_turn', 2, t, { dy: -lift * 0.7, sy: 1.04 }),
    step('gain_turn', 3, t, { dy: -lift * 0.95, sy: 1.03 }),
    step('gain_turn', 4, t, { dy: -lift, sy: 1.02 }),
    step('gain_turn', 5, t, { dy: -lift, sy: 1.02 }),
    step('gain_turn', 6, t, { dy: -lift * 0.95, sy: 1.02 }),
    step('gain_turn', 7, t, { dy: -lift * 0.85, sy: 1.01 }),
    step('gain_turn', 8, t, { dy: -lift * 0.7, sy: 1.01 }),
    step('gain_turn', 9, t, { dy: -lift * 0.55, sy: 1.0 }),
    step('gain_turn', 10, t, { dy: -lift * 0.4, sy: 1.0 }),
    step('gain_turn', 11, t, { dy: -lift * 0.25, sy: 0.99 }),
    step('gain_turn', 12, t, { dy: -lift * 0.1, sy: 0.96 }),
    step('gain_turn', 13, t + 10, { sy: 0.93 }),
    step('gain_turn', 14, t + 15, { sy: 1.02 }),
    step('gain_turn', 15, t + 40),
  ]);
};

const a30TurntableBackWiggle = (id: string): Phrase => phrase(id, [
  step('a30_gain_turn', 0, 140),
  step('a30_gain_turn', 1, 140, { dy: -3, sy: 1.02 }),
  step('a30_gain_turn', 2, 150, { sy: 0.98 }),
  step('a30_gain_turn', 3, 150, { dy: -3, sy: 1.02 }),
  step('a30_gain_turn', 4, 240, { dy: -2, sy: 1.02, rot: -3.5 }), // cheeky back-view tail wiggle!
  step('a30_gain_turn', 4, 220, { dy: -2, sy: 1.02, rot: 3.5 }),
  step('a30_gain_turn', 5, 160, { sy: 0.99 }),
  step('a30_gain_turn', 6, 160, { dy: -2, sy: 1.01 }),
  step('a30_gain_turn', 7, 190),
]);

const soloSpinJump = (id: string, lift = 18): Phrase => phrase(id, [
  step('gain_spin_solo', 0, 110, { sy: 0.93 }),
  step('gain_spin_solo', 1, 90, { dy: -lift * 0.4, sy: 1.04 }),
  step('gain_spin_solo', 2, 95, { dy: -lift * 0.85, sy: 1.04 }),
  step('gain_spin_solo', 3, 100, { dy: -lift, sy: 1.03 }),
  step('gain_spin_solo', 4, 105, { dy: -lift, sy: 1.02 }),
  step('gain_spin_solo', 5, 100, { dy: -lift * 0.9, sy: 1.02 }),
  step('gain_spin_solo', 6, 95, { dy: -lift * 0.7, sy: 1.01 }),
  step('gain_spin_solo', 7, 95, { dy: -lift * 0.45, sy: 1.0 }),
  step('gain_spin_solo', 8, 95, { dy: -lift * 0.2, sy: 0.98 }),
  step('gain_spin_solo', 9, 105, { sy: 0.93 }),
  step('gain_spin_solo', 10, 115, { sy: 1.02 }),
  step('gain_spin_solo', 11, 150),
]);

const elation300Bounce = (id: string): Phrase => phrase(id, [
  step('elation_300', 0, 140, { sy: 0.96 }),
  step('elation_300', 1, 140, { dy: -4, sy: 1.03, rot: -2.0 }),
  step('elation_300', 2, 150, { dy: -7, sy: 1.04, rot: -2.5 }),
  step('elation_300', 3, 140, { dy: -2, sy: 0.98 }),
  step('elation_300', 4, 150, { dy: -7, sy: 1.04, rot: 2.5 }),
  step('elation_300', 5, 140, { dy: -4, sy: 1.02, rot: 1.5 }),
  step('elation_300', 6, 150, { sy: 0.96 }),
  step('elation_300', 7, 190),
]);

// --- +500% Flip Encore / Stage Bow / Victory Star-Hop motifs ---
const somersaultFlip = (id: string, lift = 28, fast = false): Phrase => {
  const t = fast ? 72 : 85;
  return phrase(id, [
    step('gain_flip_encore', 0, t + 25, { sy: 0.92 }),
    step('gain_flip_encore', 1, t, { sy: 0.90 }),
    step('gain_flip_encore', 2, t, { dy: -lift * 0.45, sy: 1.05 }),
    step('gain_flip_encore', 3, t, { dy: -lift * 0.85, sy: 1.04 }),
    step('gain_flip_encore', 4, t, { dy: -lift, sy: 1.02 }),
    step('gain_flip_encore', 5, t, { dy: -lift, sy: 1.02 }),
    step('gain_flip_encore', 6, t, { dy: -lift * 0.95, sy: 1.02 }),
    step('gain_flip_encore', 7, t, { dy: -lift * 0.8, sy: 1.01 }),
    step('gain_flip_encore', 8, t, { dy: -lift * 0.65, sy: 1.0 }),
    step('gain_flip_encore', 9, t, { dy: -lift * 0.45, sy: 0.99 }),
    step('gain_flip_encore', 10, t, { dy: -lift * 0.25, sy: 0.98 }),
    step('gain_flip_encore', 11, t, { dy: -lift * 0.1, sy: 0.95 }),
    step('gain_flip_encore', 12, t + 10, { sy: 0.91 }),
    step('gain_flip_encore', 13, t + 15, { sy: 1.02 }),
    step('gain_flip_encore', 14, t + 15, { sy: 1.01 }),
    step('gain_flip_encore', 15, t + 35),
  ]);
};

const encoreFlipAndBow = (id: string): Phrase => phrase(id, [
  step('a30_gain_flip_encore', 0, 140, { sy: 0.93 }),
  step('a30_gain_flip_encore', 1, 130, { dy: -12, sy: 1.03 }),
  step('a30_gain_flip_encore', 2, 150, { dy: -24, sy: 1.02 }), // mid-air tuck inverted!
  step('a30_gain_flip_encore', 3, 140, { dy: -14, sy: 1.01 }),
  step('a30_gain_flip_encore', 5, 160, { sy: 0.94 }),          // proud landing!
  step('a30_gain_flip_encore', 6, 380, { sy: 0.96, rot: 2.2 }), // DEEP POLITE STAGE BOW!!
  step('a30_gain_flip_encore', 7, 240, { sy: 1.02 }),
  step('a30_gain_flip_encore', 0, 180),
]);

const elation500VictoryHop = (id: string): Phrase => phrase(id, [
  step('elation_500', 0, 110, { sy: 0.94 }),
  step('elation_500', 1, 100, { sy: 0.91 }),
  step('elation_500', 2, 95, { sy: 0.90 }),
  step('elation_500', 3, 100, { dy: -10, sy: 1.04 }),
  step('elation_500', 4, 110, { dy: -18, sy: 1.05 }),
  step('elation_500', 5, 120, { dy: -22, sy: 1.04 }),
  step('elation_500', 6, 130, { dy: -23, sy: 1.03 }),
  step('elation_500', 7, 110, { dy: -16, sy: 1.01 }),
  step('elation_500', 8, 100, { dy: -7, sy: 0.99 }),
  step('elation_500', 9, 120, { sy: 0.92 }),
  step('elation_500', 10, 120, { dy: -3, sy: 1.03, rot: -2.0 }),
  step('elation_500', 11, 120, { dy: -4, sy: 1.03, rot: 2.0 }),
  step('elation_500', 12, 120, { dy: -2, sy: 1.01, rot: -1.0 }),
  step('elation_500', 13, 150),
]);

// --- Post-Trade Idle motifs ---
const liqDownSigh = (id: string, twitch = false): Phrase => phrase(id, twitch ? [
  step('liq_down', 0, 340, { sy: 1.0, floorPhone: true }),
  step('liq_down', 0, 260, { dx: -1.2, sy: 0.975, rot: -0.9, floorPhone: true }),
  step('liq_down', 0, 240, { dx: 1.2, sy: 0.985, rot: 0.9, floorPhone: true }),
  step('liq_down', 0, 380, { sy: 0.96, floorPhone: true }),
  step('liq_down', 0, 420, { sy: 1.0, floorPhone: true }),
] : [
  step('liq_down', 0, 420, { sy: 1.0, floorPhone: true }),
  step('liq_down', 0, 480, { sy: 1.022, floorPhone: true }),
  step('liq_down', 0, 480, { sy: 0.965, rot: 0.6, floorPhone: true }),
  step('liq_down', 0, 380, { sy: 1.0, floorPhone: true }),
]);

const slIdleAStunned = (id: string, deep = false): Phrase => phrase(id, [
  step('a30_sl_idle_a', 0, 240),
  step('a30_sl_idle_a', 1, 220, { sy: 0.995 }),
  step('a30_sl_idle_a', 2, 220, { sy: 0.99 }),
  step('a30_sl_idle_a', 4, 260, { sy: 1.012 }),
  step('a30_sl_idle_a', 5, deep ? 380 : 280, { sy: 0.965, rot: 1.6 }), // deflated shoulder sigh
  step('a30_sl_idle_a', 6, 220, { sy: 0.985 }),
  step('a30_sl_idle_a', 7, 260),
]);

const slIdleBSigh = (id: string, dir = 1): Phrase => phrase(id, [
  step('sl_idle_b', 0, 260),
  step('sl_idle_b', 1, 220, { sy: 1.015 }),
  step('sl_idle_b', 2, 260, { sy: 0.97, rot: 1.2 * dir }),
  step('sl_idle_b', 3, 240, { sy: 0.98 }),
  step('sl_idle_b', 4, 240, { sy: 1.005 }),
  step('sl_idle_b', 5, 280),
]);

// ===========================================================================
// 23 Full 20-Second+ Multi-Phrase Loop Timelines
// ===========================================================================
export const LOOP_TIMELINES: Record<LoopPortrait, Phrase[]> = {
  // 1. calm (~21.5s)
  calm: [
    calmBreathe('calm', 'calm_br1', 1),
    calmBlink('calm', 'calm_bl1', false),
    calmCuriousTilt('calm', 'calm_tilt1', 1),
    calmBreathe('calm', 'calm_br2', -1),
    calmBlink('calm', 'calm_bl2', true),
    gainSmilePhrase('calm_soft_smile', 1),
    calmBreathe('calm', 'calm_br3', 1),
    calmCuriousTilt('calm', 'calm_tilt2', -1),
    calmBlink('calm', 'calm_bl3', false),
    calmBreathe('calm', 'calm_br4', -1),
    calmCuriousTilt('calm', 'calm_tilt3', 1),
    calmBlink('calm', 'calm_bl4', true),
    calmBreathe('calm', 'calm_br5', 1),
    calmBlink('calm', 'calm_bl5', false),
  ],

  // 2. calm_watch (~21.2s)
  calm_watch: [
    calmBreathe('calm_watch', 'cw_br1', 1),
    calmBlink('calm_watch', 'cw_bl1', false),
    calmCuriousTilt('calm_watch', 'cw_tilt1', 1),
    calmBreathe('calm_watch', 'cw_br2', -1),
    calmBlink('calm_watch', 'cw_bl2', true),
    calmCuriousTilt('calm_watch', 'cw_tilt2', -1),
    calmBreathe('calm_watch', 'cw_br3', 1),
    calmBlink('calm_watch', 'cw_bl3', false),
    calmCuriousTilt('calm_watch', 'cw_tilt3', 1),
    calmBreathe('calm_watch', 'cw_br4', -1),
    calmBlink('calm_watch', 'cw_bl4', true),
    calmCuriousTilt('calm_watch', 'cw_tilt4', -1),
    calmBreathe('calm_watch', 'cw_br5', 1),
    calmBlink('calm_watch', 'cw_bl5', false),
  ],

  // 3. cold_sweat (~21.2s — shivers + gulp + brief spiral-eyed daze!)
  cold_sweat: [
    coldSweatShiver('cs_sh1', false),
    coldSweatGulp('cs_gp1'),
    coldSweatShiver('cs_sh2', true),
    dazedSway('cs_daze1', false),
    coldSweatShiver('cs_sh3', false),
    coldSweatGulp('cs_gp2'),
    coldSweatShiver('cs_sh4', true),
    coldSweatGulp('cs_gp3'),
    dazedSway('cs_daze2', true),
    coldSweatShiver('cs_sh5', false),
    coldSweatShiver('cs_sh6', true),
    coldSweatGulp('cs_gp4'),
    coldSweatShiver('cs_sh7', false),
    coldSweatShiver('cs_sh8', true),
    coldSweatGulp('cs_gp5'),
  ],

  // 4. wailing (~21.6s — trembling tears + paw wiping cheek!)
  wailing: [
    wailingSob('wailing', 'w_sob1', false),
    wailingPawWipe('w_wipe1'),
    wailingSob('wailing', 'w_sob2', true),
    wailingSob('wailing', 'w_sob3', false),
    wailingPawWipe('w_wipe2'),
    wailingSob('wailing', 'w_sob4', true),
    wailingSob('wailing', 'w_sob5', false),
    wailingPawWipe('w_wipe3'),
    wailingSob('wailing', 'w_sob6', true),
    wailingSob('wailing', 'w_sob7', false),
    wailingPawWipe('w_wipe4'),
    wailingSob('wailing', 'w_sob8', true),
    wailingSob('wailing', 'w_sob9', false),
    wailingSob('wailing', 'w_sob10', true),
  ],

  // 5. wailing_watch (~21.6s)
  wailing_watch: [
    wailingSob('wailing_watch', 'ww_sob1', false),
    wailingSob('wailing_watch', 'ww_sob2', true),
    wailingSob('wailing_watch', 'ww_sob3', false),
    wailingSob('wailing_watch', 'ww_sob4', true),
    wailingSob('wailing_watch', 'ww_sob5', false),
    wailingSob('wailing_watch', 'ww_sob6', true),
    wailingSob('wailing_watch', 'ww_sob7', false),
    wailingSob('wailing_watch', 'ww_sob8', true),
    wailingSob('wailing_watch', 'ww_sob9', false),
    wailingSob('wailing_watch', 'ww_sob10', true),
    wailingSob('wailing_watch', 'ww_sob11', false),
    wailingSob('wailing_watch', 'ww_sob12', true),
    wailingSob('wailing_watch', 'ww_sob13', false),
    wailingSob('wailing_watch', 'ww_sob14', true),
    wailingSob('wailing_watch', 'ww_sob15', false),
  ],

  // 6. loss_nod (0% ~ -5%, ~21.8s — solemn nod + deep worried frown + brief dizzy spiral eyes!)
  loss_nod: [
    lossNodPhrase('ln_1', false),
    lossNodDeepFrown('ln_frown1'),
    lossNodPhrase('ln_2', true),
    dazedSway('ln_daze1', false),
    lossNodPhrase('ln_3', false),
    lossNodDeepFrown('ln_frown2'),
    lossNodPhrase('ln_4', true),
    lossNodPhrase('ln_5', false),
    dazedSway('ln_daze2', true),
    lossNodDeepFrown('ln_frown3'),
    lossNodPhrase('ln_6', true),
    lossNodPhrase('ln_7', false),
    lossNodDeepFrown('ln_frown4'),
    lossNodPhrase('ln_8', true),
    lossNodPhrase('ln_9', false),
  ],

  // 7. loss_tail_sweat (-5% ~ -25%, ~21.7s — tail sweat + deep_loss > < brace + tail nibble + tail grip!)
  loss_tail_sweat: [
    tailSweatTremble('lts_1', true),
    deepLossBrace('lts_brace1'),
    a30TailNibble('lts_nib1'),
    tailGripPeek('lts_tg1'),
    tailSweatTremble('lts_2', true),
    deepLossBrace('lts_brace2'),
    tailSweatTremble('lts_3', false),
    a30TailNibble('lts_nib2'),
    tailGripPeek('lts_tg2'),
    deepLossBrace('lts_brace3'),
    tailSweatTremble('lts_4', true),
    a30TailNibble('lts_nib3'),
    tailGripPeek('lts_tg3'),
    deepLossBrace('lts_brace4'),
    tailSweatTremble('lts_5', true),
  ],

  // 8. loss_gasp (-25% ~ -50%, ~22.1s — chest gasp + closed-eye sigh looking at phone + > < tail brace!)
  loss_gasp: [
    lossGaspPhrase('lg_1', false),
    a30GaspSigh('lg_sigh1'),
    lossGaspPhrase('lg_2', true),
    deepLossBrace('lg_brace1'),
    lossGaspPhrase('lg_3', false),
    a30GaspSigh('lg_sigh2'),
    lossGaspPhrase('lg_4', true),
    tailGripPeek('lg_tg1'),
    a30GaspSigh('lg_sigh3'),
    lossGaspPhrase('lg_5', false),
    deepLossBrace('lg_brace2'),
    lossGaspPhrase('lg_6', true),
    a30GaspSigh('lg_sigh4'),
    lossGaspPhrase('lg_7', false),
  ],

  // 9. loss_stagger (-50% ~ -75%, ~21.8s — stagger left/right + reach-out stumble + frantic tail brace!)
  loss_stagger: [
    lossStaggerPhrase('ls_1', 1),
    a30StaggerReach('ls_reach1'),
    lossStaggerPhrase('ls_2', -1),
    deepLossBrace('ls_brace1'),
    lossStaggerPhrase('ls_3', 1),
    a30StaggerReach('ls_reach2'),
    lossStaggerPhrase('ls_4', -1),
    a30GaspSigh('ls_gasp1'),
    lossStaggerPhrase('ls_5', 1),
    a30StaggerReach('ls_reach3'),
    deepLossBrace('ls_brace2'),
    lossStaggerPhrase('ls_6', -1),
    a30StaggerReach('ls_reach4'),
    lossStaggerPhrase('ls_7', 1),
  ],

  // 10. loss_curl_cry (-75%-, ~22.3s — curled sobbing + waterfall tears + shudder!)
  loss_curl_cry: [
    lossCurlCryPhrase('lcc_1', 1.5),
    a30WaterfallCry('lcc_wf1'),
    lossCurlCryPhrase('lcc_2', 2.0),
    deepLossBrace('lcc_brace1'),
    a30WaterfallCry('lcc_wf2'),
    lossCurlCryPhrase('lcc_3', 1.8),
    lossCurlCryPhrase('lcc_4', 2.2),
    a30WaterfallCry('lcc_wf3'),
    deepLossBrace('lcc_brace2'),
    lossCurlCryPhrase('lcc_5', 1.6),
    a30WaterfallCry('lcc_wf4'),
    lossCurlCryPhrase('lcc_6', 2.1),
    a30WaterfallCry('lcc_wf5'),
    lossCurlCryPhrase('lcc_7', 1.5),
  ],

  // 11. gain_smile (0% ~ +5%, ~21.6s — warm smile + cute phone bounce sway + happy blink!)
  gain_smile: [
    gainSmilePhrase('gs_1', 1),
    gainBounceSway('gs_b1', false),
    calmBlink('calm', 'gs_bl1', false),
    gainSmilePhrase('gs_2', -1),
    gainBounceSway('gs_b2', false),
    gainSmilePhrase('gs_3', 1),
    calmBlink('calm', 'gs_bl2', true),
    gainBounceSway('gs_b3', true),
    gainSmilePhrase('gs_4', -1),
    gainSmilePhrase('gs_5', 1),
    gainBounceSway('gs_b4', false),
    calmBlink('calm', 'gs_bl3', false),
    gainSmilePhrase('gs_6', -1),
    gainBounceSway('gs_b5', false),
  ],

  // 12. gain_tail (+5% ~ +10%, ~21.4s — lively tail wags + bouncy phone sway + cheek peek!)
  gain_tail: [
    gainTailWag('gt_1', false),
    gainBounceSway('gt_b1', false),
    gainTailWag('gt_2', true),
    gainSmilePhrase('gt_sm1', 1),
    gainTailWag('gt_3', false),
    gainTailWag('gt_4', true),
    gainBounceSway('gt_b2', true),
    calmBlink('calm', 'gt_bl1', false),
    gainTailWag('gt_5', false),
    gainTailWag('gt_6', true),
    gainBounceSway('gt_b3', false),
    gainSmilePhrase('gt_sm2', -1),
    gainTailWag('gt_7', false),
    gainTailWag('gt_8', true),
    gainBounceSway('gt_b4', true),
    gainTailWag('gt_9', false),
  ],

  // 13. gain_hug (+10% ~ +20%, ~21.9s — affectionate phone cheek nuzzle + happy side-rock!)
  gain_hug: [
    gainHugNuzzle('ghg_1', 1),
    gainBounceSway('ghg_b1', false),
    gainHugNuzzle('ghg_2', -1),
    gainTailWag('ghg_t1', false),
    gainHugNuzzle('ghg_3', 1),
    gainBounceSway('ghg_b2', true),
    gainHugNuzzle('ghg_4', -1),
    gainSmilePhrase('ghg_sm1', 1),
    gainHugNuzzle('ghg_5', 1),
    gainBounceSway('ghg_b3', false),
    gainHugNuzzle('ghg_6', -1),
    gainTailWag('ghg_t2', true),
    gainHugNuzzle('ghg_7', 1),
    gainBounceSway('ghg_b4', true),
  ],

  // 14. gain_heel (+20% ~ +30%, ~21.6s — heel-tap bounce + playful marching strut + side bounce!)
  gain_heel: [
    gainHeelTap('ghl_1', false),
    gainHeelTap('ghl_2', true),
    marchingStrut('ghl_str1', false),
    gainBounceSway('ghl_b1', true),
    gainHeelTap('ghl_3', false),
    gainHeelTap('ghl_4', true),
    gainTailWag('ghl_t1', true),
    marchingStrut('ghl_str2', false),
    gainHeelTap('ghl_5', false),
    gainBounceSway('ghl_b2', true),
    gainHeelTap('ghl_6', true),
    marchingStrut('ghl_str3', true),
    gainHeelTap('ghl_7', false),
    gainHeelTap('ghl_8', true),
    gainBounceSway('ghl_b3', false),
    gainHeelTap('ghl_9', false),
  ],

  // 15. gain_hum (+30% ~ +50%, ~21.8s — rhythmic humming + fluffy tail-fan hum + happy bounce!)
  gain_hum: [
    gainHumSway('ghm_1', 1),
    a30HumTailFan('ghm_fan1'),
    gainHumSway('ghm_2', -1),
    gainBounceSway('ghm_b1', true),
    gainHumSway('ghm_3', 1),
    a30HumTailFan('ghm_fan2'),
    gainHeelTap('ghm_hl1', true),
    gainHumSway('ghm_4', -1),
    a30HumTailFan('ghm_fan3'),
    gainBounceSway('ghm_b2', true),
    gainHumSway('ghm_5', 1),
    a30HumTailFan('ghm_fan4'),
    gainHumSway('ghm_6', -1),
    gainBounceSway('ghm_b3', false),
    gainHumSway('ghm_7', 1),
  ],

  // 16. gain_overhead (+50% ~ +100%, ~21.3s — high overhead hops + double hop + marching strut + cheer!)
  gain_overhead: [
    gainOverheadHop('go_1', false),
    a30OverheadDoubleHop('go_a1'),
    gainOverheadHop('go_2', true),
    marchingStrut('go_str1', false),
    gainOverheadHop('go_3', false),
    elationCheer('go_el1', false),
    a30OverheadDoubleHop('go_a2'),
    gainOverheadHop('go_4', true),
    marchingStrut('go_str2', true),
    gainOverheadHop('go_5', false),
    a30OverheadDoubleHop('go_a3'),
    elationCheer('go_el2', true),
    gainOverheadHop('go_6', true),
    a30OverheadDoubleHop('go_a4'),
    gainBounceSway('go_b1', true),
    gainOverheadHop('go_7', false),
  ],

  // 17. gain_star_jump (+100% ~ +200%, ~22.1s — star jump + FLYING-SQUIRREL PATAGIUM GLIDE + high kicks + victory cheer!)
  gain_star_jump: [
    starJumpArc('gst_1', 22),
    patagiumStarGlide('gst_glide1'),
    elationCheer('gst_el1', true),
    starJumpArc('gst_2', 26),
    highSideKick('gst_kick1', 'right'),
    patagiumStarGlide('gst_glide2'),
    starJumpArc('gst_3', 24),
    highSideKick('gst_kick2', 'left'),
    elationCheer('gst_el2', true),
    patagiumStarGlide('gst_glide3'),
    starJumpArc('gst_4', 26),
    highSideKick('gst_kick3', 'both'),
    patagiumStarGlide('gst_glide4'),
    starJumpArc('gst_5', 22),
    elationCheer('gst_el3', false),
    starJumpArc('gst_6', 24),
  ],

  // 18. gain_karaoke (+200% ~ +300% — COMPLETELY REPLACED! Zero karaoke!
  //     Marching High-Step Strut + High Side-Kick Jump Dance + Big Arms-Wide Cheer + Rhythm Bounce!)
  gain_karaoke: [
    marchingStrut('g200_str1', false),
    highSideKick('g200_kick1', 'both'),
    elationCheer('g200_el1', true),
    marchingStrut('g200_str2', true),
    highSideKick('g200_kick2', 'right'),
    elation300Bounce('g200_b1'),
    highSideKick('g200_kick3', 'left'),
    marchingStrut('g200_str3', false),
    elationCheer('g200_el2', true),
    highSideKick('g200_kick4', 'both'),
    marchingStrut('g200_str4', true),
    elation300Bounce('g200_b2'),
    highSideKick('g200_kick5', 'both'),
    elationCheer('g200_el3', false),
    marchingStrut('g200_str5', false),
    marchingStrut('g200_str6', true),
  ],

  // 19. gain_turn (+300% ~ +500%, ~22.4s — 360° spin + cheeky back-view tail wiggle + solo spin + high kick + cheer!)
  gain_turn: [
    gainTurn360('gtn_1', 18, false),
    a30TurntableBackWiggle('gtn_bw1'),
    soloSpinJump('gtn_sp1', 18),
    elation300Bounce('gtn_e3_1'),
    gainTurn360('gtn_2', 22, true),
    highSideKick('gtn_k1', 'both'),
    a30TurntableBackWiggle('gtn_bw2'),
    soloSpinJump('gtn_sp2', 22),
    elation300Bounce('gtn_e3_2'),
    gainTurn360('gtn_3', 20, false),
    a30TurntableBackWiggle('gtn_bw3'),
    soloSpinJump('gtn_sp3', 20),
    highSideKick('gtn_k2', 'right'),
    gainTurn360('gtn_4', 22, true),
    elation300Bounce('gtn_e3_3'),
    a30TurntableBackWiggle('gtn_bw4'),
  ],

  // 20. gain_flip_encore (+500%+, ~22.6s — backflip somersault + POLITE STAGE BOW + elation_500 victory hop + patagium star glide + spin!)
  gain_flip_encore: [
    somersaultFlip('gfl_1', 28, false),
    encoreFlipAndBow('gfl_bow1'),
    elation500VictoryHop('gfl_e5_1'),
    patagiumStarGlide('gfl_gl1'),
    somersaultFlip('gfl_2', 30, true),
    highSideKick('gfl_k1', 'both'),
    encoreFlipAndBow('gfl_bow2'),
    elation500VictoryHop('gfl_e5_2'),
    soloSpinJump('gfl_sp1', 22),
    somersaultFlip('gfl_3', 30, false),
    patagiumStarGlide('gfl_gl2'),
    encoreFlipAndBow('gfl_bow3'),
    elation500VictoryHop('gfl_e5_3'),
    somersaultFlip('gfl_4', 28, true),
    encoreFlipAndBow('gfl_bow4'),
  ],

  // 21. liq_down (~21.4s — exhausted flat-out breathing + weak ear twitch + defeated exhale)
  liq_down: [
    liqDownSigh('ld_1', false),
    liqDownSigh('ld_2', true),
    liqDownSigh('ld_3', false),
    liqDownSigh('ld_4', false),
    liqDownSigh('ld_5', true),
    liqDownSigh('ld_6', false),
    liqDownSigh('ld_7', true),
    liqDownSigh('ld_8', false),
    liqDownSigh('ld_9', false),
    liqDownSigh('ld_10', true),
    liqDownSigh('ld_11', false),
    liqDownSigh('ld_12', true),
    liqDownSigh('ld_13', false),
  ],

  // 22. sl_idle_a (~21.8s — blank stunned pause + brief spiral daze + heavy shoulder sigh!)
  sl_idle_a: [
    slIdleAStunned('sla_1', false),
    slIdleAStunned('sla_2', true),
    dazedSway('sla_dz1', true),
    slIdleAStunned('sla_3', false),
    slIdleAStunned('sla_4', true),
    slIdleAStunned('sla_5', false),
    dazedSway('sla_dz2', true),
    slIdleAStunned('sla_6', true),
    slIdleAStunned('sla_7', false),
    slIdleAStunned('sla_8', true),
    dazedSway('sla_dz3', true),
    slIdleAStunned('sla_9', false),
    slIdleAStunned('sla_10', true),
  ],

  // 23. sl_idle_b (~21.6s — relieved exhale + calm nod recovery + steady breathing)
  sl_idle_b: [
    slIdleBSigh('slb_1', 1),
    slIdleBSigh('slb_2', -1),
    lossNodPhrase('slb_nod1', false),
    slIdleBSigh('slb_3', 1),
    calmBlink('calm', 'slb_bl1', false),
    slIdleBSigh('slb_4', -1),
    slIdleBSigh('slb_5', 1),
    lossNodPhrase('slb_nod2', true),
    slIdleBSigh('slb_6', -1),
    slIdleBSigh('slb_7', 1),
    calmBlink('calm', 'slb_bl2', false),
    slIdleBSigh('slb_8', -1),
    lossNodPhrase('slb_nod3', false),
    slIdleBSigh('slb_9', 1),
    slIdleBSigh('slb_10', -1),
  ],
};

// ===========================================================================
// One-Shot Bridge Clips (played cleanly AFTER landing on exit: true)
// ===========================================================================
export const BRIDGE_CLIPS: Record<BridgeClipId, CelStep[]> = {
  prep_stretch: [
    step('prep_stretch', 0, 70, { sy: 1.0 }),
    step('prep_stretch', 1, 80, { sy: 1.02 }),
    step('prep_stretch', 2, 70, { sy: 1.03 }),
    step('prep_stretch', 3, 80, { sy: 1.01, exit: true }),
  ],
  prep_phone: [
    step('prep_phone', 0, 70, { sy: 1.0 }),
    step('prep_phone', 1, 80, { sy: 1.02 }),
    step('prep_phone', 2, 70, { sy: 1.03 }),
    step('prep_phone', 3, 80, { sy: 1.01, exit: true }),
  ],
  prep_crouch: [
    step('prep_crouch', 0, 80, { sy: 1.0 }),
    step('prep_crouch', 1, 90, { sy: 0.97 }),
    step('prep_crouch', 2, 90, { sy: 0.94 }),
    step('prep_crouch', 3, 90, { sy: 0.92, exit: true }),
  ],
  prep_offer: [
    step('prep_offer', 0, 80, { sy: 1.0 }),
    step('prep_offer', 1, 90, { sy: 1.02 }),
    step('prep_offer', 2, 90, { dy: -2, sy: 1.035 }),
    step('prep_offer', 3, 90, { dy: -3, sy: 1.02, exit: true }),
  ],
  prep_twist: [
    step('prep_twist', 0, 100, { sy: 0.99 }),
    step('prep_twist', 1, 100, { sy: 0.97, rot: -2.0 }),
    step('prep_twist', 2, 100, { sy: 0.96, rot: 2.0 }),
    step('prep_twist', 3, 100, { sy: 0.95, exit: true }),
  ],
  prep_tuck: [
    step('prep_tuck', 0, 100, { sy: 0.99 }),
    step('prep_tuck', 1, 100, { sy: 0.95 }),
    step('prep_tuck', 2, 100, { sy: 0.92 }),
    step('prep_tuck', 3, 100, { sy: 0.90, exit: true }),
  ],
  phone_to_tail_lower: [
    step('phone_to_tail', 0, 80),
    step('phone_to_tail', 1, 80, { sy: 0.98 }),
    step('phone_to_tail', 2, 80, { sy: 0.96 }),
    step('phone_to_tail', 3, 80, { sy: 0.97 }),
    step('phone_to_tail', 4, 90, { sy: 0.985 }),
    step('phone_to_tail', 5, 90, { sy: 1.0, exit: true }),
  ],
  phone_to_tail_lift: [
    step('phone_to_tail', 5, 80),
    step('phone_to_tail', 4, 80, { sy: 0.98 }),
    step('phone_to_tail', 3, 80, { sy: 0.97 }),
    step('phone_to_tail', 2, 80, { sy: 0.985 }),
    step('phone_to_tail', 1, 90, { sy: 1.01 }),
    step('phone_to_tail', 0, 90, { sy: 1.0, exit: true }),
  ],
};

// ===========================================================================
// Immediate-Interrupt Clips (강제 청산 / 손절 체결 — ZERO wait!)
// ===========================================================================
export const INTERRUPT_CLIPS: Record<InterruptPortrait, CelStep[]> = {
  liq_shock: [
    step('liq_shock', 0, 90, { dy: -6, sy: 1.05 }),
    step('liq_shock', 1, 90, { dy: -14, sy: 1.03, rot: -4.0 }),
    step('liq_shock', 2, 100, { dy: -10, sy: 0.98, rot: 3.0 }),
    step('liq_shock', 3, 120, { dy: 0, sy: 0.91, exit: true }),
  ],
  liq_shock_floor: [
    step('liq_shock_floor', 0, 50, { dy: -4, sy: 1.04, floorPhone: true }),
    step('liq_shock_floor', 1, 50, { dy: -10, sy: 1.03, floorPhone: true }),
    step('liq_shock_floor', 2, 50, { dy: -12, sy: 1.02, floorPhone: true }),
    step('liq_shock_floor', 3, 50, { dy: -8, sy: 1.0, floorPhone: true }),
    step('liq_shock_floor', 4, 50, { dy: -4, sy: 0.97, floorPhone: true }),
    step('liq_shock_floor', 5, 50, { sy: 0.93, floorPhone: true }),
    step('liq_shock_floor', 6, 50, { sy: 0.95, floorPhone: true }),
    step('liq_shock_floor', 7, 50, { sy: 0.98, floorPhone: true, exit: true }),
  ],
  sl_flinch: [
    step('sl_flinch', 0, 60, { sy: 1.0 }),
    step('sl_flinch', 1, 60, { dx: -2.2, sy: 0.93 }),
    step('sl_flinch', 2, 60, { dx: 1.6, sy: 0.955 }),
    step('sl_flinch', 3, 60, { dx: 0, sy: 0.985, exit: true }),
  ],
  sl_flinch_floor: [
    step('sl_flinch_floor', 0, 30, { sy: 1.0, floorPhone: true }),
    step('sl_flinch_floor', 1, 30, { dx: -2.0, sy: 0.94, floorPhone: true }),
    step('sl_flinch_floor', 2, 30, { dx: -2.4, sy: 0.92, floorPhone: true }),
    step('sl_flinch_floor', 3, 30, { dx: 1.8, sy: 0.94, floorPhone: true }),
    step('sl_flinch_floor', 4, 30, { dx: 1.2, sy: 0.96, floorPhone: true }),
    step('sl_flinch_floor', 5, 30, { dx: -0.8, sy: 0.975, floorPhone: true }),
    step('sl_flinch_floor', 6, 30, { sy: 0.99, floorPhone: true }),
    step('sl_flinch_floor', 7, 30, { sy: 1.0, floorPhone: true, exit: true }),
  ],
};

/** Collect all unique sheets referenced by a portrait (for eager preloading). */
export function sheetsForPortrait(p: StagePortrait): SheetName[] {
  const out = new Set<SheetName>();
  if (isInterruptPortrait(p)) {
    for (const st of INTERRUPT_CLIPS[p]) {
      out.add(st.sheet);
      if (st.floorPhone) out.add('floor_phone');
    }
  } else {
    for (const ph of LOOP_TIMELINES[p]) {
      for (const st of ph.steps) {
        out.add(st.sheet);
        if (st.floorPhone) out.add('floor_phone');
        if (st.sweatY !== undefined) out.add('sweat_drop');
      }
    }
  }
  return [...out];
}

export function loopDurationMs(p: LoopPortrait): number {
  let tot = 0;
  for (const ph of LOOP_TIMELINES[p]) {
    for (const st of ph.steps) tot += st.ms;
  }
  return tot;
}
