// mulberry32. 상태는 32비트 정수 하나(run.rng)에 저장한다.
export function nextU32(holder: { rng: number }): number {
  let a = holder.rng | 0;
  a = (a + 0x6d2b79f5) | 0;
  holder.rng = a;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return (t ^ (t >>> 14)) >>> 0;
}

export function nextRandom(holder: { rng: number }): number {
  return nextU32(holder) / 4294967296;
}

export function gauss(holder: { rng: number }): number {
  let u = 0;
  while (u === 0) u = nextRandom(holder);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * nextRandom(holder));
}

/** 부동소수 오차 때문에 정수 경계가 틀어지지 않게 하는 올림·내림. */
export const floorS = (x: number) => Math.floor(x + 1e-9);
export const ceilS = (x: number) => Math.ceil(x - 1e-9);
