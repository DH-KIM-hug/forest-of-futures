// 불법 VIP 리딩방의 대화방(재미 확장 1번). 문자함 안의 고정 칸이다(PhoneInbox.tsx).
// 규칙은 엔진(engine/leadroom.ts): 여기는 방을 그리고 단추를 엔진에 넘길 뿐이다. 생김새는 형광 찌라시 카드(ExpansionCards.tsx VipReadingRoomCard).
// 바람잡이 줄은 엔진이 한꺼번에 적어 두고 벌릴 시간(d)만 붙인다: 방을 보고 있는 동안에 온 줄은 그만큼 늦게 하나씩 뜬다.
// 픽을 따라 탈지 반대로 탈지는 단추 둘로 고른다. 고르면 거래 화면이 그 종목과 방향으로 맞춰지고, 판은 다로미가 직접 연다.
import { useEffect, useRef, useState } from 'react';
import { levCapNow } from '../../../engine/futures';
import { LEAD, type LeadView } from '../../../engine/leadroom';
import { traitLevLocked } from '../../../engine/liteTraits';
import { comma } from '../../../engine/util';
import { useGame } from '../../../store/gameStore';
import { useUI } from '../../uiStore';
import { play } from '../audio';
import { useProto } from '../protoStore';
import { VipReadingRoomCard, type VipShillMessage } from './ExpansionCards';
import { Face } from './InboxFace';
import { closeInbox, pickSide, pickText } from './inboxUi';

const U = LEAD.ui;
const fill = (s: string, vars: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));
/** 환불을 누르고 답이 오기까지(방이 터질지 돈이 올지 숨을 죽이는 사이) */
export const REFUND_WAIT_MS = 800;

/** 방을 보는 동안 새로 온 줄은 d 만큼 늦게 보인다. 처음 열 때 있던 줄은 바로 다 보인다 */
function useStagger(lines: LeadView['lines']): LeadView['lines'] {
  const at = useRef<Map<number, number> | null>(null);
  const [, bump] = useState(0);
  const now = Date.now();
  if (!at.current) at.current = new Map(lines.map((l) => [l.n, 0]));
  const map = at.current;
  for (const l of lines) if (!map.has(l.n)) map.set(l.n, now + (l.d ?? 0));
  const next = Math.min(...lines.map((l) => map.get(l.n)!).filter((t) => t > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const t = window.setTimeout(() => bump((n) => n + 1), Math.max(0, next - Date.now()) + 10);
    return () => window.clearTimeout(t);
  }, [next]);
  return lines.filter((l) => map.get(l.n)! <= now);
}

export function LeadRoom({ lead }: { lead: LeadView }) {
  const lines = useStagger(lead.lines);
  const chat = useRef<HTMLUListElement>(null);
  const [asking, setAsking] = useState(false);
  const timer = useRef(0);
  const last = lines.at(-1)?.n ?? 0;
  // 새 줄이 보이면 맨 아래로 내리고, 보고 있는 데까지 읽은 것으로 적는다
  useEffect(() => {
    const el = chat.current;
    if (el) el.scrollTop = el.scrollHeight;
    if (lead.unread > 0) useGame.getState().act({ type: 'inboxRead', what: 'room' });
  }, [last, lead.unread]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const act = (op: 'vip' | 'pay' | 'dash' | 'refund') => useGame.getState().act({ type: 'leadroom', op });
  const k = lead.pick;
  const ride = (dir: 1 | -1) => {
    if (!k) return;
    play('ui_tap');
    const run = useGame.getState().g.run;
    // 대표가 외친 배율이 지금 열려 있는 눈금이면 맞춰 준다(잠긴 눈금은 건드리지 않는다)
    const lev = k.lev <= levCapNow(run) && !traitLevLocked(run, k.lev) ? { lev: k.lev } : {};
    useUI.getState().setTrade({ market: k.market, ...lev });
    pickSide(dir);
    useProto.getState().setTab('phone');
    closeInbox();
  };
  const askRefund = () => {
    if (asking) return;
    play('ui_tap');
    setAsking(true);
    timer.current = window.setTimeout(() => {
      setAsking(false);
      const r = act('refund');
      play(r.ok && r.code !== 'blown' ? 'buy' : 'insufficient');
    }, REFUND_WAIT_MS);
  };

  const messages: VipShillMessage[] = lines.map((l) => ({
    id: l.n, who: l.name, text: l.text, time: '', hl: !!l.hl,
    kind: l.who === 'sys' ? 'sys' : l.who === 'weasel' ? 'host' : undefined,
  }));
  // 타점 칸: 살아 있는 픽, 아니면 방의 사정. 특약을 권하는 동안에는 흐린 VIP 타점이 보인다(사야 읽힌다)
  const teaser = !k && !!lead.vip;
  const signal = k ? pickText(k)
    : lead.state === 'blown' ? LEAD.lines.blown[0] : lead.state === 'banned' ? LEAD.lines.kicked[0] : lead.state === 'sulk' ? LEAD.lines.sulk[0]
      : teaser ? U.locked : U.wait;
  const footer = (
    <div className="pi-foot" data-room-foot>
      {k && !k.used && (
        <div className="pi-ride" data-pick={k.id} data-pick-vip={k.vip ? '' : undefined}>
          <i className="pi-left" aria-hidden="true" style={{ width: `${Math.min(100, (k.leftSec / (k.vip ? LEAD.vip.validSec : LEAD.pick.validSec)) * 100)}%` }} />
          <button type="button" data-ride="follow" onClick={() => ride(k.dir)}>{U.follow}</button>
          <button type="button" data-ride="fade" onClick={() => ride(k.dir === 1 ? -1 : 1)}>{U.fade}</button>
        </div>
      )}
      {lead.bill && (
        <div className="pi-bill" data-bill={lead.bill.amount}>
          <button type="button" data-bill-pay disabled={!lead.bill.ok} onClick={() => { if (act('pay').ok) play('buy'); }}>{U.billPay} {comma(lead.bill.amount)}</button>
          <button type="button" className="sub" data-bill-dash onClick={() => { if (act('dash').ok) play('insufficient'); }}>{U.billDash}</button>
        </div>
      )}
      {lead.claim && (
        <div className="pi-claim" data-claim={lead.claim.margin}>
          <button type="button" data-claim-ask disabled={asking} onClick={askRefund}>{asking ? U.claimWait : U.claimAsk}</button>
        </div>
      )}
      {lead.vip && (
        <div className="pi-vip" data-vip={lead.vip.fee}>
          <div><b>{U.vipTitle}</b>{U.vipLines.map((t) => <span key={t}>{t}</span>)}</div>
          <button type="button" data-vip-buy disabled={!lead.vip.ok} onClick={() => { if (act('vip').ok) play('buy'); }}>
            {!lead.vip.ok ? U.vipPoor : lead.vip.free ? U.vipFree : fill(U.vipBuy, { x: comma(lead.vip.fee) })}
          </button>
        </div>
      )}
    </div>
  );
  return (
    <VipReadingRoomCard
      className="pi-room" label={lead.name}
      leaderName={LEAD.cast.weasel} roomTitle={lead.name} winRateClaim={U.boast} badge={U.badge}
      sub={lead.state === 'blown' ? LEAD.cast.gone : lead.member ? `${U.host}, ${U.member}` : U.host}
      avatar={<Face who={lead.state === 'blown' ? 'gone' : 'weasel'} />}
      signalText={signal} joined={!teaser} joinFeeLabel=""
      messages={messages} chatRef={chat} footer={footer}
    />
  );
}
