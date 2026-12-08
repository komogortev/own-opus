/**
 * Free tumble (owner 2026-12-08, "Free tumble (A)"): the orbit view's up is the player's, carried with the station's
 * turn and never reset to the zenith (Q118 left the zenith as the opening up only).
 */
import { describe, expect, it } from 'vitest'
import { Quaternion, Vector3 } from 'three'
import { carryWithStation } from './StationOrbit'

describe('orbit view: free tumble carried with the station', () => {
  const zenith = new Vector3(0, -1, 0)
  const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.3) // the station's step: 0.3 rad about x

  it('a rolled up (past the pole) stays rolled: it turns with the station, it is not reset to the zenith', () => {
    const cam = { position: new Vector3(0, 0, 50), up: new Vector3(0, 1, 0) } // upside down against the zenith
    const target = new Vector3()
    carryWithStation(cam, target, new Vector3(), new Quaternion(), new Vector3(), turn)
    expect(cam.up.dot(zenith)).toBeLessThan(0) // known positive of the old re-levelling: it would be +1 here
    expect(cam.up.distanceTo(new Vector3(0, 1, 0).applyQuaternion(turn))).toBeLessThan(1e-9)
  })

  it('place and target keep their place in the station frame as it moves and turns', () => {
    const cam = { position: new Vector3(10, 5, 50), up: new Vector3(0, -1, 0) }
    const target = new Vector3(1, 0, 0)
    const p0 = new Vector3(100, 0, 0)
    const p1 = new Vector3(120, 4, -3)
    cam.position.add(p0)
    target.add(p0)
    carryWithStation(cam, target, p0, new Quaternion(), p1, turn)
    expect(cam.position.clone().sub(p1).distanceTo(new Vector3(10, 5, 50).applyQuaternion(turn))).toBeLessThan(1e-9)
    expect(target.clone().sub(p1).distanceTo(new Vector3(1, 0, 0).applyQuaternion(turn))).toBeLessThan(1e-9)
  })
})
