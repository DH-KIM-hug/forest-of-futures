import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto } from './protoStore';
import { canSend, cardFile, cardTitle, lossCard, renderCard, resultName, shareTrade, signedAcorns, type CardData } from './shareCard';
import { recordMovie, replayCanvas } from './tradeMovie';
import { play } from './audio';
import { isLite } from './config';
import { useBeatOver } from './CutIn';
import './tradeShare.css';

function dismiss(p: CardData) {
  const state = useProto.getState();
  if (state.profit === p) state.patch({ profit: state.profitQueue[0] ?? null, profitQueue: state.profitQueue.slice(1) });
}

export function ProfitPrompt() {
  const p = useProto(s => s.profit);
  const talking = useProto(s => s.scenes.length > 0);
  const away = useProto(s => !!s.away);
  const over = useGame(s => s.g.run.over);
  const near = useProto(s => s.nearLiq);
  const free = useBeatOver();
  if (!p || (!over && (talking || near || away)) || !free) return null;
  return <Preview key={p.closes + ':' + p.market} p={p} />;
}

type Picture = { file: File; url: string };
type Files = { certificate: Picture; last: Picture; movie: File | null; ready: boolean };

function Preview({ p }: { p: CardData }) {
  const [files, setFiles] = useState<Files | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [expanded, setExpanded] = useState(false);
  const firstPage = !p.kind || p.certificate || lossCard(p) ? 'certificate' : 'last';
  const [page, setPage] = useState<'certificate' | 'last'>(firstPage);
  const [attempt, setAttempt] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const tab = useProto(s => s.tab);
  const title = firstPage === 'last' ? '거래 일지' : cardTitle(p);
  const replay = !!p.kind;

  useLayoutEffect(() => {
    const el = box.current;
    const chart = !isLite && tab === 'phone' && document.querySelector('.pt-chart');
    if (!el) return;
    const root = el.offsetParent;
    el.style.top = chart && root ? 'auto' : '';
    el.style.bottom = chart && root ? `${root.getBoundingClientRect().bottom - chart.getBoundingClientRect().bottom + 2}px` : '';
  });
  useEffect(() => {
    const controller = new AbortController();
    const urls: string[] = [];
    const picture = async (cv: HTMLCanvasElement, label: string): Promise<Picture> => {
      const file = await cardFile(cv, p.date, label);
      if (controller.signal.aborted) throw new Error('닫힘');
      const url = URL.createObjectURL(file);
      urls.push(url);
      return { file, url };
    };
    async function prepare() {
      const cv = await renderCard(p);
      if (controller.signal.aborted) return;
      if (!replay || p.certificate) (window as Window & { __lastCard?: string }).__lastCard = cv.toDataURL('image/png');
      const certificate = await picture(cv, lossCard(p) ? '청산확인' : '수익인증');
      const scene = replay ? await replayCanvas(p, cv) : null;
      const last = scene ? await picture(scene.canvas, '마지막장면') : certificate;
      const recordable = scene?.complete && typeof navigator.share === 'function' && typeof navigator.canShare === 'function';
      const initial = { certificate, last, movie: null, ready: !recordable };
      setFiles(initial);
      if (!recordable) return;
      const movie = await recordMovie(scene, p.date, controller.signal, canSend);
      if (!controller.signal.aborted) setFiles({ ...initial, movie, ready: true });
    }
    prepare().catch(() => { if (!controller.signal.aborted) setNote('카드를 그리지 못했어요'); });
    return () => { controller.abort(); urls.forEach(url => URL.revokeObjectURL(url)); };
  }, [p, replay, attempt]);

  useEffect(() => {
    if (!files?.ready || busy || expanded || note) return;
    const t = window.setTimeout(() => dismiss(p), 15000);
    return () => clearTimeout(t);
  }, [files?.ready, busy, expanded, note, p]);

  const save = async (picture?: Picture) => {
    if (!files || busy) return;
    setBusy(true);
    const waiting = window.setTimeout(() => setNote('공유 창을 열었어요'), 10000);
    try {
      const result = await shareTrade((picture ?? files.last).file, replay ? '선물의 숲 거래 일지' : title, picture ? null : files.movie);
      if (result !== 'cancelled') play('shutter');
      setNote(result === 'shared' ? '자랑했어요' : result === 'downloaded' ? '카드를 저장했어요' : '보내지 않았어요');
    } catch { setNote('보내지 못했어요'); }
    finally { clearTimeout(waiting); setBusy(false); }
  };
  const open = () => { dialog.current?.showModal(); setExpanded(true); };
  const heading = lossCard(p) ? resultName(p.kind) + ' 확인서' : p.certificate || !replay ? title + ' 나왔어요' : resultName(p.kind);
  return <div ref={box} className={'pr-profit trade-share' + (p.gold ? ' gold' : '')} data-gold={p.gold ? '1' : undefined} role="dialog" aria-label={title}>
    {files && <button className="share-thumb" onClick={open} aria-label="카드 펼치기">
      <img className="th" src={files[firstPage].url} alt={title} data-card-thumb />
    </button>}
    <div className="tx"><b role="status">{note || heading}</b><small>{p.coin} {p.dir === 1 ? '롱' : '숏'} {p.lev}배</small><strong className={p.pnl < 0 ? 'down' : 'up'}>{signedAcorns(p.pnl)}</strong></div>
    <div className="bt">
      {!files && note ? <button onClick={() => { setNote(''); setAttempt(attempt + 1); }}>다시 그리기</button> :
        !note && <button className="yes" data-brag disabled={!files?.ready || busy} onClick={() => save()}>{busy ? '보내는 중' : files?.ready ? '자랑하기' : '그리는 중'}</button>}
      <button className="no" onClick={() => dismiss(p)}>{note ? '닫기' : '건너뛰기'}</button>
    </div>
    <dialog ref={dialog} className="trade-share-sheet" aria-label="카드 펼쳐 보기" onClose={() => setExpanded(false)}>
      {files && <>
        {firstPage === 'certificate' && replay && <div className="share-pages">
          <button aria-pressed={page === 'certificate'} onClick={() => setPage('certificate')}>{lossCard(p) ? '확인서' : '인증서'}</button>
          <button aria-pressed={page === 'last'} onClick={() => setPage('last')}>마지막 장면</button>
        </div>}
        <img src={files[page].url} alt={page === 'last' ? '거래 마지막 장면' : title} />
        <div className="share-actions"><button className="yes" disabled={busy} onClick={() => { dialog.current?.close(); void save(files[page]); }}>카드 자랑하기</button><button onClick={() => dialog.current?.close()}>접기</button></div>
      </>}
    </dialog>
  </div>;
}
