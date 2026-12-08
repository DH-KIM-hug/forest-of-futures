// 진입 화면은 라이트 하나다(U-75, 2026-12-08 「라이트로 통일 본편은 다 삭제」): 옛 메인 게임(?proto=0), 옛 클리커 판(&classic=1, &lite=0), 디버그 화면(?debug=1)은 없다
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it.each(['/', '/?proto=1', '/?proto=0', '/?classic=1', '/?lite=0', '/?debug=1', '/?debug=1&proto=0', '/?proto=0&classic=1&lite=0'])('%s 어떤 주소로 와도 라이트다', async (url) => {
  vi.stubGlobal('window', { location: new URL(url, 'http://localhost') });
  vi.resetModules();
  const config = await import('../../src/ui/proto/config');
  // 진입 갈래를 고르던 값이 없다
  expect('entry' in config).toBe(false);
  expect('isProto' in config).toBe(false);
  expect('isLite' in config).toBe(false);
});

it('앱은 라이트 화면 하나만 그린다: 옛 메인 게임과 디버그 화면 파일이 없다', () => {
  for (const f of ['src/ui/Game.tsx', 'src/DebugApp.tsx', 'src/NetBadge.tsx', 'src/ui/village', 'src/ui/trade', 'src/ui/overlays', 'src/ui/common', 'src/ui/styles.css']) expect(existsSync(f), f).toBe(false);
  const app = readFileSync('src/App.tsx', 'utf8');
  expect(app).toMatch(/ProtoApp/);
  expect(app).not.toMatch(/Game|DebugApp|entry/);
});

/** src 아래의 코드 파일 전부 */
function codeFiles(dir: string, acc: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) codeFiles(p, acc);
    else if (/\.(ts|tsx)$/.test(p)) acc.push(p);
  }
  return acc;
}

it('화면 코드에 본편 갈래가 없다: 라이트인지 묻는 값(isLite)을 아무도 읽지 않는다', () => {
  const users = codeFiles('src').filter((f) => /\bisLite\b/.test(readFileSync(f, 'utf8')));
  expect(users).toEqual([]);
});

it('옛 클리커 판의 화면 파일이 없다(집 탭, 집 안 그림, 콜드월렛, 옛 프롤로그, 옛 장면 건너뛰기)', () => {
  for (const f of ['src/ui/proto/Lot.tsx', 'src/ui/proto/World.tsx', 'src/ui/proto/Wallet.tsx', 'src/ui/proto/Prologue.tsx', 'src/ui/dev.ts']) expect(existsSync(f), f).toBe(false);
});

it('옛 첫 생의 길이 없다(첫 대출까지 이끄는 길, 짜 둔 시세 튜토리얼, 집 화면 배치): 파일도, 그 길이 읽던 화면 상태도', () => {
  for (const f of ['src/ui/proto/guided.ts', 'src/ui/proto/tutorial.ts', 'src/ui/proto/home.ts']) expect(existsSync(f), f).toBe(false);
  const store = readFileSync('src/ui/proto/protoStore.ts', 'utf8');
  for (const k of ['tutorial', 'loanTaken', 'waiting', 'forceTrade', 'sentAwayAt', 'panelOpen', 'everUnlocked', 'visited', 'collector', 'wallet', 'treePing', 'rankUp', 'rankSeen']) expect(store, k).not.toMatch(new RegExp(`\\b${k}\\??:`));
  expect(readFileSync('src/ui/proto/ProtoApp.tsx', 'utf8')).not.toMatch(/data-guided|guideStep|g-ok/);
  expect(readFileSync('src/ui/proto/proto.css', 'utf8')).not.toMatch(/data-guided|g-pulse/);
});

it('남은 화면에 옛 판 조각이 없다(옛 엔딩 카드, 옛 전표 뒷면, 옛 머리띠, 옛 차용증)', () => {
  expect(readFileSync('src/ui/proto/Ending.tsx', 'utf8')).not.toMatch(/endingCardModel|RETIRE_PHOTO|엄마 집 열쇠/);
  expect(readFileSync('src/ui/proto/ProtoApp.tsx', 'utf8')).not.toMatch(/TutorialNotice|WalletSheet|DevBar|function Hud/);
  expect(readFileSync('src/ui/proto/NewsSheet.tsx', 'utf8')).not.toMatch(/ClassicDayNote|BustNews/);
  expect(readFileSync('src/ui/proto/loanSign.ts', 'utf8')).not.toMatch(/openMainSign|main:/);
});
