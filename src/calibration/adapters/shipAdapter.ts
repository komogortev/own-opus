/**
 * Thin adapter: Ship + SystemLayer (S3c: 1 unit = 250 m) and Player. The ONLY file
 * in the harness that touches the ship / system / player APIs; phase 2 re-points it at S3c's.
 * Everything leaves this file in METRES and seconds.
 */
import { PerspectiveCamera, Vector3 } from 'three'
import { SystemLayer, type Attractor } from '@/layers/system/SystemLayer'
import { Ship, type ShipSpec } from '@/vehicles/Ship'
import { ShipPilot } from '@/vehicles/ShipPilot'
import { circularSpeed } from '@/vehicles/shipPhysics'
import { runTransfer } from '@/vehicles/flightTest'
import { Player } from '@/player/Player'

export const DT = 1 / 60

export interface FlightRig {
  layer: SystemLayer
  /** Metres per layer unit. */
  m: number
  body(id: string): Attractor
  ship(spec?: Partial<ShipSpec>): Ship
  dispose(): void
}

export function makeFlightRig(simTime = 0): FlightRig {
  const layer = new SystemLayer()
  layer.enter({ simTime, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
  const ships: Ship[] = []
  return {
    layer,
    m: 1 / layer.params.unitsPerMetre,
    body: (id) => {
      const a = layer.attractors().find((x) => x.id === id)
      if (!a) throw new Error(`no body ${id}`)
      return a
    },
    ship: (spec) => {
      const s = new Ship(() => layer.attractors(), spec)
      ships.push(s)
      return s
    },
    dispose: () => {
      for (const s of ships) s.dispose()
      layer.dispose()
    },
  }
}

export { circularSpeed, runTransfer, ShipPilot, Player, PerspectiveCamera, Vector3 }
