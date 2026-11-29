import { useLayoutEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useUI } from '../uiStore';
import { useProto } from './protoStore';
import { isNearLiq, claim, settleBar } from './model';
import { heroMood, tensionOf, type HeroMood } from './tension';
import { tradeNet } from './watch';
import { liveHistoryOf } from '../priceHistory';
import { afterDrag, DRAG_PX } from './home';
import { journeyOf } from './stops';
import { sendAway } from './watch';
import { comma } from '../../engine/util';
import { marketById } from '../../engine/data';
import { positionView, type PositionView } from '../vm/trade';
import { World } from './World';
import { C } from './art';
import { coinLogo } from './coins';
import { play } from './audio';
import { has } from '../../engine/skilltree';

const roeTxt = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(x).toFixed(1)}%`;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;


/** 열린 포지션 + 이 거래로 지금까지 늘거나 준 돈(net: 들어갈 때·나올 때 수수료 포함)과 그 비율(netRoe, 넣은 돈 대비 %).
 *  화면의 큰 숫자는 전부 이 값을 쓴다 — 시세만 본 손익(pnl·roe)은 수수료가 빠져 있어 200배에서는 "+1.3%"인데 닫으면 −15%였다(회차 2 에서 본 것). */
export type OpenPos = PositionView & { net: number; netRoe: number };
export function useOpenPositions(): OpenPos[] {
  const g = useGame((s) => s.g);
  return Object.keys(g.run.positions).map((m) => {
    const v = positionView(g, m);
    const raw = g.run.positions[m];
    if (!v || !raw) return null;
    const net = tradeNet(raw, v.back);
    return { ...v, net, netRoe: (net / Math.max(1, raw.margin0)) * 100 };
  }).filter((x): x is OpenPos => !!x);
}

/** 내 포지션 한 줄(판 맨 위에 고정, 접혀 있어도 보인다): 누르면 거래소의 그 종목으로 */
function PinRow({ p }: { p: OpenPos }) {
  const setTab = useProto((s) => s.setTab);
  const call = isNearLiq(p);
  const m = marketById[p.market];
  const net = p.net;
  const tn = tensionOf(p.liqDistPct, liveHistoryOf(p.market));
  return (
    <button className={'pr-pin' + (call ? ' call' : '') + (net >= 0 ? ' plus' : ' minus')} onClick={() => { useUI.getState().setTrade({ market: p.market }); setTab('phone'); }} aria-label={`내 포지션 ${m.name}, 거래소에서 보기`}>
      <span className="who">{coinLogo(p.market) ? <img className="coin logo" src={coinLogo(p.market)!} alt="" draggable={false} /> : <i className="coin" style={{ background: C.dtc }} />}{m.short ?? m.name}</span>
      <span className="dir"><b className={p.dir === 1 ? 'long' : 'short'}>{p.dir === 1 ? '롱 ▲' : '숏 ▼'}</b> {p.lev}배</span>
      <span className={'liq r-' + tn.reach} data-reach={tn.reach}><span className="lb">{call ? '청산 임박 ' : '청산까지 '}</span>{p.liqDistPct.toFixed(1)}%<i className="dots" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <u key={i} className={i < (call ? 5 : tn.dots) ? 'on' : ''} />)}</i></span>
      <span className="roe"><b>{net >= 0 ? '+' : '−'}{comma(Math.abs(Math.round(net)))}</b><small>{roeTxt(p.netRoe)}</small></span>
    </button>
  );
}

export function Lot() {
  const g = useGame((s) => s.g);
  const act = useGame((s) => s.act);
  const mapOpen = useProto((s) => !!s.everUnlocked.map);
  const waiting = useProto((s) => s.waiting);
  const open = useProto((s) => s.panelOpen);
  const setPanel = useProto((s) => s.setPanel);
  const pos = useOpenPositions();
  const run = g.run;
  const tradeLife = useProto((s) => s.tradeLife), claimWins = useProto((s) => s.claimWins), paidLife = useProto((s) => s.paidLife), closes = useProto((s) => s.closes);
  const jr = journeyOf({ tradeNet: tradeLife, claim: claim(g).total, settles: run.settleNo, paid: paidLife, claimWins });
  const near = pos.some((p) => isNearLiq(p));
  // 주인공의 몸: 가장 급한 포지션 하나가 정한다(굳는다 > 서성인다 > 들썩인다 > 폰만 본다)
  const RANK: HeroMood[] = ['idle', 'phone', 'hop', 'pace', 'frozen'];
  const mood = pos.reduce<HeroMood>((best, p) => {
    const m = heroMood({ hasPos: true, roe: p.netRoe, pnl: p.net, reach: tensionOf(p.liqDistPct, liveHistoryOf(p.market)).reach, nearLiq: isNearLiq(p) });
    return RANK.indexOf(m) > RANK.indexOf(best) ? m : best;
  }, 'idle');

  // 판이 덮는 높이: 머리(한 줄 또는 견줌 줄 + 포지션 줄) + 펴졌을 때 칸들. 움직이는 중이 아니라 다 움직인 뒤의 높이를 잰다(세상의 구도가 같이 미끄러진다).
  const headRef = useRef<HTMLDivElement>(null);
  const [cover, setCover] = useState(open ? 250 : 44);
  useLayoutEffect(() => {
    const measure = () => { const h = (headRef.current?.offsetHeight ?? 0); setCover((o) => (Math.abs(o - h) < 1 ? o : h)); };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    if (headRef.current) ro.observe(headRef.current);
    return () => ro.disconnect();
  }, [open, waiting, pos.length]);

  // 머리 줄: 누르면 접고 펴고, 위·아래로 끌어도 된다
  const drag = useRef<{ y: number; id: number } | null>(null);
  const dragged = useRef(false);
  const onDown = (e: React.PointerEvent) => { drag.current = { y: e.clientY, id: e.pointerId }; dragged.current = false; };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) < DRAG_PX) return; // 탭은 click 이 맡는다
    dragged.current = true;
    setPanel(afterDrag(dy, useProto.getState().panelOpen));
  };
  const onToggle = () => { if (dragged.current) { dragged.current = false; return; } play('ui_tap'); setPanel(!useProto.getState().panelOpen); };

  const sb = settleBar(g);
  const pnlOpen = pos.reduce((a, p) => a + p.net, 0);
  const left = mmss(Math.max(0, run.settleIn));
  // 여러 종목을 함께 들 때(U-47): 판 머리에는 청산이 가까운 둘만, 나머지는 한 줄로 묶는다(세상을 덮지 않게)
  const PIN_MAX = 2;
  const pinned = pos.length > PIN_MAX ? [...pos].sort((a, b) => a.liqDistPct - b.liqDistPct).slice(0, PIN_MAX) : pos;

  return (
    <div className={'pr-lot' + (open ? ' open' : '')} style={{ ['--cover' as string]: `${cover}px` }}>
      <World near={near} mood={mood} cover={cover} net={pos.length ? pnlOpen : null} />
      {open && <div className="pr-scrim" data-scrim onPointerDown={() => setPanel(false)} aria-hidden="true" />}
      <section className={'pr-panel' + (open ? ' open' : '')} data-panel={open ? 'open' : 'closed'} aria-label="다음 정산">
        <div ref={headRef} className="hd">
          {pinned.map((p) => has(g, 'A2')
            ? <div key={p.market} className="pr-pinwrap"><PinRow p={p} /><button className="buy on pinclose" data-pinclose onClick={() => { const r = act({ type: 'close', market: p.market }); play(r.ok ? 'ui_tap' : 'insufficient'); }}><span>포지션 청산</span></button></div>
            : <PinRow key={p.market} p={p} />)}
          {pos.length > pinned.length && (
            <button className="pr-pinmore" data-pinmore={pos.length - pinned.length} onClick={() => useProto.getState().setTab('phone')}>
              포지션 {pos.length - pinned.length}개 더, 거래소에서 보기
            </button>
          )}
          {waiting && (
            <div className="pr-wait" role="status" data-wait>
              <span>추심원이 문 앞에서 기다린다</span>
              {mapOpen && <button className="buy on" data-wait-go onClick={() => { useProto.getState().patch({ mapFocus: 'shark1' }); useProto.getState().setTab('map'); }}><span>사무소로 간다</span><small>조건 보기</small></button>}
              <button className="buy" data-wait-away onClick={sendAway}><span>돌려보낸다</span><small>이번 수금 연체</small></button>
            </div>
          )}
          <button className={'pr-strip sbar' + (sb.ok ? ' ok' : ' short') + (open ? ' full' : '')} data-strip data-sum data-sbar={sb.ok ? 'ok' : 'short'} data-hl={open ? 'bar' : 'strip'} aria-expanded={open}
            aria-label={(open ? '정산 내역 접기. ' : '정산 내역 펴기. ') + sb.text} onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }} onClick={onToggle}>
            <i className="grip" aria-hidden="true" />
            <span className="sb-row">
              <i className="chev">{open ? '▼\uFE0E' : '▲\uFE0E'}</i>
              <span className="sb-track" role="img" aria-label={sb.text}>
                {sb.cash >= 1 && <i className={'sb-carry' + (sb.over ? ' over' : '')} title="가진 돈" style={{ left: 0, width: `${sb.pct(sb.cash)}%` }} />}
                <u className="sb-due" data-due={sb.due} style={{ left: `${sb.pct(sb.due)}%` }} />
              </span>
              <b className="sb-end" data-left={Math.round(sb.left)}>{sb.ok ? <>이대로면 <em>+{comma(Math.round(sb.left))}</em> 남아요</> : <>이대로면 <em>{comma(Math.round(-sb.left))}</em> 모자라요</>}</b>
            </span>
            <span className="sb-sub">
              <span>{waiting ? '추심원이 문 앞에서 기다린다' : <>다음 수금 <b data-next>{left}</b></>}</span>
              {pos.length > 0 && <span className={'sb-pos ' + (pnlOpen >= 0 ? 'up' : 'down')} data-pospl={Math.round(pnlOpen)}>포지션 {pnlOpen >= 0 ? '+' : '−'}{comma(Math.abs(Math.round(pnlOpen)))} 별도</span>}
            </span>
            {open && (
              <>
                {/* 펴면 낼 돈의 내역(U-47): 이자와 생활비 */}
                <span className="sb-brk" data-brk>
                  <span><small>이자</small><b>{comma(sb.interest)}</b></span>
                  <span><small>생활비</small><b>{comma(sb.living)}</b></span>
                  <span className="sum"><small>낼 돈</small><b>{comma(sb.due)}</b></span>
                </span>
                {/* 이번 생의 길(U-41): 낸 돈과 거래가 벌어 온 돈 */}
                {(run.settleNo > 0 || closes > 0) && <span className="jr" data-journey="home">{jr.text}</span>}
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
}
