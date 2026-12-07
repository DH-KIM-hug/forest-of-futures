import { useEffect, useRef, useState } from 'react';
import { pnlPoses } from '../../../tradePortrait';
import { detailsFor, type Portrait } from './positionPortrait';
import {
  canonicalStagePortrait,
  INTERRUPT_PORTRAITS,
  sheetsForPortrait,
  type BridgeClipId,
  type SheetName,
  type StagePortrait,
} from './daromiTimeline';
import {
  computeBridges,
  createStageState,
  requestPortrait,
  sampleStageFrame,
  tickStage,
  type StageState,
} from './daromiStage';
import {
  createTickImpulse,
  drawDebtNotice,
  drawKnockedAccessory,
  drawPhoneGlow,
  drawStreakAccessory,
  sampleTickImpulse,
  showHeadAccessoryOn,
  streakAccessoryFor,
  type KnockedAccessory,
  type StreakAccessory,
  type TickImpulse,
} from './daromiJuice';

const CELL_W = 192;
const CELL_H = 232;
const ANCHOR_X = 96;
const ANCHOR_Y = 212;

const sheetUrlsRaw = import.meta.glob<string>('../img/v6/hero/sheets/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
});

const SHEET_URLS: Partial<Record<SheetName, string>> = {};
for (const [path, url] of Object.entries(sheetUrlsRaw)) {
  const m = path.match(/\/([^/]+)\.webp$/);
  if (m) SHEET_URLS[m[1] as SheetName] = url;
}

const imageCache = new Map<SheetName, HTMLImageElement>();

function loadSheet(name: SheetName, onLoad?: () => void): HTMLImageElement | undefined {
  if (typeof Image === 'undefined') return undefined;
  const cached = imageCache.get(name);
  if (cached) {
    if (onLoad && !cached.complete) cached.addEventListener('load', onLoad, { once: true });
    return cached;
  }
  const url = SHEET_URLS[name];
  if (!url) return undefined;
  const img = new Image();
  img.decoding = 'async';
  if (onLoad) img.addEventListener('load', onLoad, { once: true });
  img.src = url;
  imageCache.set(name, img);
  return img;
}

const BRIDGE_SHEETS: Record<BridgeClipId, SheetName> = {
  prep_stretch: 'prep_stretch',
  prep_phone: 'prep_phone',
  prep_crouch: 'prep_crouch',
  prep_offer: 'prep_offer',
  prep_twist: 'prep_twist',
  prep_tuck: 'prep_tuck',
  phone_to_tail_lower: 'phone_to_tail',
  phone_to_tail_lift: 'phone_to_tail',
};

function preloadNeighbors(current: StagePortrait) {
  const toLoad = new Set<SheetName>([
    'floor_phone',
    'sweat_drop',
    'phone_to_tail',
    ...sheetsForPortrait(current),
  ]);
  for (const intr of INTERRUPT_PORTRAITS) {
    for (const s of sheetsForPortrait(intr)) toLoad.add(s);
  }
  const idx = (pnlPoses as readonly string[]).indexOf(current);
  if (idx >= 0) {
    for (const d of [-1, 1]) {
      const nb = pnlPoses[idx + d];
      if (!nb) continue;
      for (const s of sheetsForPortrait(nb)) toLoad.add(s);
      for (const b of computeBridges(current as typeof nb, nb)) toLoad.add(BRIDGE_SHEETS[b]);
    }
  }
  for (const name of toLoad) loadSheet(name);
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export interface DaromiSpriteProps {
  portrait: Portrait;
  positionKey?: string;
  roe?: number | null;
  held?: boolean;
  danger?: number;
  winStreak?: number;
  settlementShort?: boolean;
  onSettled?: (portrait: Portrait) => void;
}

export function DaromiSprite({
  portrait,
  positionKey,
  roe = null,
  held = false,
  danger = 0,
  winStreak = 0,
  settlementShort = false,
  onSettled,
}: DaromiSpriteProps) {
  const reduced = useReducedMotion();
  const target = canonicalStagePortrait(portrait);
  const still = detailsFor(portrait).still;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<StageState>(createStageState(target));
  const lastPosKeyRef = useRef<string | undefined>(positionKey);
  const lastSettledRef = useRef<StagePortrait>(stageRef.current.settled);
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;

  // Live reactive juice refs (updated without restarting rAF loop!)
  const liveRef = useRef({ roe, held, danger, winStreak, settlementShort });
  liveRef.current = { roe, held, danger, winStreak, settlementShort };
  const prevRoeRef = useRef<{ posKey?: string; roe: number | null; at: number }>({ posKey: positionKey, roe, at: 0 });
  const impulseRef = useRef<TickImpulse | null>(null);
  const lastAccessoryRef = useRef<StreakAccessory>(streakAccessoryFor(winStreak));
  const knockedRef = useRef<KnockedAccessory | null>(null);

  const [painted, setPainted] = useState(false);

  // Trigger micro-bounce / recoil on sharp ROE ticks while holding (never interrupts phrase!)
  useEffect(() => {
    if (reduced || !held || roe === null) {
      prevRoeRef.current = { posKey: positionKey, roe, at: 0 };
      return;
    }
    const prev = prevRoeRef.current;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (prev.posKey === positionKey && prev.roe !== null && now - prev.at >= 160) {
      const imp = createTickImpulse(roe - prev.roe);
      if (imp) {
        impulseRef.current = imp;
        prevRoeRef.current = { posKey: positionKey, roe, at: now };
      }
    } else if (prev.posKey !== positionKey || prev.roe === null) {
      prevRoeRef.current = { posKey: positionKey, roe, at: now };
    }
  }, [roe, held, positionKey, reduced]);

  // Track last active streak accessory so liquidation shock can pop it flying off!
  useEffect(() => {
    const acc = streakAccessoryFor(winStreak);
    if (acc !== 'none') lastAccessoryRef.current = acc;
  }, [winStreak]);

  // Sync incoming portrait prop into the exit-point / immediate-interrupt state machine
  useEffect(() => {
    if (reduced) {
      stageRef.current = createStageState(target);
      if (lastSettledRef.current !== target) {
        lastSettledRef.current = target;
        onSettledRef.current?.(target);
      }
      lastPosKeyRef.current = positionKey;
      return;
    }

    const openedFreshTrade = positionKey !== undefined && positionKey !== lastPosKeyRef.current;
    lastPosKeyRef.current = positionKey;

    const prev = stageRef.current;
    const immediate = openedFreshTrade && (prev.active === 'liq_down' || prev.active === 'sl_idle_a' || prev.active === 'sl_idle_b');
    const next = requestPortrait(prev, target, { immediate });
    stageRef.current = next;

    // Pop crown/star flying off when sudden liquidation interrupts a hot streak!
    if (next.mode === 'interrupt' && prev.mode !== 'interrupt' && lastAccessoryRef.current !== 'none') {
      knockedRef.current = { kind: lastAccessoryRef.current, elapsed: 0, duration: 480 };
      lastAccessoryRef.current = 'none';
    }

    if (next.settled !== lastSettledRef.current) {
      lastSettledRef.current = next.settled;
      onSettledRef.current?.(next.settled);
    }

    preloadNeighbors(target);
  }, [target, positionKey, reduced]);

  // 60fps Canvas playback loop (zero React re-renders while dancing!)
  useEffect(() => {
    if (reduced) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    preloadNeighbors(stageRef.current.active);

    let rafId = 0;
    let lastTs = 0;
    let hasPainted = false;

    const draw = (state: StageState, nowMs: number) => {
      const frame = sampleStageFrame(state);
      const bodyImg = loadSheet(frame.sheet);
      if (!bodyImg || !bodyImg.complete || bodyImg.naturalWidth === 0) return;

      const imp = sampleTickImpulse(impulseRef.current);
      const live = liveRef.current;
      const accessory = streakAccessoryFor(live.winStreak);

      ctx.clearRect(0, 0, CELL_W, CELL_H);

      // 1. Static floor overlays (debt/shortage notice envelope & dropped floor phone)
      if (live.settlementShort && !live.held && state.active !== 'liq_down') {
        drawDebtNotice(ctx);
      }
      if (frame.floorPhone) {
        const phoneImg = loadSheet('floor_phone');
        if (phoneImg && phoneImg.complete && phoneImg.naturalWidth > 0) {
          ctx.drawImage(phoneImg, 0, 0, CELL_W, CELL_H);
        }
        drawPhoneGlow(ctx, live.roe, live.held, true, nowMs);
      }

      // 2. Main Daromi body + in-hand phone bounce glow + streak head accessory (all pivoted on feet!)
      const totalDx = frame.dx + imp.dx;
      const totalDy = frame.dy + imp.dy;
      const totalSx = frame.sx * imp.sx;
      const totalSy = frame.sy * imp.sy;
      const totalRot = frame.rot + imp.rot;

      ctx.save();
      ctx.translate(ANCHOR_X + totalDx, ANCHOR_Y + totalDy);
      if (totalRot !== 0) ctx.rotate((totalRot * Math.PI) / 180);
      if (totalSx !== 1 || totalSy !== 1) ctx.scale(totalSx, totalSy);
      ctx.drawImage(
        bodyImg,
        frame.cel * CELL_W, 0, CELL_W, CELL_H,
        -ANCHOR_X, -ANCHOR_Y, CELL_W, CELL_H,
      );
      if (!frame.floorPhone) {
        drawPhoneGlow(ctx, live.roe, live.held, false, nowMs);
      }
      if (accessory !== 'none' && showHeadAccessoryOn(frame.sheet, frame.cel)) {
        const allowShades = state.active !== 'cold_sweat' && state.active !== 'wailing' && state.active !== 'wailing_watch' && state.active !== 'loss_curl_cry';
        drawStreakAccessory(ctx, accessory, nowMs, allowShades);
      }
      ctx.restore();

      // 3. Falling sweat drop
      if (frame.sweatY !== undefined) {
        const dropImg = loadSheet('sweat_drop');
        if (dropImg && dropImg.complete && dropImg.naturalWidth > 0) {
          ctx.drawImage(dropImg, 123 + totalDx, frame.sweatY);
        }
      }

      // 4. Knocked-off crown/star tumbling away on sudden liquidation!
      if (knockedRef.current) {
        drawKnockedAccessory(ctx, knockedRef.current);
      }

      if (!hasPainted) {
        hasPainted = true;
        setPainted(true);
      }
    };

    const loop = (ts: number) => {
      if (lastTs > 0) {
        const dt = Math.min(250, ts - lastTs);
        const next = tickStage(stageRef.current, dt);
        stageRef.current = next;
        if (impulseRef.current) {
          impulseRef.current.elapsed += dt;
          if (impulseRef.current.elapsed >= impulseRef.current.duration) impulseRef.current = null;
        }
        if (knockedRef.current) {
          knockedRef.current.elapsed += dt;
          if (knockedRef.current.elapsed >= knockedRef.current.duration) knockedRef.current = null;
        }
        if (next.settled !== lastSettledRef.current) {
          lastSettledRef.current = next.settled;
          onSettledRef.current?.(next.settled);
          preloadNeighbors(next.settled);
        }
      }
      lastTs = ts;
      draw(stageRef.current, ts);
      rafId = window.requestAnimationFrame(loop);
    };

    draw(stageRef.current, 0);
    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [reduced]);

  if (reduced) {
    return <img src={still} alt="" className="visible" />;
  }

  return (
    <>
      {!painted && <img src={still} alt="" className="visible" />}
      <canvas
        ref={canvasRef}
        width={CELL_W}
        height={CELL_H}
        className={painted ? 'visible' : undefined}
      />
    </>
  );
}
