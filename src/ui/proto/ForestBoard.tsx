// 숲 게시판의 회원 등급과 지금 판을 든 단타방 손님들.
import { useGame } from '../../store/gameStore';
import { useProto, type Who } from './protoStore';
import { positionHolders } from './rivals';
import { useLiteOpen } from './lite/liteUnlock';
import { rankOfRun, tierTable } from './frxRank';
import { marketById } from '../../engine/data';
import { sprite, type SpriteId } from './sprites';
import { play } from './audio';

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
  const { rivals: roomOpen } = useLiteOpen();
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
