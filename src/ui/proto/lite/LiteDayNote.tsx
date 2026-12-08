import { useEffect, useRef, useState } from 'react';
import { marketDefs } from '../../../engine/data';
import { STOCK_UI, paperOwner } from '../../../engine/stockFx';
import { useGame } from '../../../store/gameStore';
import { useUI } from '../../uiStore';
import { dayBars, dayNoteOpen } from '../daynote';
import { refreshBusts, useBust } from '../bustNews';
import { useProto } from '../protoStore';
import { openBoard } from '../ranking';
import { Coin } from '../Trade';
import { play } from '../audio';
import { liteTrades, marketOpen, readFlyNotice, useLiteUnlock } from './liteUnlock';
import { coinArticles, composeEdition, hasNewsFeed } from './daynoteEdition';
import './daynote.css';

function printIssue() {
  const date = new Date();
  const trades = liteTrades();
  const markets = marketDefs.filter((m) => m.tradable && marketOpen(m.id, trades));
  const bars = Object.fromEntries(markets.map((m) => [m.id, dayBars(m.id)]));
  const coins = hasNewsFeed(useGame.getState().net) ? coinArticles(markets, bars, date.getTime()) : [];
  return { date, coins, fly: useLiteUnlock.getState().flyNotice === 'pending' };
}

export function LiteDayNote() {
  const [issue] = useState(printIssue);
  const bust = useBust((s) => s.rows[0]);
  // 숲속 증권: 도토리일보의 대주주면 머리에 사주의 이름이, 맨 아래에 내가 적은 한 줄이 실린다
  const g = useGame((s) => s.g);
  const owner = paperOwner(g.run);
  const ad = owner ? g.family.stockBadges?.paperAd : undefined;
  const cluster = useBust((s) => s.cluster);
  const articles = composeEdition(issue.coins, issue.fly, bust, issue.date, cluster, Date.now());
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (issue.fly) readFlyNotice();
    void refreshBusts();
    const opener = document.activeElement;
    paper.current?.focus();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus(); };
  }, [issue]);

  function openArticle(id: string) {
    play('ui_tap');
    dayNoteOpen(false);
    if (id === 'bust') openBoard();
    else {
      useUI.getState().setTrade({ market: id });
      useProto.getState().setTab('phone');
    }
  }

  return (
    <div className="pr-notice dn-edition" data-daynote-sheet role="dialog" aria-modal="true" aria-labelledby="dn-title"
      onClick={() => dayNoteOpen(false)} onKeyDown={(e) => {
        if (e.key === 'Escape') { e.stopPropagation(); dayNoteOpen(false); }
        if (e.key !== 'Tab') return;
        const buttons = paper.current?.querySelectorAll('button');
        if (!buttons?.length) return;
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === paper.current)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }}>
      <div className="box dn-paper" ref={paper} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <header className="dn-masthead">
          <h2 id="dn-title">도토리일보</h2>
          {owner && <small className="dn-owner" data-daynote-owner>{STOCK_UI.paperOwner}</small>}
          <time dateTime={issue.date.toLocaleDateString('sv-SE')}>숲력 {issue.date.getMonth() + 1}월 {issue.date.getDate()}일</time>
        </header>
        {articles.map((a) => {
          const price = a.section === '시세';
          const event = a.id === 'fly-festival';
          const link = price || a.id === 'bust';
          return (
            <article key={a.id} className={'dn-story' + (event ? ' dn-festival' : '')} data-article={a.id}>
              <span className="dn-section">{(price || event) && <Coin id={event ? 'FLY' : a.id} size={20} />}{a.section}</span>
              <h3>{link ? <button onClick={() => openArticle(a.id)} aria-label={a.title + (price ? ', 거래소 열기' : ', 전광판 열기')}>{a.title}<span aria-hidden="true">›</span></button> : a.title}</h3>
              <p>{a.body}</p>
            </article>
          );
        })}
        {ad && <p className="dn-ad" data-daynote-ad>{STOCK_UI.adLine.replace('{text}', () => ad)}</p>}
        <button className="buy on wide" data-daynote-ok onClick={() => dayNoteOpen(false)}><span>신문 접기</span></button>
      </div>
    </div>
  );
}
