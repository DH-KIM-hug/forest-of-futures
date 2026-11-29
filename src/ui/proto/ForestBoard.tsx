// 숲 게시판의 회원 등급과 지금 판을 든 단타방 손님들.
import { useEffect } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto, type Who } from './protoStore';
import { positionHolders, rivalById } from './rivals';
import { isLite } from './config';
import { useLiteOpen } from './lite/liteUnlock';
import { rankOfRun, tierTable } from './frxRank';
import { marketById } from '../../engine/data';
import { sprite, type SpriteId } from './sprites';
import { play } from './audio';
import { useUI } from '../uiStore';
import { bustHeadline, refreshBusts, useBust } from './bustNews';
import { openBoard } from './ranking';

const FACE: Partial<Record<Who, SpriteId>> = { hero: 'heroHappy', raccoon: 'cRaccoon', weasel: 'cWeasel', owl: 'cOwl', viper: 'cViper', boss: 'cBoss', collector: 'cCollector' };
export function Face({ who, size = 34 }: { who: Who; size?: number }) {
  const sp = FACE[who] ? sprite(FACE[who]!) : null;
  return (
    <span className={'fb-face' + (who === 'hero' ? ' me' : '') + (who === 'news' ? ' news' : '')} style={{ width: size, height: size }} aria-hidden="true">
      {sp ? <img src={sp.src} alt="" draggable={false} /> : <b>호외</b>}
    </span>
  );
}
const mName = (id: string) => marketById[id]?.short ?? marketById[id]?.name ?? id;
export const forestOpen = (tab: 'rival' | 'rank') => { play('ui_tap'); useProto.getState().patch({ forest: tab }); };

export function ForestBoard() {
  const tab = useProto((s) => s.forest);
  const rivals = useProto((s) => s.rivals);
  const { rivals: roomOpen } = useLiteOpen(isLite);
  const best = useProto((s) => s.frxBest);
  const g = useGame((s) => s.g);
  if (!tab) return null;
  const close = () => useProto.getState().patch({ forest: null });
  const rk = rankOfRun(g.run, best);
  const members = tab === 'rival' && roomOpen ? positionHolders(rivals, g.run.positions, g.run.prices) : [];
  return (
    <div className="pr-notice pr-forest" role="dialog" aria-label="숲 게시판" data-forest={tab} onClick={close}>
      <div className="box" onClick={(e) => e.stopPropagation()}>
        <div className="fb-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'rank'} className={tab === 'rank' ? 'on' : ''} data-fb-tab="rank" onClick={() => forestOpen('rank')}>등급</button>
          {roomOpen && <button role="tab" aria-selected={tab === 'rival'} className={tab === 'rival' ? 'on' : ''} data-fb-tab="rival" onClick={() => forestOpen('rival')}>단타방</button>}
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
        {tab === 'rival' && roomOpen && (
          <div className="fb-body" data-fb="rival">
            {members.length === 0 ? <p className="sub">다들 관망 중이다.</p> : (
              <ul className="fb-members" aria-label="지금 판을 든 손님">
                {members.map(({ id, who, name, positions }) => (
                  <li key={id} className={'fb-row' + (id === 'me' ? ' me' : '')} data-fbr={id}>
                    <Face who={who} size={32} />
                    <div className="nm">{name}
                      {positions.map((p) => (
                        <div className="fb-position" key={p.market}>
                          <span>{mName(p.market)} {p.dir === 1 ? '롱' : '숏'} {p.lev}배</span>
                          {p.roe !== null && <b className={p.roe >= 0 ? 'up' : 'down'}>{p.roe >= 0 ? '+' : '−'}{Math.abs(p.roe).toFixed(1)}%</b>}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <button className="buy on wide" data-forest-ok onClick={close}><span>닫기</span></button>
      </div>
    </div>
  );
}

/** 거래소의 한 줄: 방금 라이벌의 일과 단타방 입구 */
export function ForestLine() {
  const rivals = useProto((s) => s.rivals);
  const log = useProto((s) => s.rivalLog);
  const tick = useGame((s) => s.g.run.tick);
  const ui = useUI((s) => s.trade.market);
  const busts = useBust((st) => st.rows);
  // U-59 「오늘 망한 자들」: 2분에 한 번 받아 두고, 1분에 9초쯤 진짜 사람의 파산 소식을 띄운다
  useEffect(() => { void refreshBusts(); }, [Math.floor(tick / 120)]);
  if (!rivals) return null;
  const bustNow = busts.length && tick % 60 < 9 ? busts[Math.floor(tick / 60) % busts.length] : null;
  const fresh = log.find((e) => tick - e.at <= 8 && e.kind !== 'open' && (e.market === ui || e.kind === 'bust'));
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
      ) : null}
      <button className="fr" onClick={() => forestOpen('rival')}>단타방</button>
    </div>
  );
}
