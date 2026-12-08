// 불법 VIP 리딩방(재미 확장 1번, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md). 숫자와 글은 data/leadroom_lite.json.
// 라이트 생에만 있다. 김족제비 대표가 픽을 외치고 바람잡이 셋이 따라 친다. 픽이 살아 있는 동안 그 종목에 들어간 판에는
// 따라 탔는지(follow) 반대로 탔는지(fade)가 적히고, 판이 끝나면 방이 떠든다.
// 시세는 한 번도 건드리지 않는다: 픽은 지난 15초 동안 값이 간 쪽을 뒤늦게 쫓아 외칠 뿐이다. 판의 난수(run.rng)도 돌리지 않는다(방이 따로 든 난수).
// 무료방은 돈을 주지도 받지도 않는다. 돈이 오가는 것은 VIP 원금 보장 특약뿐이다: 가입비, 성공 보수, 드물게 위로금.
// 위로금은 잃은 증거금의 절반을 넘지 않고 가입비를 냈으니, 특약은 늘 손해다(전광판 검증 ranking/src/verify.ts 의 상한 안).
import leadJson from '../../data/leadroom_lite.json';
import { marketById } from './data';
import { traitFx, traitMarketLocked } from './liteTraits';
import { nextRandom } from './rng';
import { bump } from './stats';
import { comma, logEvent } from './util';
import type { Dir, GameState, LeadLine, LeadPick, LeadRoomState, Position, Res, RunState } from './types';

type LeadData = typeof leadJson;
export type LeadLineKey = keyof LeadData['lines'];
/** 방의 숫자와 글(시험이 확률을 바꿔 가며 본다) */
export const LEAD: LeadData = leadJson;
const P = LEAD.pick, V = LEAD.vip;
const LOG_MAX = 40;
const BOTS = ['bot1', 'bot2', 'bot3'];
const EXITS = new Set(['close', 'tp', 'sl', 'liq']);

export type LeadState = 'open' | 'sulk' | 'banned' | 'blown';
/** 방의 지금: 터졌다 > 쫓겨났다 > 대표가 삐졌다 > 열려 있다 */
export function leadState(r: LeadRoomState): LeadState {
  return r.blownUntil !== undefined ? 'blown' : r.banUntil !== undefined ? 'banned' : r.sulkUntil !== undefined ? 'sulk' : 'open';
}
const refuse = (code: string, msg: string): Res => ({ ok: false, code, msg });
const rand = (r: LeadRoomState, n: number): number => Math.floor(nextRandom(r) * n);
const fill = (s: string, vars: Record<string, string | number> = {}): string => s.replace(/\{(\w+)\}/g, (m, k: string) => (vars[k] !== undefined ? String(vars[k]) : m));

/** 방에 한 줄. key 는 lines 의 열쇠(여럿이면 하나를 뽑는다) */
function say(g: GameState, who: string, key: LeadLineKey, o: { vars?: Record<string, string | number>; d?: number; pick?: number; hl?: boolean } = {}): void {
  const run = g.run, r = run.leadroom!;
  const pool = LEAD.lines[key];
  const text = fill(pool.length > 1 ? pool[rand(r, pool.length)] : pool[0], o.vars);
  r.lineSeq += 1;
  const line: LeadLine = { n: r.lineSeq, who, text, tick: run.tick };
  if (o.d) line.d = o.d;
  if (o.pick !== undefined) line.pick = o.pick;
  if (o.hl) line.hl = true;
  r.log.push(line);
  while (r.log.length > LOG_MAX) r.log.shift();
}
/** 바람잡이 count 마리가 0.5초에서 2초 사이로 벌려 가며 친다(서로 다른 봇, 서로 다른 말) */
function botsSay(g: GameState, key: LeadLineKey, count: number): void {
  const r = g.run.leadroom!;
  const who = [...BOTS], pool = [...LEAD.lines[key]];
  let d = 0;
  for (let i = 0; i < count && who.length && pool.length; i++) {
    const bot = who.splice(rand(r, who.length), 1)[0];
    const text = pool.splice(rand(r, pool.length), 1)[0];
    d += 500 + rand(r, 1501);
    r.lineSeq += 1;
    r.log.push({ n: r.lineSeq, who: bot, text, tick: g.run.tick, d });
  }
  while (r.log.length > LOG_MAX) r.log.shift();
}

/** 무료 픽 사이의 초. 족제비 지인(이번 생의 사정)은 문자가 두 배라 절반 */
function interval(run: RunState, r: LeadRoomState): number {
  const [lo, hi] = P.everySec;
  return Math.max(1, Math.round((lo + rand(r, hi - lo + 1)) / (traitFx(run).leadroom?.dmMul ?? 1)));
}

/** 초대가 왔다: 방이 생긴다. tempt = 방금 청산당했다(초대의 말이 곧 특약 권유다) */
function invite(g: GameState, key: LeadLineKey, tempt = false): void {
  const run = g.run;
  const r: LeadRoomState = {
    rng: ((run.seed ^ Math.imul(g.family.generation, 0xc2b2ae35) ^ 0x1ead7001) >>> 0) || 1,
    at: run.tick, gen: 1, seq: 0, lineSeq: 0, nextPickAt: 0, log: [], vipAt: run.settleNo + V.firstAfter,
  };
  if (tempt) r.vipTempt = true;
  run.leadroom = r;
  say(g, 'weasel', key, { hl: true });
  botsSay(g, 'welcome', BOTS.length);
  r.nextPickAt = run.tick + interval(run, r);
  logEvent(run, 'leadroom:invite', `${LEAD.cast.weasel}의 초대`);
}

/** lookbackSec 마다 픽이 나오는 종목의 값을 적어 둔다(최근 둘: 15초 전과 30초 전 사이의 값이 기준이 된다) */
function snapshot(run: RunState, r: LeadRoomState): void {
  const s = (r.snaps ??= []);
  const last = s[s.length - 1];
  if (last && run.tick - last.t < P.lookbackSec) return;
  s.push({ t: run.tick, p: Object.fromEntries(Object.keys(P.markets).map((m) => [m, run.prices[m]])) });
  if (s.length > 2) s.shift();
}
/** 뒤늦게 쫓는 방향: 적어 둔 값보다 올랐으면 롱, 내렸으면 숏. 그대로면 아무 쪽이나 */
function chase(run: RunState, r: LeadRoomState, market: string): Dir {
  const ref = r.snaps?.[0]?.p[market], now = run.prices[market];
  if (ref !== undefined && now !== ref) return now > ref ? 1 : -1;
  return nextRandom(r) < 0.5 ? 1 : -1;
}
/** 특약 한 판이 도는 중인가: 특약 픽이 살아 있거나 그 판을 들고 있다 */
const vipLive = (run: RunState, r: LeadRoomState): boolean => !!r.pick?.vip || Object.values(run.positions).some((p) => p.leadroom?.vip);
/** 픽이 나올 수 있는 종목과 가중치. 이번 생에 못 여는 종목은 뺀다. free = 들고 있는 종목도 뺀다(특약 픽: 든 종목에는 새 판을 열 수 없다) */
function marketPool(run: RunState, free = false): [string, number][] {
  return (Object.entries(P.markets) as [string, number][]).filter(([m]) => run.prices[m] !== undefined && !traitMarketLocked(run, m) && !(free && run.positions[m]));
}
/** 픽이 나올 종목(가중치대로) */
function chooseMarket(run: RunState, r: LeadRoomState, free = false): string | null {
  const pool = marketPool(run, free);
  const total = pool.reduce((a, [, w]) => a + w, 0);
  if (!(total > 0)) return null;
  let x = nextRandom(r) * total;
  for (const [m, w] of pool) { x -= w; if (x < 0) return m; }
  return pool[pool.length - 1][0];
}

/** 픽 하나를 지금 올린다(틱이 때가 되면 부른다. 시험과 확인용 장면도 쓴다). 방이 열려 있지 않으면 null. 살아 있던 픽은 새 픽이 덮는다 */
export function issuePick(g: GameState, o: { market?: string; dir?: Dir; lev?: number; vip?: boolean; fee?: number } = {}): LeadPick | null {
  const run = g.run, r = run.leadroom;
  if (!r || run.over || leadState(r) !== 'open') return null;
  const market = o.market ?? chooseMarket(run, r, !!o.vip);
  if (!market || !marketById[market]) return null;
  const dir = o.dir ?? chase(run, r, market);
  const lev = o.lev ?? P.levs[rand(r, P.levs.length)];
  r.seq += 1;
  const k: LeadPick = { id: r.seq, market, dir, lev, at: run.tick, until: run.tick + (o.vip ? V.validSec : P.validSec) };
  if (o.vip) { k.vip = true; k.fee = o.fee ?? 0; }
  r.pick = k;
  r.nextPickAt = run.tick + interval(run, r);
  say(g, 'weasel', o.vip ? 'vipPick' : 'pick', { vars: { name: marketById[market].name, side: dir === 1 ? '롱' : '숏', lev }, pick: k.id, hl: true });
  botsSay(g, 'pickBots', 2 + rand(r, 2));
  return k;
}

/** 특약 제안: 지금 살 수 있는 자리면 가입비(fee = 낼 돈, list = 깎기 전 값), 아니면 null. ok = 손에 가입비의 세 배가 있다 */
export function vipOffer(g: GameState): { fee: number; list: number; free: boolean; ok: boolean } | null {
  const run = g.run, r = run.leadroom;
  if (!r || run.over || leadState(r) !== 'open' || r.bill || r.claim) return null;
  // 특약 한 판이 도는 중(픽이 살아 있거나 그 판을 들고 있다)에는 새로 권하지 않는다. 픽을 낼 빈 종목이 없어도 팔지 않는다
  if (vipLive(run, r) || !marketPool(run, true).length) return null;
  if (!r.vipTempt && run.settleNo < (r.vipAt ?? 0)) return null;
  const fx = traitFx(run).leadroom;
  const list = Math.round(Math.min(V.feeMax, Math.max(V.feeMin, run.cash * V.feeShare)) / 1000) * 1000;
  const free = !!fx?.firstVipFree && !(r.vipUsed ?? 0);
  const mul = (fx?.joinFeeMul ?? 1) * (r.member ? V.memberFeeMul : 1);
  return { fee: free ? 0 : Math.round((list * mul) / 100) * 100, list, free, ok: run.cash >= list * V.cashPerFee };
}

/** 특약을 산다: 가입비가 나가고 VIP 픽 하나가 온다 */
function buyVip(g: GameState): Res {
  const run = g.run, r = run.leadroom, o = vipOffer(g);
  if (!r || !o) return refuse('none', '지금은 살 수 없습니다.');
  if (!o.ok || run.cash < o.fee) return refuse('cash', '현금 부족');
  run.cash -= o.fee;
  r.vipUsed = (r.vipUsed ?? 0) + 1;
  r.vipTempt = false;
  if (!o.free) r.member = false; // 우수 회원의 반값은 한 번 쓰면 끝
  if (o.fee > 0) bump(run, 'leadroomFees', o.fee);
  logEvent(run, 'leadroom:vip', 'VIP 원금 보장 특약 가입', o.fee || undefined);
  issuePick(g, { vip: true, fee: o.list });
  return { ok: true, amount: o.fee };
}

/** 먹튀하고 차단(답이 없어도 먹튀로 친다): 돈은 안 나간다. 방에 박제되고 쫓겨난다 */
function dash(g: GameState): Res {
  const run = g.run, r = run.leadroom;
  if (!r?.bill) return refuse('none', '청구서가 없습니다.');
  r.bill = null;
  r.pick = null;
  delete r.sulkUntil;
  delete r.sulkDue;
  r.banUntil = run.settleNo + V.banSettles;
  run.stats.leadroomDineDash = true;
  say(g, 'sys', 'dashNotice', { hl: true });
  say(g, 'weasel', 'dash');
  say(g, 'sys', 'kicked');
  logEvent(run, 'leadroom:dash', '성공 보수를 떼먹고 방에서 쫓겨남');
  return { ok: true };
}

/** 성공 보수를 낸다: 우수 회원이 된다(다음 가입비가 싸다) */
function pay(g: GameState): Res {
  const run = g.run, r = run.leadroom;
  if (!r?.bill) return refuse('none', '청구서가 없습니다.');
  const amount = r.bill.amount;
  if (run.cash < amount) return refuse('cash', '현금 부족');
  run.cash -= amount;
  r.bill = null;
  r.member = true;
  bump(run, 'leadroomFees', amount);
  say(g, 'weasel', 'billPaid', { hl: true });
  logEvent(run, 'leadroom:pay', '성공 보수를 냄', amount);
  return { ok: true, amount };
}

/** 원금 50% 환불 요청: 대개 방이 터진다(한 푼도 없다). 아니면 위로금 = min(잃은 증거금의 절반, 가입비의 2.5배, 25,000). 대표가 삐진 동안에도 받는다 */
function refund(g: GameState): Res {
  const run = g.run, r = run.leadroom, c = r?.claim;
  const st = r ? leadState(r) : 'banned';
  if (!r || !c || (st !== 'open' && st !== 'sulk')) return refuse('none', '각서가 없습니다.');
  r.claim = null;
  if (nextRandom(r) < V.blowProb) {
    r.log = [];
    r.pick = null;
    r.bill = null;
    r.vipTempt = false;
    delete r.sulkUntil;
    delete r.sulkDue;
    r.blownUntil = run.settleNo + V.reopenSettles;
    run.stats.leadroomScammed = true;
    say(g, 'sys', 'left');
    logEvent(run, 'leadroom:blown', LEAD.lines.blown[0]);
    return { ok: true, amount: 0, code: 'blown' };
  }
  const amount = Math.floor(Math.min(c.margin * V.refundShare, c.fee * V.refundPerFee, V.refundMax));
  run.cash += amount;
  bump(run, 'leadroomRefund', amount);
  say(g, 'weasel', 'refund', { vars: { x: comma(amount) }, hl: true });
  logEvent(run, 'leadroom:refund', '리딩방 위로금', amount);
  return { ok: true, amount };
}

export type LeadOp = 'vip' | 'pay' | 'dash' | 'refund';
/** 방에서 누르는 단추(action leadroom) */
export function leadAct(g: GameState, op: LeadOp): Res {
  if (g.run.over || !g.run.leadroom) return refuse('none', '방이 없습니다.');
  switch (op) {
    case 'vip': return buyVip(g);
    case 'pay': return pay(g);
    case 'dash': return dash(g);
    case 'refund': return refund(g);
    default: return refuse('none', '없는 단추입니다.');
  }
}

/** 방을 끝까지 읽었다고 적는다(화면이 방을 열어 둔 동안). 돈도 난수도 그대로다 */
export function readRoom(g: GameState): Res {
  const r = g.run.leadroom;
  if (g.run.over || !r) return refuse('none', '방이 없습니다.');
  r.readTo = r.lineSeq;
  return { ok: true };
}

/** 새 판을 열었다(futures.ts): 픽이 살아 있는 종목이면 판에 적는다. 한 픽에 한 판, 길잡이 판은 아니다 */
export function leadOnOpen(g: GameState, p: Position): void {
  const run = g.run, r = run.leadroom, k = r?.pick;
  if (!r || !k || p.tut || k.used || k.market !== p.market || run.tick >= k.until || leadState(r) !== 'open') return;
  k.used = true;
  const same = p.dir === k.dir;
  if (k.vip) {
    // 각서는 같은 쪽, minLev 배 이상으로 탔을 때만 나온다. 아니면 특약은 거기서 끝이다
    const pledge = same && p.lev >= V.minLev;
    p.leadroom = { id: k.id, mode: same ? 'follow' : 'fade', vip: pledge, fee: pledge ? k.fee ?? 0 : 0 };
    if (pledge) say(g, 'sys', 'vipOn', { hl: true });
    else { say(g, 'weasel', same ? 'vipLow' : 'vipFade', { hl: true }); r.vipAt = run.settleNo + V.cooldown; }
    return;
  }
  p.leadroom = { id: k.id, mode: same ? 'follow' : 'fade', vip: false, fee: 0 };
  if (same) botsSay(g, 'rideFollow', 1);
  else say(g, 'weasel', 'rideFade');
}

/** 대표가 삐진다: sulkSettles 번의 정산 동안 픽이 없다 */
function startSulk(g: GameState, d?: number): void {
  const run = g.run, r = run.leadroom!;
  delete r.sulkDue;
  r.sulkUntil = run.settleNo + LEAD.fade.sulkSettles;
  r.pick = null;
  say(g, 'weasel', 'sulk', d ? { d } : {});
}

/** 판이 끝났다(futures.ts finish). 방이 없으면 초대할 때인지 보고, 있으면 픽이 붙은 판에 방이 떠든다. last = 마지막에 닫은 몫의 손익(수수료를 내고 남은).
 *  방은 그 판에서 번 돈 전부를 본다: 반 익절로 먼저 챙긴 몫을 더한다. 끝난 생에서는 아무 일도 없다 */
export function leadOnFinish(g: GameState, p: Position, liq: boolean, last: number): void {
  const run = g.run;
  if (p.tut || run.over) return;
  const pnl = last + (p.halfs ?? []).reduce((a, h) => a + h.pnl, 0);
  const r = run.leadroom;
  if (!r) {
    // 길잡이가 아닌 판을 trades 개 닫았거나, 처음 강제 청산당했다
    const ended = (run.tradeLog as { kind?: string; tut?: boolean }[]).filter((t) => !t.tut && EXITS.has(t.kind ?? '')).length;
    if (liq) invite(g, 'inviteLiq', true);
    else if (ended >= LEAD.unlock.trades) invite(g, 'inviteTrades');
    return;
  }
  if (leadState(r) === 'blown' || leadState(r) === 'banned') return;
  const tag = p.leadroom;
  const won = !liq && pnl > 0;
  if (tag?.vip) {
    // 특약 판: 따면 성공 보수 청구서, 청산당하면 각서, 그냥 잃으면 각서는 해당 없다. 다음 제안은 cooldown 뒤(그사이의 청산이 남긴 권유도 여기서 꺼진다)
    r.vipAt = run.settleNo + V.cooldown;
    r.vipTempt = false;
    if (liq) {
      bump(run, 'leadroomFollowLiq', 1);
      r.claim = { margin: p.margin0, fee: tag.fee, at: run.settleNo };
      say(g, 'sys', 'claim', { hl: true });
    } else if (won) {
      const amount = Math.min(V.billMax, Math.floor(pnl * (traitFx(run).leadroom?.successFee ?? V.billShare)));
      if (amount > 0) { r.bill = { amount, at: run.settleNo }; say(g, 'weasel', 'bill', { vars: { x: comma(amount) }, hl: true }); }
      else say(g, 'weasel', 'followWin', { hl: true });
    } else say(g, 'weasel', 'vipLose', { hl: true });
    return;
  }
  if (tag?.mode === 'follow') {
    if (won) { say(g, 'weasel', 'followWin', { hl: true }); botsSay(g, 'followWinBots', 1 + rand(r, 2)); }
    else { say(g, 'weasel', 'followLose', { hl: true }); if (liq) bump(run, 'leadroomFollowLiq', 1); }
  } else if (tag?.mode === 'fade') {
    if (won) {
      r.fadeWins = (r.fadeWins ?? 0) + 1;
      say(g, 'sys', 'fadeWinNotice', { vars: { x: comma(pnl) }, hl: true });
      say(g, 'weasel', 'fadeWin', { d: 600 });
      botsSay(g, 'fadeWinBots', 1);
      // sulkWins 번째마다 대표가 삐진다: 그동안 픽이 없다. 특약 한 판이 도는 중이면 그 판이 끝난 뒤로 미룬다(돈을 받은 픽과 각서는 지킨다)
      if (r.fadeWins % LEAD.fade.sulkWins === 0) {
        if (vipLive(run, r)) r.sulkDue = true;
        else startSulk(g, 3000);
      }
    } else if (liq) { bump(run, 'leadroomFadeLiq', 1); say(g, 'weasel', 'fadeLiq', { hl: true }); }
    else say(g, 'weasel', 'fadeLose', { hl: true });
  }
  // 방금 청산당했다: 쉬는 정산과 상관없이 특약을 권한다(특약 판의 청산은 위에서 끝났다). 특약 한 판이 도는 중이거나 청구서, 각서가 걸려 있으면 권하지 않는다
  if (liq && !r.vipTempt && leadState(r) === 'open' && !vipLive(run, r) && !r.bill && !r.claim) { r.vipTempt = true; say(g, 'weasel', 'tempt', { d: 1500 }); }
}

/** 정산 시계가 멈춘 채 틱이 d 만큼 지났다(가려진 동안의 틱, 자리를 비운 사이의 따라잡기 offline.ts): 픽의 남은 시간과 다음 픽까지의 시간은 그대로다 */
export function leadroomShift(run: RunState, d: number): void {
  const r = run.leadroom;
  if (!r) return;
  r.nextPickAt += d;
  if (r.pick) { r.pick.at += d; r.pick.until += d; }
}

/** 틱마다(game.ts): 초대, 픽의 시간, 쫓겨남과 방폭과 삐짐이 풀리는 때, 청구서와 각서의 기한. 정산 시계가 멈춘 틱(frozen)에는 방의 시간도 멈춘다 */
export function leadroomTick(g: GameState, frozen = false): void {
  const run = g.run;
  if (run.over) return;
  const r = run.leadroom;
  if (!r) {
    // 족제비 지인(이번 생의 사정): 생이 열리자마자 방에 있다
    if (traitFx(run).leadroom) invite(g, 'inviteFriend');
    return;
  }
  if (frozen) { leadroomShift(run, 1); return; }
  snapshot(run, r);
  const k = r.pick;
  if (k && run.tick >= k.until) {
    r.pick = null;
    // 사 놓고 안 탄 특약: 가입비만 날렸다
    if (k.vip && !k.used) { say(g, 'weasel', 'vipGone', { hl: true }); r.vipAt = run.settleNo + V.cooldown; }
  }
  // 미뤄 둔 삐짐: 특약 한 판이 끝났다
  if (r.sulkDue && !vipLive(run, r)) {
    if (leadState(r) === 'open') startSulk(g);
    else delete r.sulkDue;
  }
  if (r.sulkUntil !== undefined && run.settleNo >= r.sulkUntil) {
    delete r.sulkUntil;
    // 쫓겨났거나 터진 방에는 풀렸다는 말이 없다
    if (leadState(r) === 'open') { say(g, 'weasel', 'sulkEnd'); r.nextPickAt = run.tick + interval(run, r); }
  }
  if (r.banUntil !== undefined && run.settleNo >= r.banUntil) {
    delete r.banUntil;
    say(g, 'sys', 'back', { hl: true });
    say(g, 'weasel', 'backWeasel', { d: 800 });
    r.nextPickAt = run.tick + interval(run, r);
  }
  if (r.blownUntil !== undefined && run.settleNo >= r.blownUntil) {
    // 뻔뻔하게 다음 기수로 다시 초대한다
    delete r.blownUntil;
    r.gen += 1;
    r.vipAt = run.settleNo + V.cooldown;
    r.vipTempt = false;
    say(g, 'weasel', 'inviteNext', { vars: { n: r.gen }, hl: true });
    r.nextPickAt = run.tick + interval(run, r);
  }
  if (r.bill) {
    const age = run.settleNo - r.bill.at;
    if (age >= V.billWaitSettles) dash(g);
    else if (age > (r.bill.nag ?? 0)) { r.bill.nag = age; say(g, 'weasel', 'billNag', { hl: true }); }
  }
  if (r.claim && run.settleNo - r.claim.at >= V.claimWaitSettles) { r.claim = null; say(g, 'weasel', 'claimGone'); }
  if (leadState(r) === 'open' && !r.pick && !r.bill && !r.claim && run.tick >= r.nextPickAt) issuePick(g);
}

export interface LeadView {
  name: string;
  state: LeadState;
  /** 대화방의 줄(name = 보낸 이의 이름. 공지는 빈 글) */
  lines: (LeadLine & { name: string })[];
  /** 마지막 줄의 번호(화면이 어디까지 읽었는지 견준다) */
  last: number;
  /** 안 읽은 줄 수 */
  unread: number;
  pick: { id: number; market: string; name: string; dir: Dir; lev: number; leftSec: number; vip: boolean; used: boolean } | null;
  vip: { fee: number; list: number; free: boolean; ok: boolean } | null;
  bill: { amount: number; ok: boolean } | null;
  claim: { margin: number } | null;
  member: boolean;
}
/** 방을 화면이 읽는 모양으로. 초대받기 전이면 null */
export function leadView(g: GameState): LeadView | null {
  const run = g.run, r = run.leadroom;
  if (!r) return null;
  const state = leadState(r);
  const k = state === 'open' && r.pick && run.tick < r.pick.until ? r.pick : null;
  const cast = LEAD.cast as Record<string, string>;
  return {
    name: r.gen > 1 ? fill(LEAD.room.next, { n: r.gen }) : LEAD.room.name,
    state,
    lines: r.log.map((l) => ({ ...l, name: l.who === 'sys' ? '' : cast[l.who] ?? l.who })),
    last: r.lineSeq,
    unread: r.log.filter((l) => l.n > (r.readTo ?? 0)).length,
    pick: k ? { id: k.id, market: k.market, name: marketById[k.market].name, dir: k.dir, lev: k.lev, leftSec: k.until - run.tick, vip: !!k.vip, used: !!k.used } : null,
    vip: vipOffer(g),
    bill: r.bill ? { amount: r.bill.amount, ok: run.cash >= r.bill.amount } : null,
    claim: r.claim ? { margin: r.claim.margin } : null,
    member: !!r.member,
  };
}
