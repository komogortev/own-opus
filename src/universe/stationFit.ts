/**
 * Fit checks for the station's exterior (station-exterior 2026-12-05, owner: "Make sure that the person can go through,
 * or a group of people"; "The solar panels is a hazard to a docking vehicle"). Plain maths, three-free; the figures the
 * proposal quotes come from here, and the tests hold the built shape to them.
 *
 *  - **Passage**: how many people walk abreast through a round tube with a flat floor laid in it.
 *  - **Approach cone**: a dock's keep-out, the cone a ship flies in on (and backs out along) from the collar outward.
 */

/** A walker (the player's capsule, `player/KccWalker.ts`: radius 0.35, 1.8 m tall), with headroom and the gaps between people. */
export const WALKER = { width: 0.7, height: 1.8, headroom: 0.2, gap: 0.1 } as const
/** A handrail's depth off the wall, each side (ISS EVA handrails stand ~5 cm off; ours are sized to read), m. */
export const HANDRAIL = 0.3

/**
 * People abreast in a round tube of clear inner radius `r`, its flat floor laid so the clear band (floor to head height)
 * is centred on the axis: the narrowest width is at the floor and at the top of the band. 0 when a standing walker
 * does not fit at all (a real 0.8 m hatch: you float through it, you do not walk).
 */
export function abreastInTube(r: number): number {
  const band = WALKER.height + WALKER.headroom
  if (r <= band / 2) return 0
  const width = 2 * Math.sqrt(r * r - (band / 2) * (band / 2))
  return abreastInWidth(width)
}

/** People abreast through a straight opening `width` m wide, handrails on both sides. */
export function abreastInWidth(width: number): number {
  return Math.max(0, Math.floor((width - 2 * HANDRAIL + WALKER.gap) / (WALKER.width + WALKER.gap)))
}

/** The clear inner radius a round tube needs for `n` abreast (inverse of `abreastInTube`), m. */
export function tubeRadiusFor(n: number): number {
  const width = n * (WALKER.width + WALKER.gap) - WALKER.gap + 2 * HANDRAIL
  const band = WALKER.height + WALKER.headroom
  return Math.sqrt((width / 2) ** 2 + (band / 2) ** 2)
}

export type V3 = readonly [number, number, number]

/**
 * A dock's approach cone: apex at the collar's face, opening along `axis` (unit, pointing out from the station), half
 * angle `halfAngle` rad, radius `r0` at the apex (the ship's own half-size plus a margin), out to `length` m.
 */
export interface ApproachCone {
  apex: V3
  axis: V3
  halfAngle: number
  r0: number
  length: number
}

/** Whether `p` is inside the cone (on or past the apex plane, within its radius there). */
export function insideCone(c: ApproachCone, p: V3): boolean {
  const d: V3 = [p[0] - c.apex[0], p[1] - c.apex[1], p[2] - c.apex[2]]
  const s = d[0] * c.axis[0] + d[1] * c.axis[1] + d[2] * c.axis[2]
  if (s < 0 || s > c.length) return false
  const lat2 = d[0] * d[0] + d[1] * d[1] + d[2] * d[2] - s * s
  const r = c.r0 + s * Math.tan(c.halfAngle)
  return lat2 < r * r
}
