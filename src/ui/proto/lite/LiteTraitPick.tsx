// 이번 생의 사정(재미 확장 2번): 둘째 생부터, 「다시, 어느 날」이 끝난 자리에서 카드 세 장 가운데 하나를 고른다.
// 뒤집힌 세 장을 한 번 눌러 펼치고, 하나를 고른 뒤 아래 단추로 확인한다(생에 한 번이라 잘못 누름을 막는다). 고르는 동안 시계는 멈춘다.
// 새 생이 열린 직후라 든 판이 없다: 화면을 덮어도 된다. 카드의 규칙과 글은 엔진(engine/liteTraits.ts, data/traits_lite.json).
import { useEffect, useState } from 'react';
import { useGame } from '../../../store/gameStore';
import { traitPending } from '../../../engine/liteTraits';
import { play } from '../audio';
import { RebirthTraitDeck } from './ExpansionCards';
import { traitCards, useTraitDeck } from './traitDeck';
import './liteTraitPick.css';

export function LiteTraitPick() {
  const run = useGame((s) => s.g.run);
  const ending = useGame((s) => !!s.g.pendingEnding);
  const hold = useTraitDeck((s) => s.hold);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const show = traitPending(run) && !hold && !ending;
  // 고르는 동안 정산이 지나가지 않게 시계를 멈춘다(만화 시퀀스와 같다). 고르면 멈추기 전의 빠르기로 돌린다
  useEffect(() => {
    if (!show) { setOpen(false); setSel(null); return; }
    const st = useGame.getState();
    const before = st.speed;
    st.setSpeed(0);
    return () => useGame.getState().setSpeed(before);
  }, [show]);
  if (!show) return null;
  const cards = traitCards(run.traitOffer ?? []);
  const choose = (id: string) => {
    play('ui_tap');
    if (!open) setOpen(true); // 첫 누름은 펼치기만 한다
    else setSel(id);
  };
  const confirm = () => {
    if (!sel) return;
    if (useGame.getState().act({ type: 'pickTrait', id: sel }).ok) play('paw_stamp');
  };
  return (
    <div className="lt-trait-pick" role="dialog" aria-modal="true" aria-label="이번 생의 사정" data-trait-pick={open ? 'open' : 'shut'}>
      <h2>이번 생의 사정</h2>
      <RebirthTraitDeck traits={cards} selectedId={sel} revealed={open} tag="" label="이번 생의 사정, 셋 가운데 하나" onSelect={choose} />
      {/* 확인 단추는 늘 자리를 차지한다(카드가 펼쳐질 때 화면이 밀리지 않게). 고르기 전에는 흐리고 눌리지 않는다 */}
      <button className="lt-trait-go" data-trait-go disabled={!sel} onClick={confirm}>{sel ? '이 사정으로 산다' : '하나를 고른다'}</button>
    </div>
  );
}
