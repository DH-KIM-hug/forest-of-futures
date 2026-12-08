// 폰 문자함(재미 확장 3단계, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 「통합 UI 그릇」): 돌발 딜 문자와 리딩방이 한 그릇에 온다.
// - 머리의 봉투(InboxIcon, 거래 탭 밖): 안 읽은 것이 있으면 빨간 점
// - 거래 탭의 시세 줄(InboxMark): 새 소식이 오면 얇은 띠가 6초 펼쳐졌다가 작은 봉투로 접힌다. 차트, 다로미, 주문 단추는 덮지 않고 줄도 밀지 않는다
// - 문자함(PhoneInbox): 눌렀을 때만 열리는 아래쪽 장. 위쪽의 차트는 그대로 보이고, 든 판의 손익이 머리에 적힌다. 시계는 멈추지 않는다
// 규칙과 글은 엔진(engine/inbox.ts, engine/leadroom.ts). 여기는 그리고, 단추를 엔진에 넘긴다.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { dealLog, dealView, DEAL_META, type DealLogView, type DealView } from '../../../engine/inbox';
import { LEAD, leadView } from '../../../engine/leadroom';
import { comma } from '../../../engine/util';
import { useGame } from '../../../store/gameStore';
import { play } from '../audio';
import { houseText } from '../house';
import { useOpenPositions } from '../openPositions';
import { Envelope, Face } from './InboxFace';
import { INBOX_STRIP_MS, closeInbox, inboxBadge, openInbox, setInboxTab, useInbox } from './inboxUi';
import { LeadRoom } from './LeadRoom';
import './phoneInbox.css';

/** 보낸 이의 이름. 거래소는 다로미가 대주주면 「다로미 거래소」다(house.ts) */
const sender = (name: string): string => houseText(name, useGame.getState().g.run);
/** 지난 문자에 남는 짧은 말(받지 않은 것) */
const OLD_WORD: Record<string, string> = { no: '거절', expired: '놓침' };

function OldDeal({ o }: { o: DealLogView }) {
  return (
    <li className="pi-old" data-deal-old={o.id} data-result={o.result}>
      <Face who={o.from} size={24} />
      <b>{sender(o.fromName)}</b>
      <span>{o.text || `${o.title}, ${OLD_WORD[o.result] ?? ''}`}</span>
    </li>
  );
}

function DealCard({ d }: { d: DealView }) {
  const answer = (accept: boolean) => {
    const r = useGame.getState().act({ type: 'deal', id: d.id, accept });
    play(!accept ? 'ui_tap' : r.ok ? 'buy' : 'insufficient');
  };
  return (
    <article className="pi-deal" data-deal={d.id}>
      <header><Face who={d.from} size={40} /><div><small>{sender(d.fromName)}</small><h3>{d.title}</h3></div></header>
      {d.lines.map((t) => <p key={t}>{t}</p>)}
      <i className="pi-left" aria-hidden="true" style={{ width: `${Math.min(100, (d.leftSec / DEAL_META.expireSec) * 100)}%` }} />
      <div className="pi-btns">
        <button type="button" data-deal-yes disabled={!d.ok} onClick={() => answer(true)}>{d.yes}</button>
        <button type="button" className="sub" data-deal-no onClick={() => answer(false)}>{d.no}</button>
      </div>
    </article>
  );
}

function SmsPane({ deal, log }: { deal: DealView | null; log: DealLogView[] }) {
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (deal?.unread) useGame.getState().act({ type: 'inboxRead', what: 'deal' });
  }, [deal?.unread]);
  useEffect(() => { const el = list.current; if (el) el.scrollTop = el.scrollHeight; }, [deal?.id, log.length]);
  return (
    <div className="pi-sms" ref={list} data-sms>
      {log.length > 0 && <ul>{log.slice(-5).map((o, i) => <OldDeal key={i} o={o} />)}</ul>}
      {deal ? <DealCard d={deal} /> : log.length === 0 ? <p className="pi-empty">온 문자가 없다.</p> : null}
    </div>
  );
}

/** 문자함. 눌렀을 때만 열린다(머리의 봉투, 거래 탭의 띠). 엔딩이 오면 저절로 닫힌다 */
export function PhoneInbox() {
  const open = useInbox((s) => s.open);
  const tab = useInbox((s) => s.tab);
  const g = useGame((s) => s.g);
  const held = useOpenPositions();
  const gone = g.run.over || !!g.pendingEnding;
  useEffect(() => { if (open && gone) closeInbox(); }, [open, gone]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeInbox(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [open]);
  if (!open || gone) return null;
  const deal = dealView(g), lead = leadView(g), log = dealLog(g);
  const show = lead && tab === 'room' ? 'room' : 'sms';
  const net = held.reduce((a, p) => a + p.net, 0);
  const pick = (t: 'sms' | 'room') => { play('ui_tap'); setInboxTab(t); };
  return (
    <div className="pi-back" data-inbox={show} onClick={closeInbox}>
      <section className="pi-sheet" role="dialog" aria-modal="true" aria-label="문자함" onClick={(e) => e.stopPropagation()}>
        <header className="pi-head">
          {lead ? (
            <div className="pi-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={show === 'sms'} data-inbox-tab="sms" onClick={() => pick('sms')}>문자{deal?.unread && <i className="dot" />}</button>
              <button type="button" role="tab" aria-selected={show === 'room'} data-inbox-tab="room" onClick={() => pick('room')}>{LEAD.ui.tab}{lead.unread > 0 && show !== 'room' && <i className="dot" />}</button>
            </div>
          ) : <b className="pi-title">문자</b>}
          {/* 든 판이 있으면 손익을 여기서도 본다(문자를 읽다가 청산선을 놓치지 않게) */}
          {held.length > 0 && <span className={'pi-pos ' + (net >= 0 ? 'up' : 'down')} data-inbox-pos={Math.round(net)}>{net >= 0 ? '+' : '−'}{comma(Math.abs(Math.round(net)))}</span>}
          <button type="button" className="pi-x" data-inbox-close onClick={() => { play('ui_tap'); closeInbox(); }}>닫기</button>
        </header>
        {show === 'room' && lead ? <LeadRoom lead={lead} /> : <SmsPane deal={deal} log={log} />}
      </section>
    </div>
  );
}

/** 머리의 봉투(거래 탭 밖). 문자가 한 통이라도 왔거나 방에 초대받은 뒤에 칸이 생긴다 */
export function InboxIcon() {
  const b = inboxBadge(useGame((s) => s.g));
  if (!b.has) return null;
  return (
    <button data-hud-inbox={b.unread ? 'new' : 'read'} onClick={() => { play('ui_tap'); openInbox(); }} aria-label={b.unread ? '문자함, 새 문자' : '문자함'}>
      <Envelope size={24} />{b.unread && <i className="pi-dot" />}
    </button>
  );
}

/** 거래 탭 시세 줄의 가운데 자리. 볼 것이 없으면 원래 글(children)만, 있으면 작은 봉투가 그 자리에 선다.
 *  새 소식이 오면 줄 왼쪽에 얇은 띠가 6초 펼쳐진다(값은 덮지 않는다). 누르면 문자함이 열린다 */
export function InboxMark({ children, keep = false }: { children: ReactNode; keep?: boolean }) {
  const b = inboxBadge(useGame((s) => s.g));
  const open = useInbox((s) => s.open);
  const [folded, setFolded] = useState<string | null>(null);
  const key = b.strip?.key ?? null;
  useEffect(() => {
    if (!key) return;
    const t = window.setTimeout(() => setFolded(key), INBOX_STRIP_MS);
    return () => window.clearTimeout(t);
  }, [key]);
  if (!b.live || open) return <span>{children}</span>;
  const wide = !!b.strip && folded !== key;
  const tap = () => { play('ui_tap'); openInbox(); };
  return (
    <>
      {keep && <span>{children}</span>}
      <button type="button" className="pi-fold" data-inbox-fold={b.unread ? 'new' : 'read'} onClick={tap} aria-label={b.unread ? '문자함, 새 문자' : '문자함'}>
        <Envelope size={22} />{b.unread && <i className="pi-dot" />}
      </button>
      {wide && b.strip && (
        <button type="button" className="pi-strip" data-inbox-strip={b.strip.key} onClick={tap}>
          <Face who={b.strip.from} size={22} />{b.strip.name && <b>{b.strip.name}</b>}<span>{b.strip.text}</span>
        </button>
      )}
    </>
  );
}
