import type { SheetName } from './daromiTimeline';

export type StreakAccessory = 'none' | 'star' | 'crown' | 'shades';

export function streakAccessoryFor(winStreak: number | undefined): StreakAccessory {
  const n = winStreak ?? 0;
  if (n >= 10) return 'shades';
  if (n >= 5) return 'crown';
  if (n >= 3) return 'star';
  return 'none';
}

export interface TickImpulse {
  kind: 'up' | 'down';
  amp: number;
  elapsed: number;
  duration: number;
}

export function createTickImpulse(deltaRoe: number): TickImpulse | null {
  if (!Number.isFinite(deltaRoe) || Math.abs(deltaRoe) < 1.2) return null;
  const amp = Math.min(1, Math.max(0.35, Math.abs(deltaRoe) / 14));
  return { kind: deltaRoe > 0 ? 'up' : 'down', amp, elapsed: 0, duration: 155 };
}

export function sampleTickImpulse(imp: TickImpulse | null): { dx: number; dy: number; sx: number; sy: number; rot: number } {
  if (!imp || imp.elapsed >= imp.duration) return { dx: 0, dy: 0, sx: 1, sy: 1, rot: 0 };
  const t = Math.max(0, Math.min(1, imp.elapsed / imp.duration));
  const env = Math.sin(Math.PI * t);
  if (imp.kind === 'up') {
    const sy = 1 + 0.042 * imp.amp * env;
    return {
      dx: 0,
      dy: -5.5 * imp.amp * env,
      sx: 1 / Math.sqrt(sy),
      sy,
      rot: -1.8 * imp.amp * env,
    };
  }
  const sy = 1 - 0.052 * imp.amp * env;
  return {
    dx: 2.6 * imp.amp * Math.sin(Math.PI * 3 * t) * (1 - t),
    dy: 1.2 * imp.amp * env,
    sx: 1 / Math.sqrt(sy),
    sy,
    rot: 1.4 * imp.amp * Math.sin(Math.PI * 2 * t) * (1 - t),
  };
}

/** Whether head/face streak accessories can cleanly sit on the current cel (hidden on back-view / inverted flip / flat sprawl). */
export function showHeadAccessoryOn(sheet: SheetName, cel: number): boolean {
  if (sheet === 'liq_down' || sheet === 'liq_shock' || sheet === 'liq_shock_floor') return false;
  if (sheet === 'gain_flip_encore' && cel >= 2 && cel <= 11) return false;
  if (sheet === 'a30_gain_flip_encore' && (cel >= 1 && cel <= 3 || cel === 6)) return false;
  if (sheet === 'gain_turn' && cel >= 3 && cel <= 11) return false;
  if (sheet === 'a30_gain_turn' && (cel === 4 || cel === 5)) return false;
  if (sheet === 'gain_spin_solo' && cel >= 3 && cel <= 8) return false;
  if (sheet === 'gain_overhead' || sheet === 'a30_gain_overhead') return false; // hands holding phone right over crown spot
  return true;
}

export interface KnockedAccessory {
  kind: Exclude<StreakAccessory, 'none'>;
  elapsed: number;
  duration: number;
}

const INK = '#452815';
const GOLD = '#f7c948';
const GOLD_HI = '#fff0a8';
const RUBY = '#d9483b';

function drawStarShape(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, innerR: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

/** Draw streak accessory in Daromi's anchor-centered transform space (origin = feet at (96, 212)). */
export function drawStreakAccessory(
  ctx: CanvasRenderingContext2D,
  kind: StreakAccessory,
  timeMs: number,
  allowFaceShades: boolean,
) {
  if (kind === 'none') return;
  const twinkle = 0.85 + 0.15 * Math.sin(timeMs * 0.006);

  if (kind === 'star') {
    ctx.save();
    ctx.translate(-26, -148);
    ctx.rotate(-0.22 + 0.06 * Math.sin(timeMs * 0.004));
    ctx.scale(twinkle, twinkle);
    drawStarShape(ctx, 0, 0, 11, 5.2);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.stroke();
    drawStarShape(ctx, -1.2, -1.2, 4.5, 2.2);
    ctx.fillStyle = GOLD_HI;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Miniature golden crown for 5+ and 10+ streaks
  ctx.save();
  ctx.translate(1, -158);
  ctx.rotate(-0.07);
  ctx.beginPath();
  ctx.moveTo(-16, 4);
  ctx.lineTo(-19, -11);
  ctx.lineTo(-8, -3);
  ctx.lineTo(0, -15);
  ctx.lineTo(8, -3);
  ctx.lineTo(19, -11);
  ctx.lineTo(16, 4);
  ctx.closePath();
  ctx.fillStyle = GOLD;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.lineJoin = 'round';
  ctx.stroke();
  // Crown base band + ruby gem
  ctx.beginPath();
  ctx.moveTo(-15, 0);
  ctx.lineTo(15, 0);
  ctx.lineWidth = 2;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -4.5, 2.6, 0, Math.PI * 2);
  ctx.fillStyle = RUBY;
  ctx.fill();
  // Little top sparkle glint
  ctx.globalAlpha = twinkle;
  ctx.fillStyle = GOLD_HI;
  ctx.beginPath();
  ctx.arc(-11, -7, 1.8, 0, Math.PI * 2);
  ctx.arc(11, -7, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (kind === 'shades' && allowFaceShades) {
    ctx.save();
    ctx.translate(4, -101);
    ctx.fillStyle = '#241a15';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    // Left lens
    ctx.beginPath();
    ctx.roundRect(-24, -6, 20, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Right lens
    ctx.beginPath();
    ctx.roundRect(4, -6, 20, 12, 3);
    ctx.fill();
    ctx.stroke();
    // Bridge
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.lineTo(4, -2);
    ctx.stroke();
    // Diagonal lens shine
    ctx.strokeStyle = 'rgba(255, 246, 214, 0.72)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, 3);
    ctx.lineTo(-12, -4);
    ctx.moveTo(9, 3);
    ctx.lineTo(16, -4);
    ctx.stroke();
    ctx.restore();
  }
}

/** Animate knocked-off crown/star tumbling away on sudden liquidation! */
export function drawKnockedAccessory(ctx: CanvasRenderingContext2D, knocked: KnockedAccessory) {
  const t = Math.min(1, knocked.elapsed / knocked.duration);
  if (t >= 1) return;
  const x = 96 - 48 * t;
  const y = 58 - 44 * Math.sin(Math.PI * t) + 52 * t * t;
  ctx.save();
  ctx.globalAlpha = 1 - t * t;
  ctx.translate(x, y);
  ctx.rotate(-t * 4.2);
  // Reuse crown/star centered at origin by offsetting its normal head offset
  ctx.translate(0, knocked.kind === 'star' ? 148 : 158);
  drawStreakAccessory(ctx, knocked.kind === 'shades' ? 'crown' : knocked.kind, 0, false);
  ctx.restore();
}

/** Subtle emerald/crimson bounce glow from Daromi's phone screen. */
export function drawPhoneGlow(
  ctx: CanvasRenderingContext2D,
  roe: number | null,
  held: boolean,
  floorPhone: boolean,
  timeMs: number,
) {
  if (!held || roe === null || Math.abs(roe) < 0.5) return;
  const mag = Math.min(1, Math.abs(roe) / 55);
  const pulse = 0.88 + 0.12 * Math.sin(timeMs * 0.005);
  const alpha = (0.06 + 0.13 * mag) * pulse;
  const rgb = roe > 0 ? '48, 206, 122' : '232, 74, 58';

  ctx.save();
  if (floorPhone) {
    // Ominous glow radiating up from the dropped phone on the floor (bottom-right)
    const g = ctx.createRadialGradient(144, 198, 2, 144, 196, 32);
    g.addColorStop(0, `rgba(${rgb}, ${(alpha * 1.4).toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.fillRect(104, 160, 82, 68);
  } else {
    // Soft upward screen light on chin/chest inside Daromi's transform space
    const g = ctx.createRadialGradient(14, -70, 4, 14, -74, 48);
    g.addColorStop(0, `rgba(${rgb}, ${alpha.toFixed(3)})`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(14, -74, 48, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/** Tiny folded owl-notice envelope with red wax seal on floor-left when settlement funds are short. */
export function drawDebtNotice(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.translate(32, 204);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#fbf4e2';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  ctx.roundRect(-14, -9, 28, 18, 2.5);
  ctx.fill();
  ctx.stroke();
  // Envelope flap
  ctx.beginPath();
  ctx.moveTo(-13, -8);
  ctx.lineTo(0, 1);
  ctx.lineTo(13, -8);
  ctx.stroke();
  // Crimson wax seal
  ctx.beginPath();
  ctx.arc(0, 1.5, 4, 0, Math.PI * 2);
  ctx.fillStyle = RUBY;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}
