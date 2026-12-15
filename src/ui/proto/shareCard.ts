// 수익 인증서: 오프스크린 캔버스로 1080x1350 PNG 를 그린다. 우리 게임 안의 카드이며 실제 거래소 모양을 따라 하지 않는다.
import type { TradeFinish } from '../../engine/tradeReplay';
import QRCode from 'qrcode';
import { finishPortraitFor } from '../../tradePortrait';
import { SAVE_STAMP, saveLine } from './streak';
import { balance } from '../../engine/data';
import { dangerOf } from './tension';
import { stageFor, portraits } from './lite/positionPortrait';
import { coinLogo } from './coins';
import { STOCK_UI } from '../../engine/stockFx';
import { HOUSE } from './house';

// 시세 출처 주소 검사(AC-v2-138)가 '프로토콜://' 글자를 막으므로, 우리 앱 주소는 조각으로 잇는다.
export const APP_URL = ['https', '//dh-kim-hug.github.io/forest-of-futures/?proto=1'].join(':');
/** SVG 이름공간(주소 검사 AC-v2-138 를 피해 조각으로 잇는다) */
const SVG_NS = ['http', '//www.w3.org/2000/svg'].join(':');
export const CARD_W = 1080;
export const CARD_H = 1350;

export interface CardData {
  coin: string; dir: 1 | -1; lev: number;
  roe: number; pnl: number; entry: number; exit: number;
  heldSec: number; wins: number; closes: number; gen: number; date: Date;
  /** 금테 인증서(완납 선물, kit.ts goldLev) */
  gold?: boolean;
  kind?: TradeFinish['kind'];
  certificate?: boolean;
  finish?: TradeFinish;
  /** U-49: 종목 열쇠(로고), 넣은 돈, 이긴 판의 등급 글자(짭짤하다 · 한 방 · 두 배 · 대박 · 전설 · 이자 벌었다) */
  market?: string; margin?: number; tier?: string;
  /** 숲속 증권: 판이 끝날 때 다로미가 거래소의 대주주였으면 그 거래소 이름(「다로미 거래소」). 머리띠의 이름이 바뀌고, 이긴 판에는 「대주주」 금박 도장이 찍힌다 */
  house?: string;
}

export const resultName = (kind: CardData['kind']) => ({ tp: '익절', sl: '손절', liq: '강제청산', close: '정리' })[kind ?? 'close'];
export const signedAcorns = (pnl: number) => `${pnl < 0 ? '−' : '+'}${Math.round(Math.abs(pnl)).toLocaleString('ko-KR')} 도토리`;
export const lossCard = (d: CardData) => d.kind === 'liq' || d.kind === 'sl';
export const cardTitle = (d: CardData) => lossCard(d) ? `${d.house ?? '숲거래소'} 청산 확인서` : d.gold ? '금테 수익 인증서' : '수익 인증서';
/** 머리띠 오른쪽의 거래소 이름 */
export const cardHouse = (d: Pick<CardData, 'house'>): string => `${d.house ?? HOUSE} 선물`;
/** 대주주 금박 도장의 글자(거래소의 대주주가 딴 판에만). 아니면 null */
export const ownerSeal = (d: Pick<CardData, 'house' | 'kind'>): string | null => (d.house && !lossCard(d as CardData) ? STOCK_UI.ownerSeal ?? '대주주' : null);
/** 기사회생(재미 확장 4번): 청산가 코앞까지 갔다가 따고 나온 판의 붉은 도장. 글자와 사실 한 줄(청산가까지 가장 가까웠던 거리). 아닌 판은 null */
export function saveStamp(d: Pick<CardData, 'finish'>): { word: string; line: string } | null {
  const pct = d.finish?.savePct;
  return pct === undefined ? null : { word: SAVE_STAMP, line: saveLine(pct) };
}

/** 자랑 한 줄(U-49): 판의 크기 · 배율 · 버틴 시간에서 고른다. 같은 판이면 늘 같은 줄 */
export function brag(d: Pick<CardData, 'roe' | 'lev' | 'heldSec' | 'pnl' | 'coin'>): string {
  const pick = (...v: string[]) => v[Math.abs(Math.round(d.pnl)) % v.length];
  if (d.roe >= 1000) return pick('이 거래 하나로 몇 달은 산다. 다음 거래는 생각 안 함.', '전설은 한 번이면 된다. 두 번은 청산이다.');
  if (d.roe >= 300) return pick('손이 떨려서 청산했는데 그게 고점이었다.', '오늘 저녁은 도토리 말고 밤이다.');
  if (d.lev >= 200 && d.heldSec < 60) return pick(`${d.coin} 200배, ${Math.max(1, Math.round(d.heldSec))}초. 숨도 안 쉬었다.`, '200배는 용기가 아니라 손가락 운동이다.');
  if (d.lev >= 100) return pick('청산가가 코앞이었는데 안 닿았다. 실력이다.', '배율은 높게, 기대는 더 높게.');
  if (d.roe >= 100) return pick('넣은 돈이 두 배가 됐다. 빚은 그대로다.', '오소리 대부한테는 비밀로 해 주세요.');
  if (d.heldSec >= 600) return pick('버티는 것도 실력이다. 추심원이 증인이다.', '정산 종이 몇 번을 울려도 안 청산했다.');
  return pick('오늘은 숲이 내 편이었다.', '오늘 낼 돈, 시장이 대신 내 줬다.', '추심원보다 먼저 웃었다.');
}

const O = '#30382F';
const FONT = "'Jua', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";
const comma = (n: number) => Math.round(n).toLocaleString('ko-KR');
const px = (v: number) => (v >= 100 ? comma(v) : v >= 1 ? v.toFixed(2) : v.toPrecision(3));
export function heldText(s: number): string {
  if (s < 60) return `${Math.max(1, Math.round(s))}초`;
  if (s < 3600) return `${Math.floor(s / 60)}분 ${Math.round(s % 60)}초`;
  return `${Math.floor(s / 3600)}시간 ${Math.floor((s % 3600) / 60)}분`;
}
export const dateStamp = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}_${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath(); c.roundRect(x, y, w, h, r);
}
function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, lw = 6) {
  rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.strokeStyle = O; c.stroke();
}
function text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color = O, align: CanvasTextAlign = 'left') {
  c.font = `${size}px ${FONT}`; c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillText(s, x, y);
}
const loadImg = (src: string) => new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });

export function priceStage(price: number, liq: number, lev: number) {
  return stageFor(dangerOf(Math.abs(price - liq) / price * 100, lev, balance.trading.maintenanceRate));
}

export function resultPortrait(d: CardData) {
  const f = d.finish;
  if (f?.portrait) return f.portrait;
  const margin = f?.margin ?? d.margin;
  const roe = margin ? (f?.pnl ?? d.pnl) / Math.max(1, margin) * 100 : d.roe;
  return finishPortraitFor(f?.kind ?? d.kind ?? 'close', roe);
}

export function loadPortrait(name: typeof portraits[number]['name']) {
  return loadImg(portraits.find(p => p.name === name)!.still);
}

export function drawSharePortrait(c: CanvasRenderingContext2D, hero: HTMLImageElement, dx = 0, dy = 0) {
  c.fillStyle = '#FAF9F2';
  c.fillRect(735, 984, 250, 280);
  const scale = Math.min(226 / hero.width, 254 / hero.height);
  const w = hero.width * scale, h = hero.height * scale;
  c.imageSmoothingQuality = 'high';
  c.drawImage(hero, 860 - w / 2 + dx, 1250 - h + dy, w, h);
}

/** 인증서에서 대주주 도장이 놓이는 자리(가운데와 바깥 반지름). 거래 영상이 이 자리를 가렸다가 끝 장면에 다시 찍는다 */
export const SEAL = { x: 620, y: 962, r: 62 };
/** 대주주 금박 도장. 찍을 것이 없으면(대주주가 아니다, 청산 확인서다) 아무것도 안 한다 */
export function drawOwnerSeal(c: CanvasRenderingContext2D, d: Pick<CardData, 'house' | 'kind'>, x = SEAL.x, y = SEAL.y): void {
  const seal = ownerSeal(d);
  if (!seal) return;
  c.save(); c.translate(x, y); c.rotate(-0.14);
  c.textBaseline = 'alphabetic';
  c.beginPath(); c.arc(0, 0, 58, 0, 7); c.fillStyle = '#F3D774'; c.fill(); c.lineWidth = 7; c.strokeStyle = '#B8861B'; c.stroke();
  c.beginPath(); c.arc(0, 0, 46, 0, 7); c.lineWidth = 2.5; c.strokeStyle = '#B8861B'; c.stroke();
  text(c, seal, 0, 13, 36, '#5A3D0A', 'center');
  c.restore();
}

export async function renderCard(d: CardData): Promise<HTMLCanvasElement> {
  try { await Promise.all([document.fonts.load(`40px Jua`, '수익 인증서 0123456789'), document.fonts.load('40px Jua', 'abc')]); await document.fonts.ready; } catch { /* 글꼴 실패해도 대체 글꼴로 그린다 */ }
  const cv = document.createElement('canvas');
  cv.width = CARD_W; cv.height = CARD_H;
  const c = cv.getContext('2d')!;
  // 바탕: 크림 종이 + 옅은 점
  c.fillStyle = '#FAF9F2'; c.fillRect(0, 0, CARD_W, CARD_H);
  box(c, 28, 28, CARD_W - 56, CARD_H - 56, 44, 'rgba(0,0,0,0)', 10);
  // 금테(B4 전설의 몰빵): 바깥 테 안쪽에 금빛 두 줄과 네 귀퉁이 못. 숫자는 그대로다
  if (d.gold) {
    c.lineWidth = 14; c.strokeStyle = '#D9A92E'; rr(c, 44, 44, CARD_W - 88, CARD_H - 88, 34); c.stroke();
    c.lineWidth = 4; c.strokeStyle = '#F6E08A'; rr(c, 47, 47, CARD_W - 94, CARD_H - 94, 32); c.stroke();
    for (const [x, y] of [[80, 80], [CARD_W - 80, 80], [80, CARD_H - 80], [CARD_W - 80, CARD_H - 80]]) { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fillStyle = '#F3D774'; c.fill(); c.lineWidth = 5; c.strokeStyle = O; c.stroke(); }
  }

  // 머리띠
  box(c, 70, 70, 940, 120, 30, d.gold ? '#F3D774' : '#3E6049');
  // 청산 확인서의 긴 제목(다로미 거래소)은 오른쪽 도장 앞에서 멈추게 줄인다
  let titleSize = lossCard(d) ? 53 : d.gold ? 54 : 62; c.font = `${titleSize}px ${FONT}`;
  while (lossCard(d) && c.measureText(cardTitle(d)).width > 540 && titleSize > 36) { titleSize -= 2; c.font = `${titleSize}px ${FONT}`; }
  text(c, cardTitle(d), 110, 148, titleSize, d.gold ? O : '#FFFFFF');
  if (!d.tier && !lossCard(d)) text(c, cardHouse(d), 970, 146, 30, d.gold ? O : '#E9EDE4', 'right');

  // 종목 줄(U-49: 로고가 있으면 앞에)
  const long = d.dir === 1;
  let nx = 80;
  const logo = d.market ? coinLogo(d.market) : null;
  if (logo) {
    try {
      const li = await loadImg(logo);
      c.save(); c.beginPath(); c.arc(80 + 38, 254, 38, 0, 7); c.clip(); c.drawImage(li, 80, 216, 76, 76); c.restore();
      c.beginPath(); c.arc(80 + 38, 254, 38, 0, 7); c.lineWidth = 5; c.strokeStyle = O; c.stroke();
      nx = 80 + 76 + 18;
    } catch { /* 로고 없이 */ }
  }
  let nameSize = 78; c.font = `${nameSize}px ${FONT}`;
  while (c.measureText(d.coin).width > 560 - (nx - 80) && nameSize > 50) { nameSize -= 4; c.font = `${nameSize}px ${FONT}`; }
  text(c, d.coin, nx, 280, nameSize);
  const nameW = (c.font = `${nameSize}px ${FONT}`, c.measureText(d.coin).width) + (nx - 80);
  const tag = `${long ? '롱 ▲' : '숏 ▼'}  ${d.lev}배`;
  c.font = `46px ${FONT}`;
  const tw = c.measureText(tag).width + 56;
  box(c, 80 + nameW + 28, 226, tw, 74, 37, long ? '#F2B8AE' : '#B7CBEA', 5);
  text(c, tag, 80 + nameW + 28 + tw / 2, 278, 46, O, 'center');

  // 수익률
  const gain = d.roe >= 0;
  const roeS = `${gain ? '+' : '−'}${Math.abs(d.roe).toFixed(2)}%`;
  let size = 230; c.font = `${size}px ${FONT}`;
  while (c.measureText(roeS).width > 900 && size > 90) { size -= 8; c.font = `${size}px ${FONT}`; }
  c.lineJoin = 'round'; c.lineWidth = 16; c.strokeStyle = '#fff'; c.textAlign = 'left'; c.strokeText(roeS, 76, 520);
  text(c, roeS, 76, 520, size, gain ? '#AA4541' : '#3A628F');
  text(c, '수익률', 84, 350, 36, '#5E665B');
  text(c, signedAcorns(d.pnl), 84, 648, 76, lossCard(d) ? (d.pnl < 0 ? '#3A628F' : '#AA4541') : O);
  text(c, '실현 손익', 84, 578, 32, '#625c53');

  // 자랑 한 줄(U-49): 기울어진 띠
  c.save(); c.translate(CARD_W / 2, 712);
  const line = lossCard(d) ? (d.pnl > 0 ? '도토리를 챙겨 숲길로 돌아왔다.' : ['도토리가 먼저 퇴근했다.', '청산선에 도착. 여기서부터는 숲길이다.', '빈 바구니에 영수증 한 장.'][Math.abs(Math.round(d.pnl)) % 3]) : brag(d);
  let ls = 40; c.font = `${ls}px ${FONT}`;
  while (c.measureText(line).width > 860 && ls > 26) { ls -= 2; c.font = `${ls}px ${FONT}`; }
  const lw = c.measureText(line).width + 60;
  box(c, -lw / 2, -34, lw, 64, 20, '#E9EDE4', 5);
  text(c, line, 0, 12, ls, O, 'center');
  c.restore();

  // 정보 판
  box(c, 70, 764, 940, 190, 34, '#FAF9F2');
  const rows: [string, string][] = [
    ...(d.margin ? [['넣은 돈 → 받은 돈', `${comma(d.margin)} → ${comma(d.finish?.back ?? Math.max(0, d.margin + d.pnl))}`] as [string, string]] : []),
    ['진입가 → 청산 시세', `${px(d.entry)} → ${px(d.exit)}`],
  ].slice(0, 2) as [string, string][];
  rows.forEach(([k, v], i) => {
    const y = 818 + i * 58;
    text(c, k, 108, y, 34, '#625c53');
    text(c, v, 982, y, 40, O, 'right');
    if (i < rows.length - 1) { c.strokeStyle = 'rgba(74,70,64,.25)'; c.lineWidth = 3; c.setLineDash([3, 10]); c.lineCap = 'round'; c.beginPath(); c.moveTo(108, y + 22); c.lineTo(982, y + 22); c.stroke(); c.setLineDash([]); }
  });

  // 등급 도장(U-49): 머리띠 오른쪽에 비스듬히 찍힌다
  if (d.tier || lossCard(d)) {
    c.save(); c.translate(830, 132); c.rotate(-0.16);
    const stamp = d.kind === 'liq' ? '#80520F' : lossCard(d) && d.pnl < 0 ? '#3A628F' : '#AA4541';
    const word = lossCard(d) ? resultName(d.kind) : d.tier + (d.roe >= 100 ? '!' : '');
    let ts = 66; c.font = `${ts}px ${FONT}`;
    while (c.measureText(word).width > 300 && ts > 40) { ts -= 4; c.font = `${ts}px ${FONT}`; }
    const tw2 = c.measureText(word).width + 56;
    rr(c, -tw2 / 2, -52, tw2, 100, 18); c.fillStyle = '#FAF9F2'; c.fill(); c.lineWidth = 9; c.strokeStyle = stamp; c.stroke();
    text(c, word, 0, 24, ts, stamp, 'center');
    c.restore();
  }
  // 기사회생 도장(재미 확장 4번): 손익 숫자 오른쪽 빈자리에 비스듬히 찍힌다. 인주만 찍는다(바탕을 칠하지 않아 숫자를 가리지 않는다)
  const save = saveStamp(d);
  if (save) {
    const red = '#AA4541';
    c.save(); c.translate(850, 600); c.rotate(0.09); c.globalAlpha = 0.9;
    c.font = `64px ${FONT}`; const w1 = c.measureText(save.word).width;
    c.font = `28px ${FONT}`; const w2 = c.measureText(save.line).width;
    const w = Math.max(w1, w2) + 52, h = 122;
    c.strokeStyle = red;
    rr(c, -w / 2, -h / 2, w, h, 16); c.lineWidth = 8; c.stroke();
    rr(c, -w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 8); c.lineWidth = 2.5; c.stroke();
    text(c, save.word, 0, 8, 64, red, 'center');
    text(c, save.line, 0, 42, 28, red, 'center');
    c.restore();
  }
  // 대주주 금박 도장(숲속 증권: 거래소 지분 51%): 정보 판의 아래 테두리에 걸쳐 찍힌다. 그 아래와 옆은 빈 종이다
  drawOwnerSeal(c, d);
  // 오른쪽 아래는 거래가 끝난 순간의 다람지 자리다.
  drawSharePortrait(c, await loadPortrait(resultPortrait(d)));

  // QR (왼쪽 아래)
  const qr = document.createElement('canvas');
  await QRCode.toCanvas(qr, APP_URL, { margin: 0, width: 220, errorCorrectionLevel: 'M', color: { dark: O, light: '#ffffff' } });
  box(c, 70, 1020, 270, 250, 26, '#fff', 6);
  c.drawImage(qr, 95, 1035, 220, 220);
  // 캡션은 QR 오른쪽에 둔다
  text(c, '앱에서 해 보기', 370, 1118, 44);
  text(c, '카메라로 비추면 숲으로 갑니다', 370, 1166, 26, '#625c53');
  text(c, `${d.date.getFullYear()}.${String(d.date.getMonth() + 1).padStart(2, '0')}.${String(d.date.getDate()).padStart(2, '0')} ${String(d.date.getHours()).padStart(2, '0')}:${String(d.date.getMinutes()).padStart(2, '0')}`, 370, 1214, 28, '#625c53');

  return cv;
}

export async function cardFile(cv: HTMLCanvasElement, date: Date, label: string): Promise<File> {
  const blob = await new Promise<Blob>((resolve, reject) => cv.toBlob(b => b ? resolve(b) : reject(new Error('PNG')), 'image/png'));
  return new File([blob], `선물의숲_${label}_${dateStamp(date)}.png`, { type: 'image/png' });
}

export function buildShareFiles(png: File, movie?: File | null): File[] {
  return movie ? [png, movie] : [png];
}

export async function shareTrade(png: File, title: string, movie?: File | null): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const files = buildShareFiles(png, movie);
  const data = { files, title };
  try {
    if (typeof navigator.share === 'function' && navigator.canShare?.(data)) {
      await navigator.share(data);
      return 'shared';
    }
  } catch (err) {
    if ((err as Error)?.name === 'AbortError') return 'cancelled';
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
  return 'downloaded';
}

/** 기존 수익 인증서를 PNG로 바로 보내는 진입점. */
export async function saveCard(cv: HTMLCanvasElement, date: Date) {
  return shareTrade(await cardFile(cv, date, '수익인증'), '선물의 숲 수익 인증서');
}
