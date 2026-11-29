import { useEffect, useRef, useState } from 'react';
import { useGame } from '../../store/gameStore';
import { Art } from '../common/Art';
import { NPC_ART, heroArt } from '../assets';
import { anyOverdue, heroPose, standingCreditors, visitModel } from '../vm/village';
import { useUI } from '../uiStore';

export function Stage() {
  const g = useGame((s) => s.g);
  const open = useUI((s) => s.open);
  const sheet = useUI((s) => s.sheet);
  const run = g.run;
  const [joy, setJoy] = useState(false);
  const lastStamps = useRef<number>(run.stats.stamps ?? 0);

  const nearLiq = Object.values(run.positions).some((p) => p.marginCalled);
  const pose = heroPose({
    over: run.over, overdueNear: anyOverdue(g), nearLiq, tapping: false, stage: run.futures.open ? 2 : 1, flashJoy: joy, greedy: false,
  });

  useEffect(() => {
    const now = run.stats.stamps ?? 0;
    if (now > lastStamps.current) {
      setJoy(true);
      const t = window.setTimeout(() => setJoy(false), 1500);
      lastStamps.current = now;
      return () => window.clearTimeout(t);
    }
    lastStamps.current = now;
  }, [run.stats.stamps]);

  const visit = visitModel(g);
  const standing = standingCreditors(g);

  return (
    <div className="stage s0" aria-label="마을">
      <div className="ground" />
      <div className="stage-tap"><Art id={heroArt(pose)} className="hero" alt="다로미" /></div>
      {standing.map((id, i) => (
        <button key={id} className="standing" style={{ right: 8 + i * 58 }} onClick={() => open({ k: 'lender', id })} aria-label={`${id === 'shark1' ? '오소리' : '독사'}가 일터 앞에 서 있습니다`}>
          <Art id={NPC_ART[id]} />
        </button>
      ))}
      {visit && sheet === null && (
        <button className="visitor" onClick={() => open({ k: 'visit' })} aria-label={`${visit.name}의 방문`}>
          <Art id={NPC_ART[visit.by] ?? 'npc_weasel'} /><i>!</i>
        </button>
      )}
    </div>
  );
}
