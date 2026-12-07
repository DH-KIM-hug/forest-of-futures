import { afterEach, expect, it, vi } from 'vitest';
import { finishPortraitFor } from '../../src/tradePortrait';
import type { TradeFinish } from '../../src/engine/tradeReplay';
import { buildShareFiles, resultPortrait, shareTrade, type CardData } from '../../src/ui/proto/shareCard';
import { HOLD_MS, playMs, recordMovie, replayCanvas } from '../../src/ui/proto/tradeMovie';

afterEach(() => vi.unstubAllGlobals());
const png = new File(['카드'], '거래.png', { type: 'image/png' });
const video = new File(['영상'], '거래.mp4', { type: 'video/mp4' });

it('한 분은 3초로, 긴 판도 마지막 1초까지 6초 안에 담는다', () => {
  expect(playMs(60)).toBe(3000);
  expect(playMs(86400) + HOLD_MS).toBe(6000);
});

it('자세가 없는 옛 카드는 체결 순손익과 종료 종류로 복원한다', () => {
  const card: CardData = { kind: 'tp', coin: '밤', dir: 1, lev: 50, entry: 100, exit: 104,
    roe: 200, margin: 1000, pnl: 1999, heldSec: 60, wins: 1, closes: 1, gen: 1, date: new Date() };
  expect(resultPortrait(card)).toBe('gain_star_jump');
  expect(resultPortrait({ ...card, pnl: 2000 })).toBe('gain_karaoke');
  expect(resultPortrait({ ...card, kind: 'liq', pnl: -1000 })).toBe('liq_down');
  expect(resultPortrait({ ...card, kind: 'sl' })).toBe('sl_idle_a');
});

it.each([
    [0, 'loss_nod', 'gain_smile'],
    [5, 'gain_smile', 'gain_tail'],
    [10, 'gain_tail', 'gain_hug'],
    [20, 'gain_hug', 'gain_heel'],
    [30, 'gain_heel', 'gain_hum'],
    [50, 'gain_hum', 'gain_overhead'],
    [100, 'gain_overhead', 'gain_star_jump'],
    [200, 'gain_star_jump', 'gain_karaoke'],
    [300, 'gain_karaoke', 'gain_turn'],
    [500, 'gain_turn', 'gain_flip_encore'],
] as const)('익절 순수익률 %i%% 경계에서 종료 자세가 바뀐다', (minimum, below, at) => {
  expect(finishPortraitFor('tp', minimum - 0.001)).toBe(below);
  expect(finishPortraitFor('tp', minimum)).toBe(at);
});

it.each([
  ['영상 준비 완료', video, [png, video]],
  ['녹화 미지원', null, [png]],
] as const)('%s일 때 준비한 파일 목록을 한 번에 보낸다', async (_, movie, expected) => {
  expect(buildShareFiles(png, movie)).toEqual(expected);
  const canShare = vi.fn().mockReturnValue(true);
  const share = vi.fn();
  vi.stubGlobal('navigator', { canShare, share });
  expect(await shareTrade(png, '숲', movie)).toBe('shared');
  expect(canShare.mock.calls).toEqual([[{ files: expected, title: '숲' }]]);
  expect(share.mock.calls).toEqual(canShare.mock.calls);
});

it.each([
  ['묶음 공유 미지원', video, [png.name, video.name]],
  ['녹화와 공유 모두 미지원', null, [png.name]],
] as const)('%s이면 PNG부터 파일별로 내려받는다', async (_, movie, expected) => {
  const share = vi.fn();
  const downloads: string[] = [];
  vi.stubGlobal('navigator', { canShare: () => false, share });
  vi.stubGlobal('document', {
    createElement: () => ({ download: '', click() { downloads.push(this.download); }, remove() {} }),
    body: { appendChild() {} },
  });
  vi.stubGlobal('window', { setTimeout: (cleanup: () => void) => cleanup() });
  expect(await shareTrade(png, '숲', movie)).toBe('downloaded');
  expect(share).not.toHaveBeenCalled();
  expect(downloads).toEqual(expected);
});

it('공유 취소 뒤에는 PNG를 보내거나 저장하지 않는다', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('취소', 'AbortError'));
  vi.stubGlobal('navigator', { canShare: () => true, share });
  expect(await shareTrade(png, '숲', video)).toBe('cancelled');
  expect(share).toHaveBeenCalledTimes(1);
});

it('녹화 미지원이나 불완전한 거래는 영상을 만들지 않는다', async () => {
  const scene = { canvas: {}, complete: true } as Awaited<ReturnType<typeof replayCanvas>>;
  expect(await recordMovie(scene, new Date(), new AbortController().signal)).toBeNull();
  scene.complete = false;
  expect(await recordMovie(scene, new Date(), new AbortController().signal)).toBeNull();
});

vi.mock('../../src/ui/proto/config', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/ui/proto/config')>(), isLite: true,
}));

it('작은 익절과 손절, 강제청산은 전부 공유하고 수익 인증서 우선 조건은 유지한다', async () => {
  const { noteClose } = await import('../../src/ui/proto/watch');
  const { useProto } = await import('../../src/ui/proto/protoStore');
  const close = { market: 'BTH', dir: 1 as const, lev: 25, roe: 1, pnl: 10, margin: 1000, entry: 5, exit: 5.1, heldSec: 20, gen: 1 };
  const state = () => useProto.getState();
  noteClose({ ...close, kind: 'tp' });
  expect(state().profit).toMatchObject({ kind: 'tp', certificate: false });
  noteClose({ ...close, kind: 'sl', sameBatch: true });
  noteClose({ ...close, kind: 'liq', pnl: -1000, sameBatch: true });
  expect(state().profitQueue.map(c => [c.kind, c.pnl])).toEqual([['sl', 10], ['liq', -1000]]);
  noteClose({ ...close, kind: 'tp', record: true });
  expect(state().profit?.certificate).toBe(true);
  expect(state().profitQueue).toEqual([]);
  noteClose({ ...close, kind: 'close' });
  expect(state().profit).toBeNull();
  // 기사회생(재미 확장 4번)은 손으로 닫은 작은 이익이어도 거래 일지를 낸다. 길잡이 판은 아니다
  const finish = { savePct: 0.04 } as TradeFinish;
  noteClose({ ...close, kind: 'close', finish });
  expect(state().profit).toMatchObject({ kind: 'close', certificate: false, finish: { savePct: 0.04 } });
  noteClose({ ...close, kind: 'close', finish, tutorial: true });
  expect(state().profit).toBeNull();
  noteClose({ ...close, kind: 'liq', tutorial: true });
  expect(state().profit).toBeNull();
});

it('녹화 형식은 지원하지만 실제 녹화가 실패하면 트랙을 정리하고 카드로 돌아간다', async () => {
  const stop = vi.fn();
  const captureStream = vi.fn(() => ({ getTracks: () => [{ stop }] }));
  vi.stubGlobal('document', { hidden: false });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('MediaRecorder', class {
    static isTypeSupported(mime: string) { return mime === 'video/mp4' || mime === 'video/webm;codecs=vp8'; }
    constructor() { throw new Error('인코더 없음'); }
  });
  const scene = { canvas: { captureStream }, complete: true } as unknown as Awaited<ReturnType<typeof replayCanvas>>;
  expect(await recordMovie(scene, new Date(), new AbortController().signal)).toBeNull();
  expect(stop).toHaveBeenCalledTimes(2);
});
