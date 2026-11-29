import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => vi.unstubAllGlobals());

it.each([
  ['/', 'proto', true],
  ['/?proto=1', 'proto', true],
  ['/?proto=2', 'proto', true],
  ['/?proto=0', 'game', false],
  ['/?classic=1', 'proto', false],
  ['/?lite=0', 'proto', false],
  ['/?proto=1&classic=1&lite=1', 'proto', false],
  ['/?proto=1&lite=0', 'proto', false],
  ['/?proto=0&classic=1&lite=1', 'game', false],
] as const)('%s 진입 화면', async (url, expectedEntry, expectedLite) => {
  vi.stubGlobal('window', { location: new URL(url, 'http://localhost') });
  vi.resetModules();
  const { entry, isLite } = await import('../../src/ui/proto/config');
  expect([entry, isLite]).toEqual([expectedEntry, expectedLite]);
});

it.each(['?debug=1', '?debug=1&proto=0', '?debug=1&proto=1'])('%s 디버그 우선', async (search) => {
  vi.stubGlobal('window', { location: { search } });
  vi.resetModules();
  const { entry } = await import('../../src/ui/proto/config');
  expect(entry).toBe('debug');
});
