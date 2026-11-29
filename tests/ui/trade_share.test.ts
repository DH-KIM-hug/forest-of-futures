import { afterEach, expect, it, vi } from 'vitest';
import { shareTrade } from '../../src/ui/proto/shareCard';
import { HOLD_MS, playMs, recordMovie, replayCanvas } from '../../src/ui/proto/tradeMovie';

afterEach(() => vi.unstubAllGlobals());
const png = new File(['카드'], '거래.png', { type: 'image/png' });
const video = new File(['영상'], '거래.mp4', { type: 'video/mp4' });
const payload = (file: File) => ({ files: [file], title: '숲' });

it('한 분은 3초로, 긴 판도 마지막 1초까지 6초 안에 담는다', () => {
  expect(playMs(60)).toBe(3000);
  expect(playMs(86400) + HOLD_MS).toBe(6000);
});

it('파일을 보낼 수 있으면 영상 하나를 보내고 전송 실패 때만 PNG를 보낸다', async () => {
  const share = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { canShare: () => true, share });
  await shareTrade(png, '숲', video);
  expect(share.mock.calls).toEqual([[payload(video)]]);
  share.mockClear().mockRejectedValueOnce(new Error());
  await shareTrade(png, '숲', video);
  expect(share.mock.calls).toEqual([[payload(video)], [payload(png)]]);
});

it('영상 공유 미지원은 PNG 한 장으로 바로 공유한다', async () => {
  const share = vi.fn();
  vi.stubGlobal('navigator', { canShare: ({ files }: ShareData) => files?.[0] === png, share });
  expect(await shareTrade(png, '숲', video)).toBe('shared');
  expect(share.mock.calls).toEqual([[payload(png)]]);
});

it('공유 취소 뒤에는 PNG를 보내거나 저장하지 않는다', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('취소', 'AbortError'));
  vi.stubGlobal('navigator', { canShare: () => true, share });
  expect(await shareTrade(png, '숲', video)).toBe('cancelled');
  expect(share).toHaveBeenCalledTimes(1);
});

it('녹화 미지원이나 불완전한 거래는 영상을 만들지 않는다', async () => {
  const scene = { canvas: {}, complete: true } as ReturnType<typeof replayCanvas>;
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
  const scene = { canvas: { captureStream }, complete: true } as unknown as ReturnType<typeof replayCanvas>;
  expect(await recordMovie(scene, new Date(), new AbortController().signal)).toBeNull();
  expect(stop).toHaveBeenCalledTimes(2);
});
