/**
 * The typed tuning surface, all in METRES and seconds (S3c). `defaultTunables()` mirrors the values
 * the code starts with (a test checks the mirror, so it cannot drift silently). The dev panel edits a
 * `reactive()` copy; `apply.ts` writes it into the live objects of a scene.
 */
import { WALKER_PROFILE } from '@/layers/surface/SphereWalker'
import { SHIP_M } from '@/vehicles/Ship'
import { SPEED_CAP_M } from '@/vehicles/shipPhysics'
import { FEEL } from '@/universe/feel'

export interface Tunables {
  walker: {
    walkSpeed: number
    runBoost: number
    jumpSpeed: number
    accel: number
    slopeClimbDeg: number
  }
  footCamera: {
    distance: number
    fovDeg: number
    lookPerPx: number
  }
  ship: {
    accel: number
    minAccel: number
    rampS: number
    turnRateDeg: number
    boostCap: number
    capPerSecond: number
    capMin: number
    capMax: number
  }
  fly: {
    lookPerPx: number
    boost: number
    wheelStep: number
  }
  transition: {
    boardEaseS: number
    leaveCoastS: number
  }
}

export type TunableGroup = keyof Tunables

export interface TunableSpec {
  group: TunableGroup
  key: string
  label: string
  unit: string
  min: number
  max: number
  step: number
  /** Target row this knob mainly moves (shown next to it). */
  rowId?: string
  /** Where the value lives in the code. */
  source: string
}

export function defaultTunables(): Tunables {
  return {
    walker: { walkSpeed: 5, runBoost: FEEL.runBoost, jumpSpeed: 5, accel: 25, slopeClimbDeg: WALKER_PROFILE.slopeClimbDeg ?? 45 },
    footCamera: { distance: FEEL.footCameraDistance, fovDeg: 65, lookPerPx: FEEL.lookRadPerPx },
    ship: {
      accel: SHIP_M.accel,
      minAccel: SHIP_M.minAccel,
      rampS: 3.3,
      turnRateDeg: SHIP_M.turnRateDeg,
      boostCap: 3,
      capPerSecond: SPEED_CAP_M.perSecond,
      capMin: SPEED_CAP_M.min,
      capMax: SPEED_CAP_M.max,
    },
    fly: { lookPerPx: FEEL.lookRadPerPx, boost: FEEL.flyBoost, wheelStep: FEEL.wheelStep },
    transition: { boardEaseS: FEEL.boardEaseS, leaveCoastS: FEEL.leaveCoastS },
  }
}

export const TUNABLE_SPECS: readonly TunableSpec[] = [
  { group: 'walker', key: 'walkSpeed', label: 'Jog speed', unit: 'm/s', min: 1, max: 12, step: 0.1, rowId: 'char.run', source: 'SphereWalker.walkSpeed' },
  { group: 'walker', key: 'runBoost', label: 'Sprint multiplier', unit: '×', min: 1, max: 4, step: 0.05, rowId: 'char.sprint', source: 'SurfaceModule.runBoost' },
  { group: 'walker', key: 'jumpSpeed', label: 'Jump take-off speed', unit: 'm/s', min: 1, max: 8, step: 0.05, rowId: 'char.jumpH', source: 'SphereWalker.jumpSpeed' },
  { group: 'walker', key: 'accel', label: 'Start acceleration', unit: 'm/s²', min: 2, max: 200, step: 1, rowId: 'char.accel', source: 'SphereWalker.accel' },
  { group: 'walker', key: 'slopeClimbDeg', label: 'Max slope', unit: '°', min: 20, max: 80, step: 1, rowId: 'char.slope', source: 'SphereWalker.profile.slopeClimbDeg' },
  { group: 'footCamera', key: 'distance', label: 'Chase distance', unit: 'm', min: 2, max: 15, step: 0.1, rowId: 'cam.dist', source: 'SurfaceLayer.cameraDistance' },
  { group: 'footCamera', key: 'fovDeg', label: 'FOV', unit: '°', min: 40, max: 100, step: 1, rowId: 'cam.fov', source: 'SurfaceLayer.camera.fov' },
  { group: 'footCamera', key: 'lookPerPx', label: 'Look sensitivity', unit: 'rad/px', min: 0.0005, max: 0.01, step: 0.0001, rowId: 'cam.look', source: 'SurfaceModule.lookPerPx' },
  { group: 'ship', key: 'accel', label: 'Thrust / mass', unit: 'm/s²', min: 10, max: 100_000, step: 10, rowId: 'ship.cruiseT', source: 'SHIP_M.accel' },
  { group: 'ship', key: 'minAccel', label: 'Lift-off acceleration', unit: 'm/s²', min: 1, max: 100, step: 0.1, rowId: 'ship.twr', source: 'SHIP_M.minAccel' },
  { group: 'ship', key: 'rampS', label: 'Ramp to cap', unit: 's', min: 0.1, max: 6, step: 0.05, source: 'shipSpecFor rampS' },
  { group: 'ship', key: 'turnRateDeg', label: 'Hull turn rate', unit: '°/s', min: 10, max: 720, step: 5, rowId: 'ship.turn', source: 'SHIP_M.turnRateDeg' },
  { group: 'ship', key: 'boostCap', label: 'Boost cap', unit: '×', min: 1, max: 10, step: 0.1, source: 'shipSpecFor boostCap' },
  { group: 'ship', key: 'capPerSecond', label: 'Cap per altitude', unit: '1/s', min: 0.05, max: 2, step: 0.01, rowId: 'ship.approach', source: 'SPEED_CAP_M.perSecond' },
  { group: 'ship', key: 'capMin', label: 'Cap floor (touchdown)', unit: 'm/s', min: 0.1, max: 100, step: 0.1, rowId: 'ship.touch', source: 'SPEED_CAP_M.min' },
  { group: 'ship', key: 'capMax', label: 'Cap ceiling', unit: 'm/s', min: 100, max: 100_000, step: 100, rowId: 'ship.cruiseV', source: 'SPEED_CAP_M.max' },
  { group: 'fly', key: 'lookPerPx', label: 'Look sensitivity', unit: 'rad/px', min: 0.0005, max: 0.01, step: 0.0001, rowId: 'fly.look', source: 'FreeFlyCamera.lookPerPx' },
  { group: 'fly', key: 'boost', label: 'Spectator boost', unit: '×', min: 1, max: 20, step: 1, rowId: 'fly.boost', source: 'FreeFlyCamera.boostFactor' },
  { group: 'fly', key: 'wheelStep', label: 'Wheel step', unit: '×', min: 1.05, max: 2, step: 0.01, rowId: 'fly.wheel', source: 'FreeFlyCamera.wheelStep' },
  { group: 'transition', key: 'boardEaseS', label: 'Boarding ease', unit: 's', min: 0, max: 3, step: 0.05, rowId: 'tr.boardJump', source: 'Player.boardEaseS' },
  { group: 'transition', key: 'leaveCoastS', label: 'Leave coast', unit: 's', min: 0.1, max: 20, step: 0.1, rowId: 'tr.leaveV', source: 'Player.leaveCoastS' },
]

export function getTunable(t: Tunables, s: TunableSpec): number {
  return (t[s.group] as Record<string, number>)[s.key]
}

export function setTunable(t: Tunables, s: TunableSpec, v: number): void {
  ;(t[s.group] as Record<string, number>)[s.key] = Math.min(s.max, Math.max(s.min, v))
}

/** Stable JSON for export. */
export function exportTunables(t: Tunables): string {
  return JSON.stringify(t, null, 2)
}

/** Parses an export; unknown keys are dropped, missing keys keep their defaults. */
export function importTunables(json: string): Tunables {
  const raw = JSON.parse(json) as Partial<Record<TunableGroup, Record<string, unknown>>>
  const t = defaultTunables()
  for (const s of TUNABLE_SPECS) {
    const v = raw[s.group]?.[s.key]
    if (typeof v === 'number' && Number.isFinite(v)) setTunable(t, s, v)
  }
  return t
}
