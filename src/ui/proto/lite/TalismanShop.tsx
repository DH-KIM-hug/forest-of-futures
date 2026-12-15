// 두꺼비 점집(U-89, docs/design/TALISMAN_SHOP_DESIGN_2026-12-11.md 4.6절): 마을 탭의 칸(ShopCard)과 점집 화면(TalismanShop).
// 화면은 위에 점집 안, 아래에 부적 18칸(은, 파랑, 보라 세 줄, 줄마다 효과 여섯). 등급 테두리는 그림 없이 CSS 로 그린다.
// 받기: 엔진이 누르는 순간 결과를 정한다(drawTalisman). 화면은 그 결과를 받아 둔 채 연출만 한다(어두워짐, 섞기, 날아감, 번쩍, 결과 카드).
// 글은 data/talisman_lite.json "ui" 에서 읽는다. 확률과 메타 말은 쓰지 않는다(세계 안의 글 규칙).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import talismanJson from '../../../../data/talisman_lite.json';
import { useGame } from '../../../store/gameStore';
import { useProto } from '../protoStore';
import { inAct2 } from '../../../engine/act2';
import { talismanFee, talismanId } from '../../../engine/talisman';
import type { Action } from '../../../engine/actions';
import type { TalismanDraw, TalismanFx, TalismanTier } from '../../../engine/types';
import { comma } from '../../../engine/util';
import { play } from '../audio';
import { sprite, type SpriteId } from '../sprites';
import './talismanShop.css';

interface ShopUi {
  title: string; closed: string; greet: string; open: string; close: string;
  fee: string; pity: string; draw: string; free: string; big: string; short: string; lucky: string;
  line: Record<TalismanFx, string>;
}
const J = talismanJson as unknown as { pity: number; tiers: { id: TalismanTier }[]; effects: { id: TalismanFx; name: string }[]; ui: ShopUi };
const UI = J.ui;
const TIERS = J.tiers.map((t) => t.id);
const EFFECTS = J.effects;
const NAME = Object.fromEntries(EFFECTS.map((e) => [e.id, e.name])) as Record<TalismanFx, string>;
const FRONT: Record<TalismanFx, SpriteId> = { wealth: 'tWealth', ward: 'tWard', life: 'tLife', comeback: 'tComeback', interest: 'tInterest', barn: 'tBarn' };
const fill = (s: string, n: number) => s.replace('{n}', String(n));
/** 효과를 퍼센트로: 1% 아래는 둘째 자리까지 */
const pct = (x: number) => (x * 100).toFixed(x < 0.01 ? 2 : 1) + '%';
/** 결과 카드의 둘째 줄: 「딴 돈 +0.15% → +0.28%」. 줄 끝의 부호(+, −)를 뒤 숫자에도 붙인다 */
function fxLine(d: TalismanDraw): string {
  const line = UI.line[d.fx];
  const sign = /[+−]$/.test(line) ? line.slice(-1) : '';
  return `${line}${pct(d.fxBefore)} → ${sign}${pct(d.fxAfter)}`;
}

// ── 받기 연출의 단계 ─────────────────────────────────────────────
/** 단계 차례. 시작 시각(ms): 어두워짐 0, 섞기 300, 날아감 1500, 번쩍 2300, 결과 카드 2900 */
export const DRAW_STAGES = ['dim', 'shuffle', 'fly', 'flash', 'reveal'] as const;
export type DrawStage = (typeof DRAW_STAGES)[number];
const STAGE_AT: Record<DrawStage, number> = { dim: 0, shuffle: 300, fly: 1500, flash: 2300, reveal: 2900 };
/** 칸의 숫자가 올라가는 시간 */
const BUMP_MS = 600;

/** 단계마다 나는 소리. 어두워짐과 닫기는 조용하다 */
const STAGE_SOUND: Partial<Record<DrawStage, string>> = { shuffle: 'talisman_shuffle', fly: 'talisman_fly', flash: 'talisman_flash', reveal: 'talisman_reveal' };

/** 연출 단계 기계. 단계가 바뀌는 곳은 enter 하나고, 소리도 여기서만 낸다(건너뛰면 넘긴 단계는 조용하고 결과 소리만).
 *  시작할 때 다음 단계들의 시계를 한꺼번에 건다. 건너뛰면 남은 시계를 걷고 결과 카드로 간다 */
function useDrawStages() {
  const [stage, setStage] = useState<DrawStage | null>(null);
  const timers = useRef<number[]>([]);
  const clear = () => { for (const t of timers.current) window.clearTimeout(t); timers.current = []; };
  const enter = (next: DrawStage | null, how: 'auto' | 'skip' | 'close') => {
    const sound = next && how !== 'close' ? STAGE_SOUND[next] : undefined;
    if (sound) play(sound);
    setStage(next);
  };
  useEffect(() => clear, []);
  return {
    stage,
    start: () => {
      clear();
      enter('dim', 'auto');
      for (const s of DRAW_STAGES.slice(1)) timers.current.push(window.setTimeout(() => enter(s, 'auto'), STAGE_AT[s]));
    },
    skip: () => { clear(); enter('reveal', 'skip'); },
    close: () => { clear(); enter(null, 'close'); },
  };
}

// ── 마을 탭의 칸 ─────────────────────────────────────────────
/** 닫힌 문: 나무 판자 문에 빗장, 문고리에 걸린 부적 한 장 */
function ClosedDoor() {
  return (
    <svg className="ts-door" viewBox="0 0 48 48" aria-hidden="true">
      <path d="M8 46V20a16 16 0 0 1 32 0v26z" fill="#9C6B43" stroke="#30382F" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M16 46V9.5M24 46V4.5M32 46V9.5" stroke="#6E4A2E" strokeWidth="1.6" />
      <rect x="6" y="27" width="36" height="5" rx="1.5" fill="#6E4A2E" stroke="#30382F" strokeWidth="1.8" />
      <rect x="27" y="33" width="8" height="11" rx="1" fill="#F2CF6B" stroke="#30382F" strokeWidth="1.4" />
      <path d="M31 36.5c-1.6 0-1.6 2.4 0 2.4s1.8-3.6-.6-3.6" fill="none" stroke="#C8553D" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/** 마을 탭의 두꺼비 점집 칸. 1막에는 닫힌 문과 한 줄, 2막에는 두꺼비 얼굴, 이름, 들어가기 단추 */
export function ShopCard() {
  const open2 = useGame((s) => inAct2(s.g));
  const [mount, setMount] = useState<HTMLElement | null>(null);
  if (!open2) {
    return (
      <div className="ts-card closed" data-shop-card data-shop-closed>
        <ClosedDoor />
        <p>{UI.closed}</p>
      </div>
    );
  }
  const face = sprite('toad');
  return (
    <>
      <div className="ts-card" data-shop-card>
        {face && <img className="ts-card-face" src={face.src} alt="" />}
        <b>{UI.title}</b>
        <button type="button" className="ts-card-go" onClick={() => setMount((document.querySelector('.pr') as HTMLElement | null) ?? document.body)}>{UI.open}</button>
      </div>
      {mount && createPortal(<TalismanShop onClose={() => setMount(null)} />, mount)}
    </>
  );
}

// ── 점집 화면 ─────────────────────────────────────────────
interface Box { left: number; top: number; width: number; height: number }

/** 부적 한 장의 앞면(등급 테두리 안) */
function Front({ fx, tier, lv, bump }: { fx: TalismanFx; tier: TalismanTier; lv?: number; bump?: boolean }) {
  const art = sprite(FRONT[fx]);
  return (
    <span className={'ts-face t-' + tier}>
      {art && <img src={art.src} alt="" draggable={false} />}
      {lv !== undefined && <i className={'ts-lv' + (bump ? ' bump' : '')}>Lv.{lv}</i>}
    </span>
  );
}

export function TalismanShop({ onClose }: { onClose: () => void }) {
  const g = useGame((s) => s.g);
  const t = g.family.talisman;
  const fee = talismanFee(g);
  const [draw, setDraw] = useState<TalismanDraw | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [bump, setBump] = useState<string | null>(null);
  const busy = useRef(false);
  const st = useDrawStages();
  const animRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [to, setTo] = useState<Box | null>(null);

  // 부적이 하나도 없는 가문이 처음 들어오면 두꺼비가 한마디(한 생에 한 번, seen.toadGreet)
  useEffect(() => {
    const P = useProto.getState();
    const owned = Object.values(useGame.getState().g.family.talisman.lv).some((n) => n > 0);
    if (!owned && !P.seen.toadGreet) P.pushScene({ id: 'toadGreet', lines: [{ who: 'toad', text: UI.greet }] });
  }, []);
  // 칸의 숫자가 오르는 동안
  useEffect(() => {
    if (!bump) return;
    const k = window.setTimeout(() => setBump(null), BUMP_MS);
    return () => window.clearTimeout(k);
  }, [bump]);
  // 날아갈 칸의 자리를 잰다
  useLayoutEffect(() => {
    if (st.stage !== 'fly' || !draw) return;
    const cell = rootRef.current?.querySelector<HTMLElement>(`[data-talisman-cell="${draw.id}"]`);
    const box = animRef.current?.getBoundingClientRect();
    if (!cell || !box) return;
    cell.scrollIntoView?.({ block: 'nearest' });
    const r = cell.getBoundingClientRect();
    setTo({ left: r.left - box.left, top: r.top - box.top, width: r.width, height: r.height });
  }, [st.stage, draw]);

  const run = (action: Action) => {
    if (busy.current) return;
    const r = useGame.getState().act(action);
    if (!r.ok || !r.talisman) { setMsg(r.msg ?? null); return; }
    busy.current = true;
    setMsg(null);
    setTo(null);
    setDraw(r.talisman);
    st.start();
  };
  const tapAnim = () => {
    if (!draw) return;
    if (st.stage !== 'reveal') { st.skip(); return; }
    st.close();
    setBump(draw.id);
    setDraw(null);
    busy.current = false;
  };

  const locked = draw !== null || g.run.over;
  const short = t.free < 1 && g.run.cash < fee;
  const toadSays = msg ?? (short && !draw ? UI.short : null);
  const left = Math.max(0, J.pity - t.pity);
  const toad = sprite(draw?.tier === 'purple' ? 'toadHappy' : 'toad');
  const sigh = toadSays === UI.short ? sprite('toadSigh') : null;
  const den = sprite('shop');

  return (
    <div ref={rootRef} className="ts-shop" role="dialog" aria-label={UI.title} data-talisman-shop>
      <header className="ts-head">
        <b>{UI.title}</b>
        <span className="ts-fee" data-talisman-fee={fee}>{UI.fee} {comma(fee)}</span>
        <button type="button" className="ts-out" onClick={onClose} disabled={draw !== null}>{UI.close}</button>
      </header>
      <div className="ts-scroll">
        <div className="ts-pic">
          {den && <img src={den.src} alt="" draggable={false} />}
          {sigh && toadSays
            ? (
              <div className="ts-sayrow">
                <img className="ts-sigh" src={sigh.src} alt="" draggable={false} data-talisman-toad="sigh" />
                <p className="ts-say" role="status" data-talisman-say>{toadSays}</p>
              </div>
            )
            : toadSays && <p className="ts-say alone" role="status" data-talisman-say>{toadSays}</p>}
        </div>
        <div className="ts-grid">
          {TIERS.map((tier) => EFFECTS.map(({ id: fx }) => {
            const id = talismanId(fx, tier);
            const lv = draw && draw.id === id ? draw.lvBefore : (t.lv[id] ?? 0);
            return (
              <div key={id} className={'ts-cell t-' + tier + (lv > 0 ? ' own' : '')} data-talisman-cell={id} data-talisman-lv={lv}>
                {lv > 0 ? <Front fx={fx} tier={tier} lv={lv} bump={bump === id} /> : <span className="ts-q">?</span>}
              </div>
            );
          }))}
        </div>
        <div className="ts-pity" data-talisman-pity={left}>
          <span>{fill(UI.pity, left)}</span>
          <i style={{ ['--p' as string]: (J.pity - left) / J.pity } as CSSProperties} aria-hidden="true" />
        </div>
      </div>
      <footer className="ts-foot">
        {t.free > 0
          ? <button type="button" className="ts-go" data-talisman-free={t.free} disabled={locked} onClick={() => run({ type: 'talismanFree' })}>{fill(UI.free, t.free)}</button>
          : <button type="button" className="ts-go" data-talisman-draw={fee} disabled={locked || short} onClick={() => run({ type: 'talismanDraw' })}><span>{UI.draw}</span><b>{comma(fee)}</b></button>}
        <button type="button" className="ts-big" data-talisman-big={t.tokens} disabled={locked || t.tokens < 1} onClick={() => run({ type: 'talismanBig' })}>{fill(UI.big, t.tokens)}</button>
      </footer>
      {draw && st.stage && (
        <div ref={animRef} className={'ts-anim s-' + st.stage} data-talisman-stage={st.stage} onClick={tapAnim}>
          {st.stage !== 'reveal' && (
            <>
              <div className="ts-pile" aria-hidden="true">
                {[0, 1, 2, 3].map((i) => <span key={i} className={'ts-back b' + i} style={{ backgroundImage: `url(${sprite('tBack')?.src ?? ''})` }} />)}
              </div>
              <div className={'ts-fly t-' + draw.tier} style={to && st.stage !== 'shuffle' && st.stage !== 'dim' ? { left: to.left, top: to.top, width: to.width, height: to.height, marginLeft: 0, marginTop: 0 } : undefined} aria-hidden="true">
                <span className="ts-fly-in">
                  <span className="ts-fly-back" style={{ backgroundImage: `url(${sprite('tBack')?.src ?? ''})` }} />
                  <span className="ts-fly-front"><Front fx={draw.fx} tier={draw.tier} /></span>
                </span>
              </div>
            </>
          )}
          {st.stage === 'reveal' && (
            <div className="ts-reveal" data-talisman-reveal={draw.id}>
              {toad && <img className="ts-reveal-toad" src={toad.src} alt="" draggable={false} data-talisman-toad={draw.tier === 'purple' ? 'happy' : undefined} />}
              {draw.tier === 'purple' && <p className="ts-lucky" data-talisman-lucky>{UI.lucky}</p>}
              <div className="ts-reveal-card"><Front fx={draw.fx} tier={draw.tier} /></div>
              <b>{NAME[draw.fx]} Lv.{draw.lvAfter}</b>
              <p>{fxLine(draw)}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
