/**
 * The docking contract (`universe/dockingContract.ts`) is built from the shape; the exterior model draws the collars.
 * This holds the two together: every port's marker sits on its collar's face anchor (`collarA`), on the same axis.
 */
import { describe, expect, it } from 'vitest'
import { COLLAR_BORE_M, COLLAR_REACH_M, stationDockingContract } from '@/universe/dockingContract'
import { IRIS_RIM } from '@/entities/mountAsset'
import { YACHT_TERN_DRAFT, YACHT_TERN_DRAFT_DOORS } from './yachtTernDraft'
import type { V3 } from '@/universe/stationFit'
import { EXTERIOR, exteriorDefs, exteriorPlacements } from './stationExterior'

function place(at: V3, yaw: number, p: V3): V3 {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [at[0] + p[0] * c + p[2] * s, at[1] + p[1], at[2] - p[0] * s + p[2] * c]
}

describe('docking contract ↔ exterior collars', () => {
  const defs = exteriorDefs()
  const docks = exteriorPlacements().filter((p) => p.def.startsWith('ext.dock.'))
  const contract = stationDockingContract()

  it('each port marker is its collar face anchor, axis outward along the dock', () => {
    expect(docks).toHaveLength(contract.ports.length)
    expect(COLLAR_REACH_M).toBeCloseTo(-(EXTERIOR.dock.armZ[1] - 2.6), 9)
    docks.forEach((d, k) => {
      const anchor = defs.find((x) => x.def === d.def)!.anchors!.collarA as V3
      const face = place(d.at as V3, d.yaw ?? 0, anchor)
      const axis = place([0, 0, 0], d.yaw ?? 0, [0, 0, -1])
      const port = contract.ports[k]!
      expect(port.id).toBe(`dock-${d.id.split('#')[1]}`)
      for (let i = 0; i < 3; i++) {
        expect(port.marker.position[i]).toBeCloseTo(face[i]!, 6)
        expect(port.marker.axis[i]).toBeCloseTo(axis[i]!, 9)
      }
    })
  })

  it('every port asks for the collar model bore: 0.3 of the 8 m collar = 2.4 m', () => {
    expect(COLLAR_BORE_M).toBeCloseTo(0.3 * EXTERIOR.dock.collar, 9)
    for (const p of contract.ports) expect(p.apertureM).toBe(COLLAR_BORE_M)
  })

  it('the Tern iris doors open wider than the bore (owner 2026-12-07: "it is big i think , it should afford it")', () => {
    const irises = YACHT_TERN_DRAFT_DOORS.filter((d) => d.open === 'iris')
    expect(irises.map((d) => d.name)).toEqual(['discR', 'discL'])
    for (const d of irises) {
      const disc = YACHT_TERN_DRAFT.flatMap((x) => x.parts).find((p) => p.name === d.name)!
      const open = 0.5 * disc.size[0] * (1 - IRIS_RIM) // irisGeometry's inner radius, fully open
      expect(open).toBeCloseTo(2.85, 6)
      expect(open).toBeGreaterThan(contract.ports[0]!.apertureM)
    }
  })
})
