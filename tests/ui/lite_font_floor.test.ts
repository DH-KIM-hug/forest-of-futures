// 라이트 글자 하한 11px(docs/gdd/LITE_TYPE.md 「본문은 11px 아래로 내리지 않는다」)을 CSS 를 읽어 지킨다.
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const PROTO = join(ROOT, 'src/ui/proto');
const LITE = join(PROTO, 'lite');
const read = (p: string) => readFileSync(p, 'utf8');
const noComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const cssIn = (dir: string) => readdirSync(dir).filter((f) => f.endsWith('.css')).map((f) => join(dir, f));

/** 선언에서 11px 아래 글자 크기를 찾는다(font-size 와 font 줄임 모두). */
function smallSizes(decl: string): number[] {
  const out: number[] = [];
  for (const m of decl.matchAll(/(?:font-size|font)\s*:\s*([^;}]*)/g)) {
    for (const p of m[1].matchAll(/(\d+(?:\.\d+)?)px/g)) if (+p[1] < 11) out.push(+p[1]);
  }
  return out;
}

/** 규칙 목록: [선택자 목록, 선언]. 바깥 @media 는 건너뛰고 안쪽 규칙만 본다. */
function rules(css: string): Array<[string[], string]> {
  const out: Array<[string[], string]> = [];
  for (const m of noComments(css).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const sel = m[1].trim();
    if (sel.startsWith('@') || sel.split(',').every((s) => /^(\d+(\.\d+)?%|from|to)$/.test(s.trim()))) continue;
    out.push([sel.split(',').map((s) => s.trim().replace(/\s+/g, ' ')).filter(Boolean), m[2]]);
  }
  return out;
}

// 공용 규칙 가운데 라이트에서 보이지 않는 것. 여기 적힌 것만 11px 아래로 둘 수 있다.
const CLASSIC_ONLY: Record<string, string> = {
  '.pa-edu .tiny': 'TSX 에 쓰이지 않는 옛 규칙(8px)',
  '.pr-dev b': '개발 단추(isCheat 일 때만 보임), 플레이어 화면이 아니다',
};

describe('라이트 글자 하한 11px', () => {
  it('라이트 CSS 파일에는 11px 아래 글자 크기가 없다', () => {
    const bad: string[] = [];
    for (const f of cssIn(LITE)) {
      for (const [sel, decl] of rules(read(f))) {
        for (const px of smallSizes(decl)) bad.push(`${f.replace(ROOT, '')} ${px}px ${sel.join(', ')}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('liteType.css 의 규칙은 전부 .pr.lite 아래에만 서서 클래식 화면을 건드리지 않는다', () => {
    const bad = rules(read(join(LITE, 'liteType.css'))).flatMap(([sel]) => sel.filter((s) => !s.startsWith('.pr.lite ')));
    expect(bad).toEqual([]);
  });

  it('공용 규칙이 11px 아래로 내리는 글자는 liteType.css 가 라이트에서 올린다', () => {
    const lite = noComments(read(join(LITE, 'liteType.css')));
    const bad: string[] = [];
    for (const f of cssIn(PROTO)) {
      for (const [sels, decl] of rules(read(f))) {
        if (!smallSizes(decl).length) continue;
        for (let s of sels) {
          if (CLASSIC_ONLY[s]) continue;
          while (s.startsWith('.pr ')) s = s.slice(4);
          if (!lite.includes(s)) bad.push(`${f.replace(ROOT, '')} ${s}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});
