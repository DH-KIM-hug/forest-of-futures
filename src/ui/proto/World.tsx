// 집 그림 위에 주인공과 방문객을 발밑 좌표 순서로 그린다.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useGame } from '../../store/gameStore';
import { useProto } from './protoStore';
import { comma } from '../../engine/util';
import { C, O, Badger, Spiky, Round, Device } from './art';
import { SvgSay } from './speech';
import { flyIcons, tintAt, useClock, reduced } from './fx';
import { houseDefs } from '../../engine/data';
import { COLLECTOR_NAME } from './text';
import { HOME_IMG, FLOOR_PATCH, HERO_SPOT, HERO_H, VISITOR_SPOT, WALLET_SPOT, homeCam, type Pt } from './home';
import { HOME_BY_LEVEL, sprite, spriteOr, blinkOf, type SpriteId } from './sprites';
import { aliveStyle, useBlink } from './alive';
import { Think } from './Think';
import { winTier, type HeroMood } from './tension';

/** 그림 픽셀 → SVG 단위(390 너비) */
const K = 390 / HOME_IMG.w;
const VB_H = HOME_IMG.h * K;
const at = (p: Pt): Pt => [p[0] * K, p[1] * K];
const pct = (v: number, of: number) => `${((v / of) * 100).toFixed(3)}%`;
type Item = { y: number; key: string; node: ReactNode };

/** 눈을 깜빡이는 그림(SVG): 눈 뜬 그림 위에 눈 감은 겹을 투명하게 올려 두고, 깜빡임 타이머가 잠깐 보이게 한다 */
function BlinkImage({ id, x, y, w, h }: { id: SpriteId; x: number; y: number; w: number; h: number }) {
  const ref = useBlink<SVGImageElement>();
  const b = blinkOf(id);
  const img = sprite(id)!;
  return <>
    <image href={img.src} x={x} y={y} width={w} height={h} />
    {b && <image ref={ref} data-blink={id} href={b} x={x} y={y} width={w} height={h} style={{ opacity: 0 }} />}
  </>;
}

export function World({ near, mood = 'idle', cover, net }: { near: boolean; mood?: HeroMood; cover: number; net: number | null }) {
  const g = useGame((s) => s.g);
  const collector = useProto((s) => s.collector);
  const waiting = useProto((s) => s.waiting);
  const talking = useProto((s) => s.scenes.length > 0);
  const cheer = useProto((s) => s.cheer);
  const thinking = useProto((s) => !!s.think);
  const run = g.run;
  const now = useClock();
  const tint = tintAt(now);
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 390, h: 690, hud: 180 });

  // 세상 칸과 HUD 의 크기를 잰다(구도 계산에 쓴다)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const hud = document.querySelector<HTMLElement>('.pr-hud');
    const measure = () => setBox((o) => { const n = { w: el.clientWidth, h: el.clientHeight, hud: hud?.offsetHeight ?? 0 }; return o.w === n.w && o.h === n.h && o.hud === n.hud ? o : n; });
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    if (hud) ro.observe(hud);
    return () => ro.disconnect();
  }, []);
  const cam = homeCam({ ...box, cover });

  const [hx, hy] = at(HERO_SPOT);
  const hh = HERO_H * K;
  const justLiq = !!run.lastClose?.liq && run.tick - run.lastClose.tick < 25;
  const cheering = !!cheer && !near && !justLiq;
  const phone = run.futures.open;
  const heroId: SpriteId = near ? 'heroNear' : mood === 'frozen' && sprite('heroFrozen') ? 'heroFrozen' : cheering && phone ? 'heroHappy' : justLiq ? 'heroSad' : !phone ? 'heroEmpty' : mood === 'hop' ? 'heroHappy' : mood === 'pace' ? 'heroWalk' : 'hero';
  const heroImg = spriteOr(heroId, 'hero')!;
  const hScale = heroId === 'heroSad' ? 0.9 : heroId === 'heroHappy' ? 1.1 : 1;
  const hw = hh * hScale * (heroImg.w / heroImg.h);
  const heroCls = near || mood === 'frozen' ? ' stare' : cheering || mood === 'hop' ? ' hopjoy' : mood === 'pace' ? ' pace' : mood === 'phone' ? ' phone' : ' al';

  // ── 정산 때 나가는 돈(U-43): 도토리 숫자에서 추심원에게로 붉은 "−"가 줄지어 간다 ──
  useEffect(() => {
    if (!collector || collector.interest <= 0 || collector.overdue || reduced()) return;
    const t = window.setTimeout(() => {
      const from = document.getElementById('pr-acorn-ic')?.getBoundingClientRect() ?? null;
      const to = document.getElementById('pr-collector')?.getBoundingClientRect() ?? null;
      flyIcons('<b class="fly-minus">−</b>', from, to, 7, { size: 20 });
    }, 700);
    return () => window.clearTimeout(t);
  }, [collector?.at]);

  const items: Item[] = [];
  // 콜드월렛(작은 상자 위)
  if (Object.keys(run.wallet).length > 0) {
    const [dx, dy] = at(WALLET_SPOT);
    items.push({ y: dy + 30, key: 'dev', node: (
      <g className="pr-wal-hit" data-hl="walletDev" role="button" tabIndex={0} aria-label="콜드월렛 열기" onClick={() => useProto.getState().patch({ wallet: true })} onKeyDown={(e) => { if (e.key === 'Enter') useProto.getState().patch({ wallet: true }); }}>
        <circle cx={dx} cy={dy - 10} r={24} fill="transparent" />
        <ellipse cx={dx} cy={dy + 2} rx={10} ry={4} fill="#5A3A1E" opacity={0.18} />
        <g id="pr-wallet-dev">{sprite('wallet') ? <image data-art="wallet" href={sprite('wallet')!.src} x={dx - 14} y={dy - 30} width={28} height={32} /> : <Device x={dx} y={dy - 14} k={0.8} />}</g>
      </g>
    ) });
  }
  items.push({ y: hy, key: 'hero', node: (
    <g id="pr-hero" data-mood={near ? 'frozen' : mood} data-art={heroId}>
      <ellipse cx={hx + 1} cy={hy - 1} rx={hw * 0.42} ry={4.5} fill="#5A3A1E" opacity={0.2} />
        <g className={'pa-hero' + heroCls} style={{ transformOrigin: `${hx}px ${hy}px`, ...aliveStyle('hero') }}>
          {heroId === 'hero' || heroId === 'heroEmpty'
            ? <BlinkImage id={heroId} x={hx - hw / 2} y={hy - hh * hScale} w={hw} h={hh * hScale} />
            : <image href={heroImg.src} x={hx - hw / 2} y={hy - hh * hScale} width={hw} height={hh * hScale} />}
        </g>
      {(near || mood === 'frozen' || mood === 'pace') && <path className="pa-sweat" d={`M${hx - 16} ${hy - hh + 6} q-5 8 0 11 q5 -3 0 -11z`} fill="#BFE3F2" stroke={O} strokeWidth={1.6} />}
    </g>
  ) });
  // 추심원: 뒷벽 둥근 문으로 들어와 문 앞에 선다. 기다리는 동안에는 장부를 톡톡 두드린다. 이자를 받으면 고개를 끄덕인다
  const [cx0, cy0] = at(VISITOR_SPOT);
  const colImg = sprite('cCollector');
  const cw = colImg ? 52 * (colImg.w / colImg.h) : 0;
  const col = (cls: string) => colImg
    ? <g id="pr-collector" className={'pa-npc ' + cls} style={{ transformOrigin: `${cx0}px ${cy0}px`, ...aliveStyle('collector') }} data-art="cCollector"><BlinkImage id="cCollector" x={cx0 - cw / 2} y={cy0 - 52} w={cw} h={52} /></g>
    : <Badger cx={cx0} cy={cy0} h={52} />;
  if (waiting) {
    items.push({ y: cy0, key: 'colwait', node: <g className="pa-walkin door">{col('al taps')}<g transform={`translate(${cx0 - 40} ${cy0 - 60})`}><rect x={0} y={-18} width={80} height={18} rx={9} fill={O} /><text x={40} y={-5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">{COLLECTOR_NAME}</text></g></g> });
  } else if (collector && collector.interest > 0) {
    const left = collector.overdue ? 1 - collector.fill : 0;
    items.push({ y: cy0, key: `col${collector.at}`, node: (
      <g key={`col${collector.at}`} className="pa-walkin door">
        {col(collector.overdue ? 'al' : 'al nod')}
        <g transform={`translate(${cx0 - 34} ${cy0 - 70})`}>
          <text x={34} y={-6} textAnchor="middle" fontSize={12} fill="#B8432C" className="pa-t pa-lbl">이자 {comma(collector.interest)}</text>
          <rect x={0} y={0} width={68} height={11} rx={5.5} fill="#fff" stroke={O} strokeWidth={2} />
          <rect className="pa-cut" x={2} y={2} width={64} height={7} rx={3.5} fill={C.red} style={{ ['--left' as string]: left }} />
        </g>
      </g>
    ) });
  }
  items.sort((a, b) => a.y - b.y);

  const houseName = houseDefs[run.house]?.name ?? '빈 오두막';
  const home = HOME_BY_LEVEL[Math.min(run.house, HOME_BY_LEVEL.length - 1)] ?? sprite('home')!;
  const patch = sprite('floorPatch')!;
  /** 말풍선: 손님 머리 위, 화면 오른쪽을 넘지 않게 */
  const bubble = (w: number): { x: number; tail: number } => { const x = Math.max(6, Math.min(cx0 - 20, 384 - w)); return { x, tail: Math.max(8, Math.min(w - 26, cx0 - x - 4)) }; };
  return (
    <div ref={ref} className={'pr-world home' + (near ? ' near' : '') + (tint.night ? ' night' : '')} aria-label={houseName} role="img">
      <div className="pr-stage" style={{ height: cam.imgH, transform: `translate3d(0, ${cam.top}px, 0)` }} data-cam={cam.top}>
        <img className="bg" src={home.src} alt="" draggable={false} />
        <svg className="fg" viewBox={`0 0 390 ${VB_H.toFixed(2)}`} preserveAspectRatio="none">
          <image href={patch.src} x={FLOOR_PATCH[0] * K} y={FLOOR_PATCH[1] * K} width={FLOOR_PATCH[2] * K} height={FLOOR_PATCH[3] * K} />
          {items.map((it) => <g key={it.key}>{it.node}</g>)}
          {!waiting && collector && collector.interest > 0 && (
            collector.overdue
              ? <Spiky key={`sb${collector.at}`} {...bubble(168)} y={cy0 - 126} w={168} h={30} text={<SvgSay who="collector" text="오늘 건 연체로 적을게요." delay={0.9} mute={talking} />} />
              : <Round key={`rb${collector.at}`} {...bubble(176)} y={cy0 - 124} w={176} h={28} text={<SvgSay who="collector" text={`이자 ${comma(collector.interest)} 받았어요.`} delay={0.9} mute={talking} />} />
          )}
          {waiting && <Round {...bubble(220)} y={cy0 - 114} w={220} h={28} text={<SvgSay who="collector" text="사무소 가실 거면 길 그려 드릴게요." delay={0.9} mute={talking} />} />}
          {net !== null && !cheering && !talking && !thinking && (
            <g className={'pr-herotag ' + (net >= 0 ? 'up' : 'dn')} data-herotag={Math.round(net)} transform={`translate(${hx + 30} ${hy - hh * hScale - 12})`}>
              <rect x={-36} y={-17} width={72} height={19} rx={7} />
              <text x={0} y={-3} textAnchor="middle" fontSize={12.5} className="pa-t">폰 {net >= 0 ? '+' : '−'}{comma(Math.abs(Math.round(net)))}</text>
            </g>
          )}
          {cheering && cheer && (
            <g className="pr-cheerbn" data-cheer-banner>
              <text x={hx + 26} y={hy - hh * 1.1 - 30} textAnchor="middle" fontSize={17} className="pa-t pa-lbl">+{comma(cheer.amount)}</text>
              <text x={hx + 26} y={hy - hh * 1.1 - 13} textAnchor="middle" fontSize={11.5} className="pa-t pa-lbl s">{winTier(cheer.roe).word || '땄다'}!</text>
            </g>
          )}
        </svg>
        <Think cls="home" style={{ left: pct(HERO_SPOT[0], HOME_IMG.w), top: pct(HERO_SPOT[1] - HERO_H - 34, HOME_IMG.h) }} />
      </div>
      <div className="pr-place" aria-hidden="true">{houseName}</div>
      <div className="pr-tint" style={{ background: tint.color, opacity: tint.op }} />
      {near && <div className="pr-gloom" />}
    </div>
  );
}
