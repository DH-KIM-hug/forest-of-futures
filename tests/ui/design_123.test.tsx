// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { act, createRef } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTickImpulse,
  sampleTickImpulse,
  showHeadAccessoryOn,
  streakAccessoryFor,
} from '../../src/ui/proto/lite/daromiJuice';
import { LitePosition } from '../../src/ui/proto/lite/LitePosition';
import {
  CrowdTugBar,
  RebirthTraitDeck,
  StockCertificateCard,
  VipReadingRoomCard,
} from '../../src/ui/proto/lite/ExpansionCards';

const manifest: Record<string, { frames: number; w: number; h: number }> = JSON.parse(
  readFileSync(resolve('src/ui/proto/img/v6/hero/sheets/manifest.json'), 'utf8'),
);

describe('Part 1: 다로미 실시간 리액션, 연승 소품, 로비 WebP 시트', () => {
  it('연승 구간에 맞는 소품을 고른다 (3: 별핀, 5: 왕관, 10+: 선글라스)', () => {
    expect(streakAccessoryFor(0)).toBe('none');
    expect(streakAccessoryFor(2)).toBe('none');
    expect(streakAccessoryFor(3)).toBe('star');
    expect(streakAccessoryFor(4)).toBe('star');
    expect(streakAccessoryFor(5)).toBe('crown');
    expect(streakAccessoryFor(9)).toBe('crown');
    expect(streakAccessoryFor(10)).toBe('shades');
  });

  it('급등/급락 틱 임펄스가 작은 잡음은 무시하고 방향에 맞게 탄성 변형을 만든다', () => {
    expect(createTickImpulse(0.4)).toBeNull();
    const up = createTickImpulse(12)!;
    up.elapsed = up.duration / 2;
    const upS = sampleTickImpulse(up);
    expect(upS.dy).toBeLessThan(-2);
    expect(upS.sy).toBeGreaterThan(1);

    const dn = createTickImpulse(-12)!;
    dn.elapsed = dn.duration / 2;
    const dnS = sampleTickImpulse(dn);
    expect(dnS.sy).toBeLessThan(1);
    expect(dnS.dy).toBeGreaterThan(0);
  });

  it('등 돌린 턴·거꾸로 공중제비·머리 위 폰·청산 바닥 프레임에서는 머리 소품을 숨긴다', () => {
    expect(showHeadAccessoryOn('calm', 0)).toBe(true);
    expect(showHeadAccessoryOn('elation_200', 0)).toBe(true);
    expect(showHeadAccessoryOn('gain_flip_encore', 6)).toBe(false);
    expect(showHeadAccessoryOn('a30_gain_turn', 4)).toBe(false);
    expect(showHeadAccessoryOn('gain_overhead', 2)).toBe(false);
    expect(showHeadAccessoryOn('liq_down', 0)).toBe(false);
  });

  it('로비·프롤로그용 6종 WebP 시트가 manifest에 정상 등록되어 있다', () => {
    for (const name of ['empty', 'walk', 'walk_empty', 'walk_front', 'walk_back', 'wheel']) {
      expect(manifest[name]?.frames, `${name} missing`).toBeGreaterThanOrEqual(2);
    }
  });
});

describe('Part 2 & Part 3: 목도장 세트, 심박 그림자, 확장 비주얼 컴포넌트', () => {
  let host: HTMLElement;
  let root: ReturnType<typeof createRoot>;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  const renderPos = (o: Partial<Parameters<typeof LitePosition>[0]>) =>
    act(() =>
      root.render(
        <LitePosition
          amount={12000}
          roe={120}
          label="익절"
          leverage={null}
          result="tp"
          filledAt={null}
          settlementShort={false}
          danger={0}
          liquidation="1,000"
          direction={1}
          executionKey="k1"
          panelRef={createRef<HTMLDivElement>()}
          {...o}
        />,
      ),
    );

  it('체결 결과에 따라 강제청산 / 대풍년 / 전설의 도토리 목도장을 찍고 기사회생과 겹치지 않는다', () => {
    renderPos({ result: 'tp', roe: 140 });
    expect(host.querySelector('.lt-verdict-stamp')?.textContent).toBe('대풍년');
    expect(host.querySelector('.lt-verdict-stamp')?.getAttribute('data-verdict')).toBe('harvest');

    renderPos({ result: 'tp', roe: 540 });
    expect(host.querySelector('.lt-verdict-stamp')?.textContent).toBe('전설의 도토리');
    expect(host.querySelector('.lt-verdict-stamp')?.getAttribute('data-verdict')).toBe('legend');

    renderPos({ result: 'liq', roe: -100, amount: -5000 });
    expect(host.querySelector('.lt-verdict-stamp')?.textContent).toBe('강제청산');
    expect(host.querySelector('.lt-verdict-stamp')?.getAttribute('data-verdict')).toBe('liq');

    // 기사회생 도장이 있으면 기사회생만 우선 표시
    renderPos({ result: 'tp', roe: 180, savePct: 0.05 });
    expect(host.querySelector('.lt-save')?.textContent).toBe('기사회생');
    expect(host.querySelector('.lt-verdict-stamp')).toBeNull();
  });

  it('보유 중 위험도 0.78 이상이면 다로미 심박 그림자 속성이 켜진다', () => {
    renderPos({ leverage: 50, result: undefined, danger: 0.85, label: '평가 손익' });
    expect(host.querySelector('.lt-daromi')?.getAttribute('data-heartbeat')).toBe('true');

    renderPos({ leverage: 50, result: undefined, danger: 0.3, label: '평가 손익' });
    expect(host.querySelector('.lt-daromi')?.hasAttribute('data-heartbeat')).toBe(false);
  });

  it('Part 3 컴포넌트(리딩방·실물 주권·목판화 환생 카드·군중 줄다리기)가 상태에 맞게 렌더된다', () => {
    const onJoin = vi.fn();
    const onSelect = vi.fn();
    act(() =>
      root.render(
        <>
          <VipReadingRoomCard
            leaderName="뱀박사"
            roomTitle="비밀방"
            winRateClaim="적중률 99%"
            signalText="DTC 50배 롱"
            joined={false}
            joinFeeLabel="5,000 도토리"
            messages={[{ who: '너구리', text: '3가마 땄어요', time: '방금' }]}
            onJoin={onJoin}
          />
          <StockCertificateCard
            serial="제 0042호"
            kindLabel="기관 인수"
            name="부엉이 저축은행"
            subtitle="배당 2.4%"
            priceText="18,400 도토리"
            changePct={4.8}
            ownedPct={52}
            dividendStamps={3}
          />
          <RebirthTraitDeck
            selectedId="tail"
            traits={[
              { id: 'tail', numeral: 'I', icon: 'tail', title: '강철 꼬리', benefit: '여유 +10%', risk: '생활비 +15%' },
              { id: 'ticket', numeral: 'II', icon: 'ticket', title: '밀수꾼', benefit: '쿠폰 +5', risk: '고배율 지연' },
              { id: 'rope', numeral: 'III', icon: 'tightrope', title: '곡예사', benefit: '생환 보너스', risk: '이자 +2%' },
            ]}
            onSelect={onSelect}
          />
          <CrowdTugBar longPct={84} />
        </>,
      ),
    );

    expect(host.querySelector('.exp-vip-signal')?.getAttribute('data-locked')).toBe('true');
    expect(host.querySelector('.exp-vip-sub')?.textContent).toBe('방장 뱀박사, 실시간 비밀 신호'); // 화면 글에 가운데점이 없다
    expect(host.querySelector('.exp-cert-seal')?.textContent).toContain('대주주');
    expect(host.querySelector('.exp-cert-plaque')?.textContent).toContain('다로미 산하');
    expect(host.querySelectorAll('.exp-postage[data-stamped="true"]').length).toBe(3);
    expect(host.querySelectorAll('.exp-trait-card').length).toBe(3);
    expect(host.querySelector('.exp-tug-weasel')?.getAttribute('data-side')).toBe('right');
  });
});
