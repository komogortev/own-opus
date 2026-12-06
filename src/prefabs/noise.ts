import { createRng } from './random'

/** A seeded 3D gradient noise field (classic Perlin). Output is roughly in [-1, 1]. */
export type Noise3 = (x: number, y: number, z: number) => number

// The 12 cube-edge gradients of improved Perlin noise.
const GRAD = [
  1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0,
  1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1,
  0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1,
]

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function createNoise3(seed: number): Noise3 {
  const rng = createRng(seed)
  const p = new Uint8Array(256)
  for (let i = 0; i < 256; i++) p[i] = i
  // Fisher–Yates with the seeded rng.
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const t = p[i]
    p[i] = p[j]
    p[j] = t
  }
  const perm = new Uint8Array(512)
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255]

  const grad = (h: number, x: number, y: number, z: number) => {
    const g = (h % 12) * 3
    return GRAD[g] * x + GRAD[g + 1] * y + GRAD[g + 2] * z
  }

  return (x, y, z) => {
    const xi = Math.floor(x)
    const yi = Math.floor(y)
    const zi = Math.floor(z)
    const X = xi & 255
    const Y = yi & 255
    const Z = zi & 255
    x -= xi
    y -= yi
    z -= zi
    const u = fade(x)
    const v = fade(y)
    const w = fade(z)
    const A = perm[X] + Y
    const AA = perm[A] + Z
    const AB = perm[A + 1] + Z
    const B = perm[X + 1] + Y
    const BA = perm[B] + Z
    const BB = perm[B + 1] + Z
    return lerp(
      lerp(
        lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
        lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u),
        v,
      ),
      lerp(
        lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
        lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u),
        v,
      ),
      w,
    )
  }
}

export interface FbmOptions {
  octaves: number
  frequency: number
  lacunarity: number
  gain: number
}

/** Fractal sum of `noise`, normalised so the result stays roughly in [-1, 1]. */
export function fbm3(noise: Noise3, x: number, y: number, z: number, o: FbmOptions): number {
  let amp = 1
  let freq = o.frequency
  let sum = 0
  let norm = 0
  for (let i = 0; i < o.octaves; i++) {
    // Offset each octave so their lattices do not line up at the origin.
    const off = i * 17.31
    sum += amp * noise(x * freq + off, y * freq + off, z * freq + off)
    norm += amp
    amp *= o.gain
    freq *= o.lacunarity
  }
  return norm > 0 ? sum / norm : 0
}
