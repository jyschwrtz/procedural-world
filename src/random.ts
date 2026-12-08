export function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function createRandom(seed: string): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function createNoise(seed: string): (x: number, y: number) => number {
  const random = createRandom(seed);
  const grid = Array.from({ length: 256 }, () =>
    Array.from({ length: 256 }, () => random()),
  );
  const smooth = (value: number) => value * value * (3 - 2 * value);

  return (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = smooth(x - x0);
    const ty = smooth(y - y0);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const top = grid[y0 & 255][x0 & 255] * (1 - tx) + grid[y0 & 255][x1 & 255] * tx;
    const bottom = grid[y1 & 255][x0 & 255] * (1 - tx) + grid[y1 & 255][x1 & 255] * tx;
    return top * (1 - ty) + bottom * ty;
  };
}
