// 숲 게시판(U-56, 회차 15): FRX 의뢰판 · 숲 단타방 · 트로피 장. 거래소의 「의뢰」 줄과 집 벽의 붉은 쪽지, 액자에서 연다.
import { useEffect, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto, type Who } from './protoStore';
import { questById, QUESTS, GUST_QUEST, progText, tipOf, stakeMin } from './quests';
import { RIVALS, rivalById, roeOf, standings } from './rivals';
import { TROPHIES, loadTrophies, onTrophies } from './trophies';
import { rankOfRun, goalText, rankFeeText, tierTable } from './frxRank';
import { claim } from './model';
import { tipRoom } from '../../engine/questTip';
import { flySecOf } from './flyWind';
import { marketById } from '../../engine/data';
import { comma } from '../../engine/util';
import { sprite, type SpriteId } from './sprites';
import { play } from './audio';
import { useUI } from '../uiStore';
import { bustHeadline, refreshBusts, useBust } from './bustNews';
import { openBoard } from './ranking';

const FACE: Partial<Record<Who, SpriteId>> = { raccoon: 'cRaccoon', weasel: 'cWeasel', owl: 'cOwl', viper: 'cViper', boss: 'cBoss', collector: 'cCollector' };
export function Face({ who, off = false, size = 34 }: { who: Who; off?: boolean; size?: number }) {
  const sp = FACE[who] ? sprite(FACE[who]!) : null;
  return (
    <span className={'fb-face' + (off ? ' off' : '') + (who === 'news' ? ' news' : '')} style={{ width: size, height: size }} aria-hidden="true">
      {sp ? <img src={sp.src} alt="" draggable={false} /> : <b>호외</b>}
    </span>
  );
}
const sgn = (x: number) => (x >= 0 ? '+' : '−') + comma(Math.abs(Math.round(x)));
const mName = (id: string) => marketById[id]?.short ?? marketById[id]?.name ?? id;
export const forestOpen = (tab: 'quest' | 'rival' | 'trophy' | 'rank') => { play('ui_tap'); useProto.getState().patch({ forest: tab }); };

export function ForestBoard() {
  const tab = useProto((s) => s.forest);
  const quests = useProto((s) => s.quests);
  const rivals = useProto((s) => s.rivals);
  const log = useProto((s) => s.rivalLog);
  const tradeLife = useProto((s) => s.tradeLife);
  const best = useProto((s) => s.frxBest);
  const g = useGame((s) => s.g);
  const [, bump] = useState(0);
  useEffect(() => onTrophies(() => bump((k) => k + 1)), []);
  if (!tab) return null;
  const close = () => useProto.getState().patch({ forest: null });
  const set = (t: 'quest' | 'rival' | 'trophy' | 'rank') => { play('ui_tap'); useProto.getState().patch({ forest: t }); };
  const rk = rankOfRun(g.run, best);
  const cl = claim(g).total;
  const room = tipRoom(g);
  const tipW = (q: { tip: number }) => (room > 0 ? `사례금 ${comma(Math.min(room, tipOf(q, cl)))}` : '사례금 끝');
  const fs = flySecOf(g.run);
  const book = loadTrophies();
  const have = TROPHIES.filter((t) => book[t.id]).length;
  return (
    <div className="pr-notice pr-forest" role="dialog" aria-label="숲 게시판" data-forest={tab} onClick={close}>
      <div className="box" onClick={(e) => e.stopPropagation()}>
        <div className="fb-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'rank'} className={tab === 'rank' ? 'on' : ''} data-fb-tab="rank" onClick={() => set('rank')}>등급</button>
          <button role="tab" aria-selected={tab === 'quest'} className={tab === 'quest' ? 'on' : ''} data-fb-tab="quest" onClick={() => set('quest')}>의뢰판</button>
          <button role="tab" aria-selected={tab === 'rival'} className={tab === 'rival' ? 'on' : ''} data-fb-tab="rival" onClick={() => set('rival')}>단타방</button>
          <button role="tab" aria-selected={tab === 'trophy'} className={tab === 'trophy' ? 'on' : ''} data-fb-tab="trophy" onClick={() => set('trophy')}>트로피 {have}</button>
        </div>
        {tab === 'rank' && (
          <div className="fb-body" data-fb="rank">
            <p className="sub">거래액이나 예탁금, 둘 중 하나만 넘어도 올라요. 한 번 오른 등급은 이번 생 동안 지켜요.</p>
            <div className="fb-tier-list" role="table" aria-label="FRX 회원 등급">
              {tierTable(rk.r).map((t) => (
                <div key={t.r} className={'fb-tier-row' + (t.r === rk.r ? ' now' : '')} role="row" data-fb-tier-row={t.r}>
                  <b>{t.name}{t.r === rk.r && <small>지금</small>}</b>
                  <span className="cond">{t.cond}</span>
                  <span className="fee">수수료 {t.fee}{t.save && <small>{t.save}</small>}</span>
                </div>
              ))}
            </div>
            <p className="fb-foot">전설 다음부터는 문턱이 두 배씩 올라가요.</p>
          </div>
        )}
        {tab === 'quest' && (
          <div className="fb-body" data-fb="quest">
            <div className="fb-tier" data-fb-tier={rk.r}>
              <b>FRX {rk.name} 회원, {rankFeeText(rk.r)}</b>
              <span className="ms"><span>예탁금 <b data-fb-dep>{comma(rk.dep)}</b></span><span>거래액 <b data-fb-vol>{comma(rk.vol)}</b></span></span>
              <small data-fb-goal>{goalText(rk)}</small>
            </div>
            {!quests && <p className="sub">첫 거래를 끝내면 의뢰가 붙는다.</p>}
            {quests?.gust && !quests.gust.done && (
              <div className="fb-q gust" data-fbq="gust">
                <Face who="news" />
                <div className="tx"><small>{GUST_QUEST.name}{fs !== null ? `, 남은 ${Math.max(1, Math.ceil((quests.gust.endsAt - fs) / 60))}분` : ''}</small><b>{GUST_QUEST.title}</b><i>「{GUST_QUEST.line}」</i></div>
                <em className="rw"><small className="tip" data-tip>{tipW(GUST_QUEST)}</small></em>
              </div>
            )}
            {quests?.slots.map((s) => { const q = questById[s.id]; if (!q) return null; return (
              <div key={s.id} className="fb-q" data-fbq={s.id}>
                <Face who={q.who} />
                <div className="tx"><small>{q.name}</small><b>{q.title}</b><i>「{q.line}」</i>
                  <span className="bar" aria-hidden="true"><u style={{ width: `${(s.prog / q.need) * 100}%` }} /></span>
                </div>
                <em className="rw">{progText(s, q)}<small className="tip" data-tip>{tipW(q)}</small></em>
              </div>
            ); })}
            {quests && <p className="fb-foot" data-fb-stake>증거금 {comma(stakeMin(cl))} 이상으로 건 거래만 의뢰에 쳐 줘요.</p>}
          </div>
        )}
        {tab === 'rival' && (
          <div className="fb-body" data-fb="rival">
            {!rivals ? <p className="sub">첫 거래를 끝내면 단타방에 들어간다.</p> : (() => {
              const rows = standings(rivals, tradeLife, g.run.prices);
              return (
                <>
                  <div className="fb-rank" role="table">
                    {rows.map((r, i) => { const d = rivalById[r.id]; const o = d ? rivals.r[r.id] : null; const p = o?.pos; const px = p ? g.run.prices[p.market] : 0; return (
                      <div key={r.id} className={'fb-row' + (r.me ? ' me' : '')} role="row" data-fbr={r.id}>
                        <i className="no">{i + 1}</i>
                        {d ? <Face who={d.who} size={28} /> : <span className="fb-face me" style={{ width: 28, height: 28 }}><img src={sprite('heroHappy')!.src} alt="" /></span>}
                        <span className="nm">{r.name}<small>{d && o ? (p ? `${mName(p.market)} ${p.dir === 1 ? '롱' : '숏'} ${p.lev}배 ${px ? (roeOf(p, px) >= 0 ? '+' : '−') + Math.abs(roeOf(p, px)).toFixed(0) + '%' : ''}` : `쉬는 중${o.busts ? `, 파산 ${o.busts}번` : ''}`) : '다로미'}</small></span>
                        <b className={r.pnl >= 0 ? 'up' : 'down'}>{sgn(r.pnl)}</b>
                      </div>
                    ); })}
                  </div>
                  <div className="fb-log">
                    {log.slice(0, 6).map((e, i) => { const d = rivalById[e.id]; return (
                      <p key={e.at + e.id + i} className={'lg ' + e.kind}><b>{d.name}</b> {e.kind === 'open' ? `${mName(e.market)} ${e.dir === 1 ? '롱' : '숏'} ${e.lev}배 진입` : e.kind === 'liq' ? `${mName(e.market)} ${e.lev}배 청산 ${sgn(e.pnl)}` : e.kind === 'bust' ? '파산' : `${mName(e.market)} ${e.lev}배 ${e.pnl >= 0 ? '익절' : '손절'} ${sgn(e.pnl)}`}<i>「{e.line}」</i></p>
                    ); })}
                    {log.length === 0 && <p className="sub">아직 조용하다. 다들 눈치를 본다.</p>}
                  </div>
                </>
              );
            })()}
          </div>
        )}
        {tab === 'trophy' && (
          <div className="fb-body" data-fb="trophy">
            <p className="fb-lead">{have} / {TROPHIES.length}</p>
            <div className="fb-tro">
              {TROPHIES.map((t) => { const on = !!book[t.id]; return (
                <button key={t.id} className={'tro' + (on ? ' on' : '')} data-tro={t.id} data-have={on ? 1 : 0} onClick={() => { play('ui_tap'); }} aria-label={on ? t.name : `잠김, ${t.how}`}>
                  <Face who={t.who} off={!on} size={30} />
                  <b>{on ? t.name : '???'}</b>
                  <small>{t.how}</small>
                </button>
              ); })}
            </div>
          </div>
        )}
        <button className="buy on wide" data-forest-ok onClick={close}><span>접는다</span></button>
      </div>
    </div>
  );
}

/** 거래소의 한 줄: 맨 앞 의뢰(또는 돌풍 특보)와 단타방 순위. 방금 라이벌의 일이 있으면 그것을 */
export function ForestLine() {
  const quests = useProto((s) => s.quests);
  const rivals = useProto((s) => s.rivals);
  const log = useProto((s) => s.rivalLog);
  const tradeLife = useProto((s) => s.tradeLife);
  const prices = useGame((s) => s.g.run.prices);
  const tick = useGame((s) => s.g.run.tick);
  const ui = useUI((s) => s.trade.market);
  const busts = useBust((st) => st.rows);
  // U-59 「오늘 망한 자들」: 2분에 한 번 받아 두고, 1분에 9초쯤 진짜 사람의 파산 소식을 띄운다
  useEffect(() => { void refreshBusts(); }, [Math.floor(tick / 120)]);
  if (!quests) return null;
  const bustNow = busts.length && tick % 60 < 9 ? busts[Math.floor(tick / 60) % busts.length] : null;
  const fresh = log.find((e) => tick - e.at <= 8 && e.kind !== 'open' && (e.market === ui || e.kind === 'bust'));
  const gust = quests.gust && !quests.gust.done;
  const s0 = quests.slots[0];
  const q = gust ? GUST_QUEST : questById[s0?.id];
  const rows = rivals ? standings(rivals, tradeLife, prices) : [];
  const myRank = rows.findIndex((r) => r.me) + 1;
  return (
    <div className="pt-forest" data-forestline>
      {bustNow && !log.find((e) => tick - e.at <= 8 && e.kind !== 'open') ? (
        <button className="fq ev bust" data-fl-bust onClick={() => { play('ui_tap'); openBoard(); }}>
          <Face who="news" size={20} /><span><em>오늘 망한 자들</em>{bustHeadline(bustNow)}</span>
        </button>
      ) : fresh ? (
        <button className={'fq ev ' + fresh.kind} data-fl-ev={fresh.kind} onClick={() => forestOpen('rival')}>
          <Face who={rivalById[fresh.id].who} size={20} /><span><b>{rivalById[fresh.id].name}</b> {fresh.kind === 'liq' ? `${fresh.lev}배 청산` : fresh.kind === 'bust' ? '파산' : fresh.pnl >= 0 ? `${fresh.lev}배 익절` : `${fresh.lev}배 손절`} 「{fresh.line}」</span>
        </button>
      ) : q ? (
        <button className={'fq' + (gust ? ' gust' : '')} data-fl-q={gust ? 'gust' : s0.id} onClick={() => forestOpen('quest')}>
          <Face who={q.who} size={20} /><span><em>{gust ? '돌풍 의뢰' : '의뢰'}</em>{q.title}</span><b className="pg">{gust ? '사례금' : `${progText(s0, q)}`}</b>
        </button>
      ) : null}
      {rivals && <button className="fr" data-fl-rank={myRank} onClick={() => forestOpen('rival')} aria-label={`숲 단타방 ${myRank}위`}>단타방 <b>{myRank}위</b></button>}
    </div>
  );
}

export const RIVAL_COUNT = RIVALS.length;
export const QUEST_COUNT = QUESTS.length;
