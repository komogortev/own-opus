/** Q100: the system layer draws the Moon round its planet, and a ship does not feel it yet. */
import { describe, expect, it } from 'vitest'
import { SystemLayer } from './SystemLayer'
import { PLANETS } from './bodies'
import { TOY } from '@/universe/profiles'
import { orbitPosition } from './orbit'

describe('SystemLayer: the Moon (Q100)', () => {
  it('KNOWN POSITIVE: the planets alone draw no moon', () => {
    const layer = new SystemLayer({ planets: PLANETS })
    expect(layer.scene.getObjectByName('moon')).toBeUndefined()
    layer.dispose()
  })

  it('rides its planet at its orbit, visible, and is no attractor', () => {
    const layer = new SystemLayer({ planets: TOY.planets })
    const t = 37
    layer.enter({ simTime: t, camera: { position: [0, 0, 0], quaternion: [0, 0, 0, 1] } })
    const u = layer.params.unitsPerMetre
    const moon = layer.scene.getObjectByName('moon')!
    const earth = layer.scene.getObjectByName('planet-a')!
    expect(moon).toBeDefined()
    const rel: [number, number, number] = [0, 0, 0]
    orbitPosition(TOY.planets[0].moon!.orbit, t, rel)
    expect(moon.position.x - earth.position.x).toBeCloseTo(rel[0] * u, 6)
    expect(moon.position.z - earth.position.z).toBeCloseTo(rel[2] * u, 6)
    expect(layer.attractors().map((a) => a.id)).not.toContain('moon')
    expect(Object.keys(layer.planetLevels())).toContain('moon')
    expect(moon.children.length).toBeGreaterThan(0) // a mesh is drawn
    layer.dispose()
  })
})
