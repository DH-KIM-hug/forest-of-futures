// 게임은 라이트 하나다(U-75): 라이트 대사, 까마귀 사장의 이름과 그림, 숲 단타방 명단이 처음부터 기본값이다.
// 켤 때 STORY 를 바꿔 끼우던 함수(applyLiteText)와 덮어쓰기 글(LITE_STORY)은 없다.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLACE, STORY, WHO_NAME, savingsLines } from '../../src/ui/proto/text';
import { RIVALS, rivalById } from '../../src/ui/proto/rivals';
import { SPRITES } from '../../src/ui/proto/sprites';

const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : [p]; });
const noComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

describe('라이트 글이 기본값이다(U-75)', () => {
  it('켤 때 바꿔 끼우는 함수도, 덮어쓰기 글도 없다', () => {
    for (const f of files('src').filter((x) => /\.tsx?$/.test(x))) expect(readFileSync(f, 'utf8'), f).not.toMatch(/applyLiteText|LITE_STORY/);
  });
  it('장면 대사는 처음부터 라이트 글이다', () => {
    expect(STORY.clear().map((l) => l.text)).toEqual(['추심원이 장부를 덮는다.', '완납입니다.', '…한 거래만 더 할까.']);
    expect(STORY.repay()[0].text).toBe('받았어요. 원금 갚은 영수증이에요. 이게 제일 귀한 종이예요.');
    expect(STORY.rebornSettle(1200)[0].text).toBe('이자 1,200 받았어요. 표정 보니 이거 처음 아니시네요.');
    expect(savingsLines(0)[0].text).toMatch(/^영수증에 도장\. /); // 다 갚은 뒤 모은 돈 고비(watch.ts 의 savings 장면)
  });
  it('불법 사채는 까마귀 사장의 반짝 전당포(U-65): 이름, 그림, 단타방 자리가 처음부터 까마귀다', () => {
    expect(PLACE.shark2).toEqual({ name: '반짝 전당포', npc: '까마귀 사장' });
    expect(WHO_NAME.viper).toBe('까마귀 사장');
    expect(SPRITES.viper?.src).toMatch(/b_crow/);
    expect(SPRITES.cViper?.src).toMatch(/b_crow/);
    expect(rivalById.viper.name).toBe('까마귀 사장');
    expect(rivalById.viper.lines.open[0]).toBe('까악. 다들 오른다길래 반대로.');
  });
  it('숲 단타방에 부엉이 지점장은 없다', () => {
    expect(RIVALS.map((r) => r.id)).not.toContain('owl');
    expect(rivalById.owl).toBeUndefined();
  });
  it('대사 파일에 엄마 이야기가 없다(U-74)', () => {
    expect(noComments(readFileSync('src/ui/proto/text.ts', 'utf8'))).not.toMatch(/엄마|어머님/);
  });
});
