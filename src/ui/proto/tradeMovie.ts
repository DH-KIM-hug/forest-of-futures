// 캔버스 한 장이 영상의 끝 장면과 PNG를 함께 맡는다.
import type { Quote } from '../../engine/tradeReplay';
import { CARD_H, CARD_W, SEAL, dateStamp, drawOwnerSeal, ownerSeal, priceStage, drawSharePortrait, loadPortrait, resultName, saveStamp, signedAcorns, type CardData } from './shareCard';
import { expressionFor, portraits } from './lite/positionPortrait';
import { reduced } from './fx';

const fps = 24;
export const playMs = (sec: number) => Math.min(5000, Math.max(0, sec) * 50);
export const HOLD_MS = 1000;
const font = "'Jua', 'Apple SD Gothic Neo', sans-serif";
const ink = '#30382F', paper = '#FAF9F2', moss = '#3E6049';
const priceText = (p: number) => p.toLocaleString('ko-KR', { maximumSignificantDigits: 6 });
const lineTypes = [
  ['entry', '진입', '#516552'], ['liq', '청산', '#80520F'],
  ['sl', '손절', '#3A628F'], ['tp', '익절', '#AA4541'],
] as const;

/** 머리띠의 글: 다로미가 거래소의 대주주면 그 이름으로(house.ts) */
export const movieTitle = (d: Pick<CardData, 'house'>): string => `${d.house ?? '숲거래소'} 거래 일지`;
/** 끝 장면에서 대주주 도장이 놓이는 자리: 손익 줄의 오른쪽 끝, 빈 종이 위 */
const MOVIE_SEAL = { x: 926, y: 914 };

export async function replayCanvas(d: CardData, certificate: HTMLCanvasElement) {
  const canvas = document.createElement('canvas');
  canvas.width = CARD_W; canvas.height = CARD_H;
  const c = canvas.getContext('2d')!;
  const finish = d.finish;
  const sec = finish?.sec ?? d.heldSec;
  const trace = finish?.trace;
  const quotes = trace && !trace.incomplete ? trace.quotes : [];
  const lines = trace?.lines.length ? trace.lines : finish ? [finish.lines] : [];
  const complete = !!trace && !trace.incomplete && quotes.length > 1 && quotes[0][0] === 0 && sec > 0 && quotes.at(-1)?.[0] === sec;
  const stills = new Map(complete ? await Promise.all(
    portraits.map(async ({ name }) => [name, await loadPortrait(name)] as const),
  ).catch(() => []) : []);
  const duration = playMs(sec);
  const prices = [d.entry, d.exit, ...quotes.map(q => q[1])];
  for (const l of lines) for (const [k] of lineTypes) if (l[k] !== null) prices.push(l[k]!);
  const hi = Math.max(...prices), lo = Math.min(...prices);
  const pad = Math.max((hi - lo) * 0.13, hi * 0.00001, 0.000001);
  const x = (t: number) => 93 + 666 * t / Math.max(1, sec);
  const y = (p: number) => 783 - 366 * (p - lo + pad) / (hi - lo + 2 * pad);
  const label = (word: string, px: number, py: number, size: number, color = ink, width = 900) => {
    c.fillStyle = color; c.font = `${size}px ${font}`; c.fillText(word, px, py, width);
  };
  const segment = (x0: number, y0: number, x1: number, y1: number) => {
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  };

  function draw(progress: number, ended: boolean) {
    const at = progress * sec;
    c.drawImage(certificate, 0, 0);
    // 종목과 QR은 인증서를 공유한다. 끝나기 전에는 종료 도장과 손익을 가린다.
    c.fillStyle = paper; c.fillRect(55, 49, 970, 157); c.fillRect(54, 310, 972, 674);
    // 인증서의 대주주 도장은 가린 자리 아래로 삐져나온다: 그 몫도 가린다(끝 장면에 다시 찍는다)
    if (ownerSeal(d)) c.fillRect(SEAL.x - SEAL.r - 4, 984, 2 * SEAL.r + 8, SEAL.y + SEAL.r + 4 - 984);
    c.fillStyle = moss; c.beginPath(); c.roundRect(70, 70, 940, 120, 30); c.fill();
    label(movieTitle(d), 105, 148, 56, '#FFFFFF', 740);
    c.textAlign = 'right'; label(`${Math.floor(at)}초`, 966, 144, 42, '#E7EBDD'); c.textAlign = 'left';
    c.fillStyle = '#F1F2E9'; c.beginPath(); c.roundRect(70, 376, 940, 457, 24); c.fill();
    const active = lines.filter(l => l.sec <= at).at(-1) ?? finish?.lines;
    if (active) {
      const sorted = lineTypes.filter(([k]) => active[k] !== null).sort(([a], [b]) => active[b]! - active[a]!);
      let previous = 381;
      sorted.forEach(([k, name, color], i) => {
        const py = y(active[k]!);
        const ly = Math.min(797 - (sorted.length - i - 1) * 38, Math.max(previous + 38, py));
        previous = ly;
        c.strokeStyle = color; c.lineWidth = 3; c.setLineDash([9, 9]);
        segment(93, py, 759, py); c.setLineDash([]);
        segment(759, py, 783, ly);
        label(`${name} ${priceText(active[k]!)}`, 792, ly + 9, 27, color, 205);
      });
    }
    c.strokeStyle = ink; c.lineWidth = 7; c.lineJoin = 'round'; c.lineCap = 'round';
    c.beginPath();
    let head: Quote | undefined;
    for (const q of quotes) {
      if (q[0] > at) {
        if (head) {
          const f = (at - head[0]) / (q[0] - head[0]);
          const roe = head[2] !== undefined && q[2] !== undefined ? head[2] + (q[2] - head[2]) * f : head[2];
          head = [at, head[1] + (q[1] - head[1]) * f, roe, head[3]];
          c.lineTo(x(at), y(head[1]));
        }
        break;
      }
      if (!head) c.moveTo(x(q[0]), y(q[1])); else c.lineTo(x(q[0]), y(q[1]));
      head = q;
    }
    c.stroke();
    if (ended) head = [sec, d.exit];
    if (head) {
      c.fillStyle = ended ? '#80520F' : moss;
      c.beginPath(); c.arc(x(head[0]), y(head[1]), 8, 0, 2 * Math.PI); c.fill();
      if (ended) {
        c.strokeStyle = '#80520F'; c.lineWidth = 4;
        c.beginPath(); c.arc(x(head[0]), y(head[1]), 16, 0, 2 * Math.PI); c.stroke();
      }
    }
    label(ended ? `체결가 ${priceText(d.exit)}` : `시세 ${priceText(head?.[1] ?? d.entry)}`, 85, 351, 38);
    if (ended) {
      const kind = d.kind ?? finish?.kind;
      // 기사회생(재미 확장 4번): 종료 도장이 붉은 「기사회생」이 되고, 체결가 줄 오른쪽에 청산가까지 가장 가까웠던 거리를 적는다
      const save = saveStamp(d);
      const stamp = save?.word ?? resultName(kind);
      c.strokeStyle = save ? '#AA4541' : kind === 'liq' ? '#80520F' : moss; c.lineWidth = 5;
      c.beginPath(); c.roundRect(83, 873, 198, 83, 13); c.stroke();
      c.textAlign = 'center'; label(stamp, 182, 932, 44, c.strokeStyle, 180); c.textAlign = 'left';
      if (save) { c.textAlign = 'right'; label(save.line, 1002, 351, 34, '#AA4541', 480); c.textAlign = 'left'; }
      label(signedAcorns(d.pnl), 313, 941, 76, d.pnl < 0 ? '#3A628F' : '#AA4541', ownerSeal(d) ? MOVIE_SEAL.x - SEAL.r - 16 - 313 : 673);
      drawOwnerSeal(c, d, MOVIE_SEAL.x, MOVIE_SEAL.y);
    } else {
      label('거래 중', 85, 937, 52, moss);
      if (active && head) {
        const [, price, netRoe, short] = head;
        // 옛 기록은 당시 진입가와 배율로 수익률을 복원한다.
        const roe = netRoe ?? (price - active.entry) / active.entry * d.dir * d.lev * 100;
        const { portrait, expression, tier } = expressionFor(priceStage(price, active.liq, d.lev), d.lev, undefined, roe, short ?? false);
        const hero = stills.get(portrait);
        if (hero) {
          const t = reduced() ? 0 : progress * duration / 1000;
          const dx = expression === 'cold_sweat' ? 5 * Math.sin(t * 48) : 0;
          const dy = tier ? -9 * Math.abs(Math.sin(t * 7)) : expression === 'wailing' ? 3 * Math.sin(t * 22) : 0;
          drawSharePortrait(c, hero, dx, dy);
        }
      }
    }
  }
  draw(1, true);
  return { canvas, draw, complete: complete && stills.size > 0, duration };
}

type ReplayCanvas = Awaited<ReturnType<typeof replayCanvas>>;
const formats = [
  'video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4',
  'video/webm;codecs=vp8', 'video/webm',
];
function record(scene: ReplayCanvas, mimeType: string, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const stream = scene.canvas.captureStream(fps);
    let recorder: MediaRecorder | undefined;
    let frame = 0, timer = 0, finished = false;
    const cleanup = () => {
      finished = true;
      cancelAnimationFrame(frame); clearTimeout(timer);
      signal.removeEventListener('abort', fail);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      stream.getTracks().forEach(track => track.stop());
    };
    const fail = () => { if (!finished) { cleanup(); reject(new Error('녹화 중단')); } };
    try {
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_000_000 });
      const chunks: Blob[] = [];
      let endDrawn = false;
      recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      recorder.onerror = fail;
      recorder.onstop = () => {
        if (finished) return;
        cleanup();
        if (endDrawn && chunks.length) resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        else reject(new Error('빈 영상'));
      };
      signal.addEventListener('abort', fail, { once: true });
      if (signal.aborted) { fail(); return; }
      scene.draw(0, false);
      recorder.start();
      const start = performance.now();
      let last = -100;
      const tick = (now: number) => {
        if (finished) return;
        const elapsed = now - start;
        if (elapsed >= scene.duration + HOLD_MS) {
          if (!endDrawn || elapsed > scene.duration + HOLD_MS + 150) { fail(); return; }
          recorder!.stop(); return;
        }
        if (elapsed - last >= 1000 / fps || (!endDrawn && elapsed >= scene.duration)) {
          endDrawn = elapsed >= scene.duration;
          scene.draw(Math.min(1, elapsed / scene.duration), endDrawn);
          last = elapsed;
        }
        frame = requestAnimationFrame(tick);
      };
      timer = window.setTimeout(fail, scene.duration + HOLD_MS + 1500);
      frame = requestAnimationFrame(tick);
    } catch { fail(); }
  });
}

export async function recordMovie(scene: ReplayCanvas, date: Date, signal: AbortSignal): Promise<File | null> {
  if (!scene.complete || !scene.canvas.captureStream || typeof MediaRecorder === 'undefined') return null;
  for (const mime of formats) {
    if (signal.aborted || document.hidden) break;
    try {
      if (!MediaRecorder.isTypeSupported(mime)) continue;
      const blob = await record(scene, mime, signal);
      const ext = blob.type === 'video/mp4' ? 'mp4' : 'webm';
      return new File([blob], `선물의숲_거래일지_${dateStamp(date)}.${ext}`, { type: blob.type });
    } catch { /* 다음 내장 형식을 시도한다 */ }
  }
  return null;
}
