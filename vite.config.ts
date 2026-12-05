import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { GifCodec, GifFrame } from 'gifwrap';

export default defineConfig({
  base: (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.VITE_BASE ?? '/',
  plugins: [react(), {
    name: 'portrait-bridge-frames',
    enforce: 'pre',
    async load(id) {
      const landing = id.endsWith('.gif?loopStart');
      if (!landing && !id.endsWith('/phone_to_tail.gif?frames')) return;
      const file = id.slice(0, id.lastIndexOf('?'));
      this.addWatchFile(file);
      const codec = new GifCodec();
      const gif = await codec.decodeGif(readFileSync(file));
      // 전환 GIF는 프레임마다 배경을 비운다. 잘린 프레임을 원래 위치에 놓아 역재생에도 같은 바닥선을 쓴다.
      const selected = landing ? gif.frames.slice(0, 1) : gif.frames;
      const frames = await Promise.all(selected.map(async frame => {
        const still = new GifFrame(gif.width, gif.height, 0);
        frame.blit(still, frame.xOffset, frame.yOffset, 0, 0, frame.bitmap.width, frame.bitmap.height);
        const { buffer } = await codec.encodeGif([still], {});
        return 'data:image/gif;base64,' + buffer.toString('base64');
      }));
      return 'export default ' + JSON.stringify(landing ? frames[0] : frames);
    },
  }],
  server: { host: true },
  test: { environment: 'node', include: ['tests/**/*.test.{ts,tsx}', 'server/tests/**/*.test.ts'] },
});
