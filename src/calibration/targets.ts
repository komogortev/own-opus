/**
 * Calibration targets at the owner's scale (2026-11-30): metres, g = 9.81 m/s², planets ≈ 2 km
 * radius (1–5 km), character 1.8 m. One row per metric; `docs/CALIBRATION.md` is the prose copy.
 *
 * `scale`:
 *  - 'owner'   — measured at the owner's scale now (character rows run on a 2 km test sphere);
 *  - 'pre-S3c' — measured on the old 1 u = 1000 km system layer (phase 1 only; none since S3c).
 *  - 'S4'      — the mechanic does not exist yet; the row is reported `n/a`.
 */

export type RowGroup = 'character' | 'camera' | 'ship' | 'fly' | 'transition'
export type RowScale = 'owner' | 'pre-S3c' | 'S4'

export interface TargetRow {
  id: string
  group: RowGroup
  label: string
  unit: string
  /** Centre value (what tuning aims at). */
  target: number
  /** Inclusive pass band. */
  min: number
  max: number
  scale: RowScale
  rationale: string
  /** Set when the target waits on an owner decision: a failing row reports `owner?`, not `fail`. */
  ownerQuestion?: string
}

/** Owner-scale reference planet (PLAN "Scale" note). */
export const REF_PLANET = { radius: 2000, g: 9.81 } as const
/** √(gR): circular speed at the surface of the reference planet, m/s. */
export const LOW_ORBIT_SPEED = Math.sqrt(REF_PLANET.g * REF_PLANET.radius)
/** 2πR / v, s. */
export const LOW_ORBIT_PERIOD = (2 * Math.PI * REF_PLANET.radius) / LOW_ORBIT_SPEED

const row = (r: TargetRow) => r

export const TARGETS: readonly TargetRow[] = [
  // ── Character on foot ──────────────────────────────────────────────────────────────────────
  row({ id: 'char.height', group: 'character', label: 'Capsule height', unit: 'm', target: 1.8, min: 1.75, max: 1.85, scale: 'owner',
    rationale: 'Owner: character at real size, 1.8 m.' }),
  row({ id: 'char.eye', group: 'character', label: 'Eye / look-at height above feet', unit: 'm', target: 1.68, min: 1.6, max: 1.75, scale: 'owner',
    rationale: 'Adult eye height ≈ 0.93 × stature (1.8 m → 1.67 m). The chase camera aims here.' }),
  row({ id: 'char.run', group: 'character', label: 'Default move speed (W, jog)', unit: 'm/s', target: 5, min: 4, max: 6, scale: 'owner',
    rationale: 'Game convention: the default move is a jog (real jog 3–4 m/s, games 5–6). Walk round a 2 km planet ≈ 42 min.' }),
  row({ id: 'char.sprint', group: 'character', label: 'Sprint speed (Shift)', unit: 'm/s', target: 7.5, min: 6.5, max: 8.5, scale: 'owner',
    rationale: 'Real sprint 7–9 m/s (elite 10+). Faster reads as a vehicle, not a person.',
    ownerQuestion: 'Sprint: real ≈ 7.5 m/s (Shift ×1.5, recommended) or today’s 12.5 m/s?' }),
  row({ id: 'char.accel', group: 'character', label: 'Time from rest to 90 % of jog speed', unit: 's', target: 0.2, min: 0.1, max: 0.3, scale: 'owner',
    rationale: 'Responsive but with weight; instant (one step) reads as a cursor, > 0.3 s as ice.' }),
  // char.stop retired (owner 2026-12-05: "Character should not abide by the movement patterns of NPC and only read the
  // user input"): his body stops in one step on release (`KccWalker.stopOnRelease`); the deceleration is the NPCs' only.
  row({ id: 'char.jumpH', group: 'character', label: 'Jump height (feet)', unit: 'm', target: 0.75, min: 0.5, max: 1.0, scale: 'owner',
    rationale: 'Real standing jump 0.4–0.6 m; games inflate a little so a 0.35 m step + small rocks are hoppable. v0 = √(2gh) = 3.8 m/s.',
    ownerQuestion: 'Jump: game ≈ 0.75 m (recommended) or real ≈ 0.5 m?' }),
  row({ id: 'char.air', group: 'character', label: 'Jump air time', unit: 's', target: 0.78, min: 0.64, max: 0.9, scale: 'owner',
    rationale: 'Follows from the height at real g: t = 2√(2h/g).',
    ownerQuestion: 'Follows the jump-height answer.' }),
  row({ id: 'char.g', group: 'character', label: 'Measured fall acceleration (jump arc)', unit: 'm/s²', target: 9.81, min: 9.6, max: 10.0, scale: 'owner',
    rationale: 'Owner: real gravity. Integrity check that the jump arc uses the descriptor g.' }),
  row({ id: 'char.slope', group: 'character', label: 'Steepest ramp walked up', unit: '°', target: 45, min: 40, max: 50, scale: 'owner',
    rationale: 'Common KCC default 45°; steeper reads as climbing. Relief is exaggerated at 2 km (PLAN "Scale"), so this bounds where you can go.' }),
  row({ id: 'char.step', group: 'character', label: 'Highest step walked up', unit: 'm', target: 0.35, min: 0.25, max: 0.45, scale: 'owner',
    rationale: 'Stairs 0.18 m, kerbs 0.15–0.2 m; game autostep 0.3–0.5 m so small rocks never stop you.' }),
  // ── Camera on foot ─────────────────────────────────────────────────────────────────────────
  row({ id: 'cam.dist', group: 'camera', label: 'Third-person camera to look-at point', unit: 'm', target: 4, min: 3, max: 5, scale: 'owner',
    rationale: 'Character ≈ ⅓–½ of screen height at FOV 65°; farther and a 1.8 m figure reads as a toy.' }),
  row({ id: 'cam.fov', group: 'camera', label: 'Vertical FOV on foot', unit: '°', target: 65, min: 58, max: 72, scale: 'owner',
    rationale: 'Desktop third-person norm 60–75° vertical-equivalent.' }),
  row({ id: 'cam.look', group: 'camera', label: 'Look sensitivity on foot', unit: 'rad/px', target: 0.003, min: 0.002, max: 0.004, scale: 'owner',
    rationale: '≈ 360° per 1,500–3,000 px of drag. Same value on every level (owner: same base mechanics everywhere).' }),
  // ── Ship ───────────────────────────────────────────────────────────────────────────────────
  row({ id: 'ship.twr', group: 'ship', label: 'Thrust-to-weight at the surface (lift-off)', unit: '×g', target: 3, min: 2, max: 4, scale: 'owner',
    rationale: 'Must exceed 1 to lift off once gravity applies under thrust; 2–4 reads as a capable small craft.',
    ownerQuestion: 'Should a thrusting ship feel gravity? Today it does not, so this is thrust/mass, not thrust/weight.' }),
  row({ id: 'ship.cruiseT', group: 'ship', label: 'Time from rest to 90 % of the speed cap (open space)', unit: 's', target: 3, min: 2, max: 4, scale: 'owner',
    rationale: 'Short enough that a 10–30 s trip is mostly cruise; long enough to feel mass.' }),
  row({ id: 'ship.trip', group: 'ship', label: 'Trip planet-a → planet-b (autopilot, start → release)', unit: 's', target: 20, min: 10, max: 30, scale: 'owner',
    rationale: 'Plan S3a target. Orbits ≈ 100 km and ≈ 225 km at the owner scale → 125–325 km apart.' }),
  row({ id: 'ship.cruiseV', group: 'ship', label: 'Peak speed on that trip', unit: 'm/s', target: 12000, min: 5000, max: 25000, scale: 'owner',
    rationale: '125–325 km in 10–30 s with ramps ≈ 5–25 km/s at the owner scale.' }),
  row({ id: 'ship.approach', group: 'ship', label: 'Speed cap 100 m above the surface', unit: 'm/s', target: 35, min: 20, max: 50, scale: 'owner',
    rationale: 'Ground rushes by at ≈ 0.3 body-lengths per frame at most; reads as an approach, not a crash.' }),
  row({ id: 'ship.touch', group: 'ship', label: 'Speed cap at touchdown (altitude 0)', unit: 'm/s', target: 2, min: 1, max: 3, scale: 'owner',
    rationale: 'Landing at any speed lands (owner); a ≤ 3 m/s floor makes it read as a landing.' }),
  row({ id: 'ship.turn', group: 'ship', label: 'Hull turn rate for a 1,000 px flick', unit: '°/s', target: 90, min: 60, max: 120, scale: 'owner',
    rationale: 'A ship with mass turns at a bounded rate; today the hull copies the camera.' }),
  row({ id: 'ship.vOrbit', group: 'ship', label: 'Low-orbit speed √(gR), planet-a', unit: 'm/s', target: LOW_ORBIT_SPEED, min: LOW_ORBIT_SPEED * 0.95, max: LOW_ORBIT_SPEED * 1.05, scale: 'owner',
    rationale: 'Physics at 2 km, g 9.81: 140 m/s.' }),
  row({ id: 'ship.period', group: 'ship', label: 'Low-orbit period, planet-a', unit: 's', target: LOW_ORBIT_PERIOD, min: LOW_ORBIT_PERIOD * 0.9, max: LOW_ORBIT_PERIOD * 1.1, scale: 'owner',
    rationale: '2πR / v = 90 s: an orbit is a human-length lap (PLAN "Scale").' }),
  row({ id: 'ship.capHand', group: 'ship', label: 'Tangential cap / circular speed in low orbit (0.1 R up, frame locked)', unit: '×', target: 1.5, min: 1.2, max: 2, scale: 'owner',
    rationale: 'Handover: where the altitude cap is below orbital speed (low orbit), the tangential cap must still reach it, or thrusting would de-orbit you. Phase 2 moved the probe from 0.5 R (where the altitude cap alone is 3 × circular) to 0.1 R, where the floor is what decides.' }),
  row({ id: 'ship.capDescent', group: 'ship', label: 'Descent cap 100 m up / circular speed (frame locked)', unit: '×', target: 0.25, min: 0.1, max: 0.4, scale: 'owner',
    rationale: 'Handover the other way: the orbital floor should bound tangential speed only; a descent follows the altitude cap.' }),
  // ── Spectator / free-fly camera ────────────────────────────────────────────────────────────
  row({ id: 'fly.base', group: 'fly', label: 'Spectator speed 100 m above planet-a (wheel ×1)', unit: 'm/s', target: 10, min: 5, max: 20, scale: 'owner',
    rationale: 'Near a 2 km planet: crossing a 100 m feature in ≈ 10 s.' }),
  row({ id: 'fly.boost', group: 'fly', label: 'Spectator boost (Shift)', unit: '×', target: 10, min: 5, max: 12, scale: 'owner',
    rationale: 'One key covers a decade; the wheel covers the rest.' }),
  row({ id: 'fly.wheel', group: 'fly', label: 'Wheel step (speed ratio per notch)', unit: '×', target: 1.25, min: 1.15, max: 1.35, scale: 'owner',
    rationale: '≈ 10 notches per decade.' }),
  row({ id: 'fly.min', group: 'fly', label: 'Slowest spectator speed (at the surface, wheel down)', unit: 'm/s', target: 0.5, min: 0, max: 1, scale: 'owner',
    rationale: 'Must reach walking pace to inspect the surface.' }),
  row({ id: 'fly.max', group: 'fly', label: 'Fastest spectator speed (deep space, wheel up)', unit: 'm/s', target: 50000, min: 30000, max: 200000, scale: 'owner',
    rationale: 'Must cross the 225 km system in ≈ 5–10 s.' }),
  row({ id: 'fly.look', group: 'fly', label: 'Look sensitivity in flight', unit: 'rad/px', target: 0.003, min: 0.002, max: 0.004, scale: 'owner',
    rationale: 'Same as on foot (same base mechanics everywhere).' }),
  // ── Transitions ────────────────────────────────────────────────────────────────────────────
  row({ id: 'tr.boardJump', group: 'transition', label: 'Boarding: largest one-frame camera move / start distance', unit: '×', target: 0.05, min: 0, max: 0.1, scale: 'owner',
    rationale: 'Boarding eases the camera to the chase seat over ≥ 0.3 s: no frame covers more than a tenth of the way (a cut is 1). Phase 2 changed the unit from hull lengths, which no ease from 50 lengths away can meet.' }),
  row({ id: 'tr.leaveV', group: 'transition', label: 'Leaving: player speed kept / ship speed', unit: '×', target: 1, min: 0.9, max: 1.1, scale: 'owner',
    rationale: 'Stepping out keeps your momentum; a stop dead reads as a cut.' }),
  row({ id: 'tr.soiKick', group: 'transition', label: 'SOI entry: world-velocity jump / normal per-step change', unit: '×', target: 1, min: 0, max: 1.5, scale: 'owner',
    rationale: 'Capture must not kick the view: no step may change velocity more than thrust can.' }),
  row({ id: 'tr.land', group: 'transition', label: 'Landing: camera + speed continuity at touchdown', unit: '—', target: 0, min: 0, max: 0, scale: 'S4',
    rationale: 'S4 builds landing; row reserved so the harness reports it.' }),
]

export const targetById = (id: string): TargetRow => {
  const t = TARGETS.find((r) => r.id === id)
  if (!t) throw new Error(`no target row ${id}`)
  return t
}
