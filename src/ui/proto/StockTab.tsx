// 숲속 증권 탭(재미 확장 3번, docs/design/FUN_EXPANSION_PLAN_2026-12-08.md): 원금을 다 갚고 순자산 100만을 넘기면 열린다(stockUnlock.ts).
// 맨 위 한 줄(주식 평가액, 다음 정산에 들어올 배당, 나갈 생활비), 갈래 셋(배당주, 숲 기관, 작전주), 종목 카드와 단추 넷(1주, 10주, 현금 50%, 전량 매도).
// 숲 기관은 주권 증서(ExpansionCards.tsx StockCertificateCard): 지분 눈금의 51% 금을 넘겨 정산을 한 번 지나면 대주주 인장이 찍힌다.
// 규칙은 engine/stocks.ts. 이 화면은 행동 둘(stock, stockAd)만 보낸다.
import { useState, type ReactNode } from 'react';
import { useGame } from '../../store/gameStore';
import { STOCK_GROUPS, STOCK_RULES, STOCK_UI, stockById, stockNewsLines, stockSummary, stockViews, type StockGroup, type StockView } from '../../engine/stocks';
import { exchangeRename, paperOwner } from '../../engine/stockFx';
import { comma } from '../../engine/util';
import { StockCertificateCard } from './lite/ExpansionCards';
import './lite/stockTab.css';

const fill = (s: string, o: Record<string, string | number>): string => s.replace(/\{(\w+)\}/g, (_, k: string) => String(o[k] ?? ''));
const signedAmt = (n: number): string => (n < 0 ? '−' : '+') + comma(Math.abs(n));
/** 등락율을 소수 한 자리로(−0.0 은 0 으로) */
const round1 = (n: number): number => Math.round(n * 10) / 10 + 0;
const signedPct = (n: number): string => (round1(n) < 0 ? '−' : '+') + Math.abs(round1(n)).toFixed(1) + '%';

/** 지난 값들의 선 하나 */
export function Spark({ hist }: { hist: number[] }) {
  const W = 84, H = 26, pad = 2;
  const lo = Math.min(...hist), hi = Math.max(...hist);
  const span = hi - lo || 1;
  const pts = hist.map((v, i) => `${(hist.length > 1 ? (i / (hist.length - 1)) * (W - pad * 2) + pad : W / 2).toFixed(1)},${(H - pad - ((v - lo) / span) * (H - pad * 2)).toFixed(1)}`);
  const dir = hist[hist.length - 1] >= hist[0] ? 'up' : 'down';
  return (
    <svg className="sk-spark" width={W} height={H} viewBox={`0 0 ${W} ${H}`} data-dir={dir} aria-hidden="true">
      {hist.length > 1 && <polyline points={pts.join(' ')} fill="none" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />}
    </svg>
  );
}

export function StockTab() {
  const g = useGame((s) => s.g);
  const act = useGame((s) => s.act);
  const [group, setGroup] = useState<StockGroup>('div');
  const [msg, setMsg] = useState<string | null>(null);
  const [ad, setAd] = useState<string | null>(null);
  const run = g.run;
  const views = stockViews(g).filter((v) => v.group === group);
  const sum = stockSummary(g);
  const news = stockNewsLines(g).find((n) => n.settleNo >= run.settleNo - 2);
  const papers = g.family.stockBadges?.delistedCount ?? 0;
  const rename = exchangeRename(run);
  const adOpen = paperOwner(run);

  const buy = (v: StockView, qty: number) => {
    const r = act({ type: 'stock', op: 'buy', id: v.id, qty });
    setMsg(r.ok ? fill(stockById[v.id].dps > 0 ? STOCK_UI.bought : STOCK_UI.boughtNoDiv, { name: v.name, n: qty }) : r.msg ?? null);
  };
  const sellAll = (v: StockView) => {
    const r = act({ type: 'stock', op: 'sell', id: v.id, qty: v.qty });
    setMsg(r.ok ? fill(STOCK_UI.sold, { name: v.name, n: v.qty, x: signedAmt(r.amount ?? 0) }) : r.msg ?? null);
  };
  const saveAd = () => {
    const r = act({ type: 'stockAd', text: ad ?? '' });
    setMsg(r.ok ? STOCK_UI.adDone : r.msg ?? null);
  };

  const buttons = (v: StockView): ReactNode => {
    const half = v.out || v.px <= 0 ? 0 : Math.min(v.room ?? Infinity, Math.floor((Math.max(0, run.cash) * 0.5) / v.px));
    return (
      <div className="sk-btns">
        <button type="button" data-stock-btn="buy1" disabled={v.maxBuy < 1} onClick={() => buy(v, 1)}>{STOCK_UI.buy1}</button>
        <button type="button" data-stock-btn="buy10" disabled={v.maxBuy < 10} onClick={() => buy(v, 10)}>{STOCK_UI.buy10}</button>
        <button type="button" data-stock-btn="buyHalf" disabled={half < 1} onClick={() => buy(v, half)}>{STOCK_UI.buyHalf}</button>
        <button type="button" className="sell" data-stock-btn="sellAll" disabled={v.out || v.qty < 1} onClick={() => sellAll(v)}>{STOCK_UI.sellAll}</button>
      </div>
    );
  };
  /** 그날 아침 발표된 실적(U-87). 발표가 없는 날과 실적이 없는 종목은 없다 */
  const earnChip = (v: StockView): ReactNode => v.earnPct !== null && (
    <span className="sk-earn" data-stock-earn={round1(v.earnPct)} data-dir={round1(v.earnPct) < 0 ? 'down' : 'up'}>{fill(STOCK_UI.earn, { x: signedPct(v.earnPct) })}</span>
  );
  const owned = (v: StockView): ReactNode => v.qty > 0 && (
    <span className="sk-own" data-stock-own={v.qty}>
      {fill(STOCK_UI.own, { n: comma(v.qty) })} <em>{comma(v.value)}</em>
      {v.retPct !== null && <> <span className="sk-ret" data-stock-ret={round1(v.retPct)} data-dir={round1(v.retPct) < 0 ? 'down' : 'up'}>{fill(STOCK_UI.ret, { x: signedPct(v.retPct) })}</span></>}
    </span>
  );

  return (
    <section className="sk-tab" data-stock-tab aria-label={STOCK_UI.title}>
      <header className="sk-head">
        <span className="sk-cell" data-stock-value={sum.value}><small>{STOCK_UI.value}</small><b>{comma(sum.value)}</b></span>
        <span className="sk-cell up" data-stock-div={sum.div}><small>{STOCK_UI.div}</small><b>+{comma(sum.div)}</b></span>
        <span className="sk-cell down" data-stock-living={sum.living}><small>{STOCK_UI.living}</small><b>−{comma(sum.living)}</b></span>
      </header>
      <div className="sk-groups" role="tablist" aria-label={STOCK_UI.title}>
        {STOCK_GROUPS.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={group === x.id} data-stock-group={x.id} className={group === x.id ? 'on' : ''} onClick={() => { setGroup(x.id); setMsg(null); }}>{x.name}</button>
        ))}
      </div>
      {news && <p className="sk-news" data-stock-news={news.kind}>{news.text}</p>}
      {msg && <p className="sk-msg" role="status" data-stock-msg>{msg}</p>}
      <div className="sk-list">
        {views.map((v, i) => {
          const d = stockById[v.id];
          if (d.shares !== undefined) {
            // 숲 기관: 주권 증서. 우표는 넘긴 정산마다 한 장(다섯 장까지)
            return (
                <StockCertificateCard
                  key={v.id}
                  className="sk-cert"
                  attrs={{ 'data-stock': v.id }}
                  serial={`제 ${String(i + 1).padStart(4, '0')}호`}
                  kindLabel={STOCK_UI.cert}
                  name={v.name}
                  subtitle={v.line}
                  priceText={comma(v.px)}
                  changePct={round1(v.chgPct)}
                  ownedPct={v.stakePct ?? 0}
                  dividendStamps={Math.max(0, v.held - 1)}
                  majority={v.seated}
                  plaque={d.seat?.rename && v.seated ? rename ?? STOCK_UI.plaque : STOCK_UI.plaque}
                  spark={<Spark hist={v.hist} />}
                  goalLabel={<>{earnChip(v)}{v.earnPct !== null && ' '}<span data-stock-rate>{fill(STOCK_UI.dps, { n: comma(v.dps) })}</span></>}
                  emptyStamp=""
                  footer={(
                    <div className="sk-cert-foot">
                      {owned(v)}
                      {buttons(v)}
                      {d.seat?.ad && adOpen && (
                        <div className="sk-ad" data-stock-ad>
                          <input type="text" aria-label={STOCK_UI.adLabel} placeholder={STOCK_UI.adHint} maxLength={STOCK_RULES.adMax}
                            value={ad ?? g.family.stockBadges?.paperAd ?? ''} onChange={(e) => setAd(e.target.value)} />
                          <button type="button" onClick={saveAd}>{STOCK_UI.adSave}</button>
                        </div>
                      )}
                    </div>
                  )}
                />
            );
          }
          return (
            <article key={v.id} className="sk-card" data-stock={v.id} data-out={v.out ? 'true' : undefined}>
              <div className="sk-top">
                <b className="sk-name">{v.name}</b>
                {v.out
                  ? <span className="sk-out" data-stock-out>{STOCK_UI.out}</span>
                  : <><span className="sk-px" data-stock-px={v.px}>{comma(v.px)}</span><span className="sk-chg" data-stock-chg data-dir={round1(v.chgPct) < 0 ? 'down' : 'up'}>{signedPct(v.chgPct)}</span></>}
              </div>
              <div className="sk-mid">
                <p className="sk-line">{v.line}</p>
                <Spark hist={v.hist} />
              </div>
              <div className="sk-row">
                {d.dps > 0 && <span className="sk-rate" data-stock-rate>{fill(STOCK_UI.dps, { n: comma(v.dps) })}</span>}
                {earnChip(v)}
                {d.lab && papers > 0 && <span className="sk-paper" data-stock-paper>{fill(STOCK_UI.paper, { n: papers })}</span>}
                {owned(v)}
              </div>
              {buttons(v)}
            </article>
          );
        })}
      </div>
    </section>
  );
}
