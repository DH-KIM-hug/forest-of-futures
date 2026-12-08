// 폰 문자함의 화면 쪽 상태(재미 확장 3단계, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md 「통합 UI 그릇」).
// 규칙과 글은 엔진이 쥔다(engine/inbox.ts 돌발 딜, engine/leadroom.ts 리딩방). 여기는 문자함이 열렸는지, 어느 칸인지,
// 머리 아이콘과 거래 탭의 띠가 무엇을 알릴지만 정한다. 어디까지 읽었는지는 판에 적힌다(inboxRead): 껐다 켜도, 새 생에서도 맞는다.
import { create } from 'zustand';
import { dealLog, dealView } from '../../../engine/inbox';
import { LEAD, leadView } from '../../../engine/leadroom';
import type { GameState } from '../../../engine/types';
import { useGame } from '../../../store/gameStore';
import { houseText } from '../house';

export type InboxTab = 'sms' | 'room';
interface InboxUi {
  open: boolean;
  tab: InboxTab;
  /** 픽 카드에서 고른 쪽(거래 화면이 한 번 읽어 방향 단추를 맞춘다). k = 고른 차례 */
  side: { dir: 1 | -1; k: number } | null;
}
export const useInbox = create<InboxUi>(() => ({ open: false, tab: 'sms', side: null }));

/** 거래 탭의 띠가 펼쳐져 있는 시간 */
export const INBOX_STRIP_MS = 6000;

export interface InboxBadge {
  /** 문자함 칸이 생겼나(문자가 한 통이라도 왔거나 방에 초대받았다) */
  has: boolean;
  /** 안 읽은 것이 있다(빨간 점) */
  unread: boolean;
  /** 지금 볼 것이 있다: 안 읽은 것, 답을 기다리는 문자, 살아 있는 픽, 청구서, 각서 */
  live: boolean;
  /** 누르면 열릴 칸 */
  tab: InboxTab;
  /** 띠에 적을 새 소식(안 읽은 문자, 아니면 방의 굵은 줄 가운데 가장 새것). key 가 바뀌면 띠가 다시 펼쳐진다 */
  strip: { key: string; from: string; name: string; text: string } | null;
}

/** 픽 한 줄: 「날다람쥐코인 롱 100배」 */
export const pickText = (k: { name: string; dir: 1 | -1; lev: number }): string =>
  LEAD.ui.signal.replace('{name}', k.name).replace('{side}', k.dir === 1 ? '롱' : '숏').replace('{lev}', String(k.lev));

/** 머리 아이콘과 거래 탭의 띠가 읽는 모양 */
export function inboxBadge(g: GameState): InboxBadge {
  const run = g.run;
  const deal = dealView(g), lead = leadView(g);
  const has = !!deal || !!lead || dealLog(g).length > 0;
  const dealNew = !!deal?.unread;
  const roomNew = (lead?.unread ?? 0) > 0;
  const readTo = run.leadroom?.readTo ?? 0;
  const hot = lead ? [...lead.lines].reverse().find((l) => l.hl && l.n > readTo) : undefined;
  const pickLive = !!lead?.pick && !lead.pick.used;
  const strip = dealNew && deal ? { key: `deal:${deal.id}:${run.inbox?.deal?.at ?? 0}`, from: deal.from, name: houseText(deal.fromName, run), text: deal.title }
    // 방의 줄은 얼굴이 보낸 이를 말한다(이름을 빼야 글이 들어간다). 살아 있는 픽은 종목, 방향, 배율만
    : hot ? { key: `room:${hot.n}`, from: hot.who, name: '', text: lead?.pick && hot.pick === lead.pick.id ? pickText(lead.pick) : hot.text } : null;
  return {
    has,
    unread: dealNew || roomNew,
    live: dealNew || roomNew || !!deal || pickLive || !!lead?.bill || !!lead?.claim,
    tab: dealNew || (!!deal && !roomNew) || !lead ? 'sms' : 'room',
    strip,
  };
}

/** 문자함을 연다. tab 을 안 주면 볼 것이 있는 칸으로 */
export function openInbox(tab?: InboxTab): void {
  useInbox.setState({ open: true, tab: tab ?? inboxBadge(useGame.getState().g).tab });
}
export const closeInbox = (): void => useInbox.setState({ open: false });
export const setInboxTab = (tab: InboxTab): void => useInbox.setState({ tab });
/** 픽 카드에서 쪽을 골랐다: 거래 화면의 방향 단추가 따라온다 */
export const pickSide = (dir: 1 | -1): void => useInbox.setState((s) => ({ side: { dir, k: (s.side?.k ?? 0) + 1 } }));
