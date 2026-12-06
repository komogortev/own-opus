/**
 * Seeded randomness for prefab generators. Nothing in `src/prefabs/` may call `Math.random`:
 * every generator takes a seed and derives all variation from it, so one seed always
 * rebuilds the same object on every machine.
 */

/** Normalise a seed (number or string) to an unsigned 32-bit integer. */
export function normalizeSeed(seed: number | string): number {
  if (typeof seed === 'number') {
    if (!Number.isFinite(seed)) throw new Error(`seed must be finite, got ${seed}`)
    // Fold large seeds into 32 bits deterministically.
    return (Math.trunc(seed) ^ Math.trunc(seed / 0x1_0000_0000)) >>> 0
  }
  // FNV-1a over UTF-16 code units.
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** mulberry32: small, fast, good enough for procedural content. Returns floats in [0, 1). */
export function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** FNV-1a hash over the raw bytes of a float buffer. Used to compare meshes for determinism. */
export function hashFloat32(data: Float32Array | ArrayLike<number>): string {
  const f = data instanceof Float32Array ? data : Float32Array.from(data)
  const bytes = new Uint8Array(f.buffer, f.byteOffset, f.byteLength)
  let h = 0x811c9dc5
  for (let i = 0; i < bytes.length; i++) {
    h ^= bytes[i]
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + f.length
}
