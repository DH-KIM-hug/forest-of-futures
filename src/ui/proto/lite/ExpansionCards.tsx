import './expansionCards.css';

/* ============================================================================
 * Part 3 확장 콘텐츠 공용 비주얼 컴포넌트 (Phase 2~5 바로 연결용)
 * - VipReadingRoomCard: 불법 VIP 리딩방 (형광 찌라시 + 바람잡이 톡방)
 * - StockCertificateCard: 숲속 실물 주권 증서 (배당 도토리 우표 + 51% 대주주 인장)
 * - RebirthTraitDeck: 환생 특성 3택 1 목판화 카드
 * - CrowdTugBar: 실시간 군중 롱/숏 줄다리기 + 80% 쏠림 시 족제비 귀 빼꼼
 * ============================================================================ */

export interface VipShillMessage {
  who: string;
  text: string;
  time: string;
}

export interface VipReadingRoomProps {
  leaderName: string;
  roomTitle: string;
  winRateClaim: string;
  signalText: string;
  joined: boolean;
  joinFeeLabel: string;
  messages: VipShillMessage[];
  onJoin?: () => void;
  onBlock?: () => void;
}

export function VipReadingRoomCard({
  leaderName,
  roomTitle,
  winRateClaim,
  signalText,
  joined,
  joinFeeLabel,
  messages,
  onJoin,
  onBlock,
}: VipReadingRoomProps) {
  return (
    <article className="exp-vip" aria-label="불법 VIP 리딩방">
      <div className="exp-vip-banner">
        <span className="exp-vip-badge">긴급 특급</span>
        <span>★ {winRateClaim} ★</span>
      </div>
      <div className="exp-vip-head">
        <span className="exp-vip-avatar" aria-hidden="true">🐍</span>
        <div>
          <h4 className="exp-vip-title">{roomTitle}</h4>
          <div className="exp-vip-sub">방장 {leaderName} · 실시간 비밀 신호</div>
        </div>
      </div>
      <div className="exp-vip-signal" data-locked={!joined}>
        {signalText}
      </div>
      <ul className="exp-vip-chat" aria-label="방 댓글">
        {messages.map((m, idx) => (
          <li key={idx}>
            <b>{m.who}</b>
            <span>{m.text}</span>
            <small>{m.time}</small>
          </li>
        ))}
      </ul>
      <div className="exp-vip-actions">
        <button type="button" className="exp-vip-join" onClick={onJoin}>
          {joined ? 'VIP 신호 수신 중' : `입장하기 (${joinFeeLabel})`}
        </button>
        <button type="button" className="exp-vip-block" onClick={onBlock}>
          차단
        </button>
      </div>
    </article>
  );
}

export interface StockCertificateProps {
  serial: string;
  kindLabel: string;
  name: string;
  subtitle: string;
  priceText: string;
  changePct: number;
  ownedPct: number;
  /** 받은 배당 횟수(0~5개 도토리 우표가 찍힘) */
  dividendStamps: number;
  onBuy?: () => void;
}

export function StockCertificateCard({
  serial,
  kindLabel,
  name,
  subtitle,
  priceText,
  changePct,
  ownedPct,
  dividendStamps,
  onBuy,
}: StockCertificateProps) {
  const majority = ownedPct >= 51;
  const clampedPct = Math.max(0, Math.min(100, ownedPct));
  const clampedStamps = Math.max(0, Math.min(5, dividendStamps));
  return (
    <article className="exp-cert" data-majority={majority ? 'true' : undefined} aria-label={`${name} 주권 증서`}>
      <div className="exp-cert-top">
        <span>{serial}</span>
        <span className="exp-cert-kind">{kindLabel}</span>
      </div>
      <div className="exp-cert-body">
        <div>
          <h4 className="exp-cert-name">{name}</h4>
          <div className="exp-cert-sub">{subtitle}</div>
          {majority && <span className="exp-cert-plaque">🏛️ 다로미 산하</span>}
        </div>
        <div className="exp-cert-price">
          <strong>{priceText}</strong>
          <span data-dir={changePct >= 0 ? 'up' : 'down'}>
            {changePct >= 0 ? '+' : '−'}{Math.abs(changePct).toFixed(1)}%
          </span>
        </div>
      </div>
      <div className="exp-cert-stake">
        <div className="exp-cert-stake-head">
          <span>보유 지분 {clampedPct.toFixed(1)}%</span>
          <span>51% 경영권 인수</span>
        </div>
        <div className="exp-cert-bar" role="progressbar" aria-valuenow={Math.round(clampedPct)} aria-valuemin={0} aria-valuemax={100}>
          <i style={{ width: `${clampedPct}%` }} />
        </div>
      </div>
      <div className="exp-cert-stamps">
        <div className="exp-cert-stamp-row" aria-label={`배당 우표 ${clampedStamps}개`}>
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i} className="exp-postage" data-stamped={i < clampedStamps ? 'true' : undefined}>
              {i < clampedStamps ? '🌰' : '·'}
            </span>
          ))}
        </div>
        {onBuy && (
          <button type="button" className="exp-vip-block" onClick={onBuy}>
            매수하기
          </button>
        )}
      </div>
      {majority && (
        <b className="exp-cert-seal" aria-label="대주주 취임 인장">
          대주주<br />취임
        </b>
      )}
    </article>
  );
}

export type TraitIconKind = 'tail' | 'ticket' | 'tightrope' | 'acorn';

export interface RebirthTraitOption {
  id: string;
  numeral: string;
  icon: TraitIconKind;
  title: string;
  benefit: string;
  risk: string;
}

function WoodcutEmblem({ kind }: { kind: TraitIconKind }) {
  const stroke = '#2b1e14';
  if (kind === 'tail') {
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M10 28C7 22 9 11 18 9C25 8 28 14 25 20C23 24 18 25 16 28Z" fill="#d98936" stroke={stroke} strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M13 24C12 18 15 13 21 12" stroke={stroke} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'ticket') {
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <rect x="6" y="10" width="24" height="16" rx="2.5" fill="#f5d57a" stroke={stroke} strokeWidth="2.2" />
        <line x1="14" y1="10" x2="14" y2="26" stroke={stroke} strokeWidth="1.8" strokeDasharray="3 2" />
        <circle cx="22" cy="18" r="3.5" fill="#d9483b" stroke={stroke} strokeWidth="1.5" />
      </svg>
    );
  }
  if (kind === 'tightrope') {
    return (
      <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <line x1="4" y1="26" x2="32" y2="22" stroke="#c43d2b" strokeWidth="2.2" strokeDasharray="4 2" />
        <circle cx="18" cy="14" r="6" fill="#e59a46" stroke={stroke} strokeWidth="2.2" />
        <path d="M10 18L26 15" stroke={stroke} strokeWidth="2" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M10 16C10 23 14 28 18 29C22 28 26 23 26 16Z" fill="#d98936" stroke={stroke} strokeWidth="2.2" />
      <path d="M8 16C8 11 12 8 18 8C24 8 28 11 28 16Z" fill="#7a4c22" stroke={stroke} strokeWidth="2.2" />
      <path d="M18 8V5" stroke={stroke} strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export interface RebirthTraitDeckProps {
  traits: RebirthTraitOption[];
  selectedId: string | null;
  revealed?: boolean;
  onSelect?: (id: string) => void;
}

export function RebirthTraitDeck({ traits, selectedId, revealed = true, onSelect }: RebirthTraitDeckProps) {
  return (
    <div className="exp-deck" role="radiogroup" aria-label="가문의 유산 특성 3택 1">
      {traits.map(t => {
        const picked = selectedId === t.id;
        return (
          <button
            key={t.id}
            type="button"
            className="exp-trait-card"
            data-face={revealed ? 'front' : 'back'}
            aria-pressed={picked}
            onClick={() => onSelect?.(t.id)}
          >
            {!revealed ? (
              <>
                <span style={{ fontSize: 11, letterSpacing: '.12em' }}>{t.numeral}</span>
                <span style={{ fontSize: 22 }} aria-hidden="true">🌰</span>
                <span style={{ fontSize: 11 }}>눌러서 펼치기</span>
              </>
            ) : (
              <>
                {picked && <span className="exp-trait-pick">선택</span>}
                <div className="exp-trait-num">
                  <span>{t.numeral}</span>
                  <span>유산 패</span>
                </div>
                <div className="exp-trait-art">
                  <WoodcutEmblem kind={t.icon} />
                </div>
                <h4 className="exp-trait-title">{t.title}</h4>
                <div className="exp-trait-plus">+ {t.benefit}</div>
                <div className="exp-trait-risk">− {t.risk}</div>
              </>
            )}
          </button>
        );
      })}
    </div>
  );
}

export interface CrowdTugBarProps {
  /** 군중 롱 비율 (0~100) */
  longPct: number;
}

export function CrowdTugBar({ longPct }: CrowdTugBarProps) {
  const lp = Math.max(0, Math.min(100, Math.round(longPct)));
  const sp = 100 - lp;
  const skewedRight = lp >= 80;
  const skewedLeft = sp >= 80;
  const skewed = skewedRight || skewedLeft;
  return (
    <div className="exp-tug" aria-label={`군중 롱 ${lp}% 숏 ${sp}%`}>
      <div className="exp-tug-head">
        <span className="exp-tug-long">롱 {lp}%</span>
        {skewed && <span className="exp-tug-warn">쏠림 주의</span>}
        <span className="exp-tug-short">숏 {sp}%</span>
      </div>
      <div className="exp-tug-track">
        <div className="exp-tug-fill" style={{ width: `${lp}%` }} />
        <span className="exp-tug-knot" style={{ left: `${lp}%` }} aria-hidden="true" />
        {skewed && (
          <svg
            className="exp-tug-weasel"
            data-side={skewedRight ? 'right' : 'left'}
            viewBox="0 0 24 18"
            fill="none"
            aria-hidden="true"
          >
            {/* 반대편에서 빼꼼 고개 내미는 족제비 귀 실루엣 */}
            <path d="M4 17L6 5L11 12H13L18 5L20 17Z" fill="#2b2116" />
            <circle cx="9.5" cy="14" r="1.2" fill="#f7c948" />
            <circle cx="14.5" cy="14" r="1.2" fill="#f7c948" />
          </svg>
        )}
      </div>
    </div>
  );
}
