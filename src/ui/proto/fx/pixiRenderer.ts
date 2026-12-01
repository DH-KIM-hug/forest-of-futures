// Only the FX surface dynamically imports this module. No Application or GPU context is needed.
import { CanvasRenderer, Container, Graphics, GraphicsContext, Ticker } from 'pixi.js';
import 'pixi.js/graphics';
import { advanceLayers, MOMENT_MS, portraitPlan, type Layer } from './plan';
import { chartGlow, drawMoment, drawPortrait, glyph, type Frame } from './draw';
import type { Scene } from './surfaces';

// Pixi's canvas scheduler also uses this ticker. Drive all surfaces with it and park it when idle.
const ticker = Ticker.system;
ticker.autoStart = false;
type Paint = (now: number, dt: number, slow: boolean) => boolean;
const pending = new Set<Paint>();
let slowFrames = 0;
let lowBudget = false;
ticker.add(() => {
  const dt = ticker.elapsedMS;
  if (dt > 27) slowFrames++;
  else slowFrames = 0;
  if (slowFrames >= 8) lowBudget = true;
  const now = performance.now();
  for (const paint of pending) {
    if (!paint(now, Math.min(64, dt), lowBudget)) pending.delete(paint);
  }
  if (!pending.size) ticker.stop();
});

export async function createSurface(host: HTMLSpanElement, read: () => Scene) {
  const renderer = new CanvasRenderer();
  await renderer.init({ width: 1, height: 1, backgroundAlpha: 0, antialias: true,
    resolution: Math.min(2, window.devicePixelRatio || 1), skipExtensionImports: true, gcActive: false });
  host.appendChild(renderer.canvas);
  const stage = new Container();
  const ink = stage.addChild(new Graphics());
  const contexts = new Map<string, GraphicsContext>();
  const pool: Graphics[] = [];
  let used = 0;
  const frame: Frame = {
    ink, w: 0, h: 0,
    stamp(shape, color, x, y, size, angle, alpha) {
      const key = shape + color;
      let ctx = contexts.get(key);
      if (!ctx) {
        ctx = new GraphicsContext();
        glyph(ctx, shape, color);
        contexts.set(key, ctx);
      }
      const sprite = pool[used] ?? (pool[used] = stage.addChild(new Graphics(ctx)));
      sprite.context = ctx;
      sprite.visible = true;
      sprite.position.set(x, y);
      sprite.scale.set(size);
      sprite.rotation = angle;
      sprite.alpha = alpha;
      used++;
    },
  };

  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  let layers: Layer[] = [];
  let time = 0;
  let width = host.clientWidth, height = host.clientHeight;
  const paint: Paint = (now, dt, slow) => {
    if (document.hidden || !width || !height) return false;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (width !== frame.w || height !== frame.h || renderer.resolution !== dpr) {
      renderer.resize(width, height, dpr);
      frame.w = width;
      frame.h = height;
    }
    const still = media.matches;
    const scene = read();
    if (!still) time += dt;
    used = 0;
    ink.clear();
    let moving = !still;
    if (scene.kind === 'glow') chartGlow(frame, still ? 0 : time);
    else if (scene.kind === 'portrait') {
      layers = advanceLayers(layers, scene.tier, dt, still);
      for (const layer of portraitPlan(layers, slow, still)) drawPortrait(frame, layer, still ? 0 : time, still);
      moving = moving && layers.length > 0;
    } else {
      const progress = (now - scene.at) / MOMENT_MS;
      if (progress < 1) drawMoment(frame, scene.kind, scene.roe, still ? 0.42 : Math.max(0, progress), slow, still);
      else moving = false;
    }
    for (let i = used; i < pool.length; i++) pool[i].visible = false;
    renderer.render(stage);
    return moving;
  };
  const pause = () => {
    pending.delete(paint);
    if (!pending.size) ticker.stop();
  };
  const wake = () => {
    if (document.hidden) { pause(); return; }
    pending.add(paint);
    ticker.start();
  };
  const observer = new ResizeObserver(() => {
    width = host.clientWidth;
    height = host.clientHeight;
    wake();
  });
  observer.observe(host);
  media.addEventListener('change', wake);
  wake();
  return { wake, destroy() {
    pause();
    observer.disconnect();
    media.removeEventListener('change', wake);
    ink.destroy();
    stage.destroy({ children: true });
    for (const ctx of contexts.values()) ctx.destroy();
    renderer.destroy(true);
  } };
}
