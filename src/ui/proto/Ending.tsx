import { useEffect } from 'react';
import { useGame } from '../../store/gameStore';
import { lifeNo } from './model';
import { rebirthOverride } from './dev';
import { sprite } from './sprites';
import { RankRebirth } from './RankingBoard';
import { LiteEndingCard } from './lite/LiteEnding';
import { despairThenRebirth } from './lite/liteBeats';
import { nextText, seenOf } from './lite/fruitText';
import { inAct2 } from '../../engine/act2';
import { LITE_ENDING_TOTAL } from '../../engine/liteEndings';

/** 엔딩 카드 → 환생(상속포기 갈래 자동) → 다음 생. */
export function EndingFlow() {
  const g = useGame((s) => s.g);
  const act = useGame((s) => s.act);
  const e = g.estate;
  useEffect(() => {
    // 명세서 단계에서 꺼졌다 켜진 경우: 가장 단순한 길(상속포기)로 자동 진행
    if (e && e.step === 'statement') act({ type: 'inherit', branch: 'renounce' });
  }, [e?.step]);
  if (!e) return null;
  if (e.step === 'card') {
    // 엔딩 40개 중 하나의 그림 카드(docs/gdd/LITE_ENDINGS.md)
    return <LiteEndingCard onNext={() => despairThenRebirth(g, () => act({ type: 'estateNext' }))} />;
  }
  if (e.step === 'statement') return <div className="pr-end"><p className="sub">…</p></div>;
  const run = g.run;
  return (
    <div className="pr-end re" role="dialog" aria-label="환생">
      <div className="re-top">
        <img src={sprite('hero')!.src} alt="" width={42} height={56} />
        <div>
          <h2>다시 눈을 뜬다</h2>
          <p>{inAct2(g) ? '폰 화면이 꺼졌다가 켜진다. 장부가 비어 있다. 까마귀 문자가 먼저 와 있다.' : '폰 화면이 꺼졌다가 켜진다. 손에 오소리의 봉투, 장부에 40만. 또 그 아침이다.'}</p>
        </div>
      </div>
      <p className="re-book" data-rebirth-book>도감 {seenOf(g)} / {LITE_ENDING_TOTAL}, {nextText(seenOf(g))}</p>
      <p className="re-stat">지난 생: 정산 {run.settleNo}번, 거래 {run.futures.closedTrades}건, 청산 {(run.stats.liqCount as number | undefined) ?? 0}번</p>
      <RankRebirth />
      <button className="go" data-next-life onClick={() => { if (act({ type: 'nextGeneration' }).ok) rebirthOverride(); }}>{lifeNo(g) + 1}번째 생 시작</button>
    </div>
  );
}
