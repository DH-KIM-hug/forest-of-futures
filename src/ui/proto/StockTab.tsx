// 증권 탭(라이트, 사용자 결정 2026-11-29): 원금을 다 갚고 순자산 100만 원을 넘으면 열린다(stockUnlock.ts). 이 파일은 탭 자리만 — 매매와 배당은 다음 단계.
/** 잠긴 증권 탭을 누르면 뜨는 한 줄 */
export const STOCK_LOCK_HINT = '원금을 다 갚고, 순자산이 100만 원을 넘으면 열려요.';

export function StockTab() {
  return (
    <div className="stock-tab" data-stock-tab style={{ padding: '18px 16px', color: '#1E140E' }}>
      <h3 style={{ margin: '0 0 8px', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: 22 }}>증권</h3>
      <p style={{ margin: 0, fontSize: 14, fontWeight: 700, lineHeight: 1.5 }}>증권 창구가 열렸다. 살 수 있는 주식은 곧 올라온다.</p>
    </div>
  );
}
