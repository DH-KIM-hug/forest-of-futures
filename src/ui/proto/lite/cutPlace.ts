// 거래 화면에서 만화 컷이 놓이는 자리.
// 체결 뒤에 뜨는 컷은 차트 위 가운데에 크게 뜬다(사용자 2026-11-30 「가운데 전면 차트 가려서 나와도 되지 않을까」,
// 2026-12-08 「체결하고 난 컷신은 다 차트 위에서도 보여줘도 된다」): 걸 때(lev, lev100), 닫힌 뒤(liq, first, win, streak, read).
// 판을 든 채 뜨는 컷(near, pray), 정산 전에 문 두드리는 컷(knock), 청산 뒤 또 빌리는 컷(sign)은 머리 아래 띠에 작게 뜬다.
// 청산 임박 게이트(watch.ts)는 그대로다: 다른 판이 청산 코앞이면 차트 위 컷도 기다린다.
export const AFTER_FILL_CUTS = ['lev', 'lev100', 'liq', 'first', 'win', 'streak', 'read'] as const;
export const overChart = (kind: string): boolean => (AFTER_FILL_CUTS as readonly string[]).includes(kind);
