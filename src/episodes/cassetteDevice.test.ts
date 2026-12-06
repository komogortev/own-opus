/**
 * The one cassette player (EPISODES §4i): a real EpisodeDirector (fake stage and roster) runs the slice; the device
 * follows it in a real three Scene. Invariant: one instance, moved to the stage at the concert, never cloned.
 * House rule: the check runs first against a planted defect (a device that clones onto the stage) and must fail.
 */
import { Scene, type Object3D } from 'three'
import { describe, expect, it } from 'vitest'
import { PAVILIONS } from '@/station/pavilions'
import { EpisodeDirector, createEventBus, type DirectorEvents } from '@/station/venueDirector'
import { SECTOR_VOLUMES, type LogicalVolume } from '@/station/venues'
import { createToonRamp } from '@/render/palette'
import { CassetteDevice, DEVICE_PLACES, QUARTERS_TABLE, buildCassetteMesh, deviceProblems, followDirector } from './cassetteDevice'

const RAMP = createToonRamp()

const volumeContains = (v: LogicalVolume, x: number, z: number) => v.zones.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)

function slice(makeDevice: (scene: Scene) => CassetteDevice) {
  const scene = new Scene()
  const device = makeDevice(scene)
  const bus = createEventBus<DirectorEvents>()
  const deck = { calls: [] as string[], playFromTop() { this.calls.push('playFromTop') }, stop() { this.calls.push('stop') } }
  followDirector(bus, device, deck)
  const director = new EpisodeDirector({ stage: { applyGateSet: () => {}, setDressing: () => {} }, roster: { spawn: () => {} }, bus })
  const trace: { episode: string; place: string; problems: string[] }[] = []
  bus.on('episode_started', (p) => trace.push({ episode: p.episode, place: device.place, problems: deviceProblems(scene, device) }))
  let atConcert: string[] = []
  bus.on('concert_started', () => (atConcert = deviceProblems(scene, device)))
  director.start()
  while (!director.done) director.advance()
  return { scene, device, deck, trace, atConcert }
}

const honest = (scene: Scene) => {
  const d = new CassetteDevice(buildCassetteMesh(RAMP))
  scene.add(d.object)
  return d
}

describe('one cassette player: the concert moves it, never clones it', () => {
  it('planted defect first: a device that places a clone on the stage fails the invariant', () => {
    class Cloning extends CassetteDevice {
      constructor(obj: Object3D, private readonly scene: Scene) { super(obj) }
      override moveTo(place: 'quarters' | 'stage') {
        if (place === 'stage' && this.scene) {
          const c = this.object.clone()
          c.position.set(...DEVICE_PLACES.stage.at)
          this.scene.add(c)
          this.place = place
          return
        }
        super.moveTo(place)
      }
    }
    const r = slice((scene) => {
      const d = new Cloning(buildCassetteMesh(RAMP), scene)
      scene.add(d.object)
      return d
    })
    expect(r.atConcert.length).toBeGreaterThan(0)
    expect(r.atConcert.join(' | ')).toMatch(/2 cassette players/)
  })

  it('known positive: quarters through every episode, the same instance on the stage at the concert, played from the top', () => {
    const r = slice(honest)
    const before = r.trace.filter((t) => t.episode !== 'Concert')
    expect(before.length).toBeGreaterThan(0)
    for (const t of before) {
      expect(t.place, t.episode).toBe('quarters')
      expect(t.problems, t.episode).toEqual([])
    }
    expect(r.atConcert).toEqual([])
    expect(r.device.place).toBe('stage')
    expect(r.device.moves).toEqual(['stage'])
    expect(r.deck.calls).toEqual(['playFromTop'])
    let n = 0
    r.scene.traverse((o) => (n += o.name === 'device:cassette' ? 1 : 0))
    expect(n).toBe(1)
  })

  it('after the concert, a new run carries it back to the quarters and stops the tape', () => {
    const scene = new Scene()
    const device = honest(scene)
    const bus = createEventBus<DirectorEvents>()
    const calls: string[] = []
    followDirector(bus, device, { playFromTop: () => void calls.push('play'), stop: () => void calls.push('stop') })
    bus.emit('concert_started', { index: 6, volume: 'atrium-hall', t: 0 })
    bus.emit('episode_started', { index: 0, episode: 'Opening', volume: 'room-ne-a', t: 0 })
    expect(device.place).toBe('quarters')
    expect(calls).toEqual(['play', 'stop'])
    expect(deviceProblems(scene, device)).toEqual([])
  })

  it('places sit in their volumes: the table and the player in the quarters (device staging), the player on the stage', () => {
    const vol = (id: string) => SECTOR_VOLUMES.find((v) => v.id === id)!
    expect(vol('room-nw-a').staging).toContain('device')
    const [qx, , qz] = DEVICE_PLACES.quarters.at
    expect(volumeContains(vol('room-nw-a'), qx, qz)).toBe(true)
    expect(volumeContains(vol('room-nw-a'), QUARTERS_TABLE.center[0], QUARTERS_TABLE.center[2])).toBe(true)
    const [sx, , sz] = DEVICE_PLACES.stage.at
    expect(volumeContains(vol('atrium-hall'), sx, sz)).toBe(true)
    // Planted: a quarters spot moved into the next room (his shower, `hisw`) fails the same check. (Was x = -30 at qz,
    // outside only while the v3.2 shower overlapped it; the owner halved the shower 2026-12-04.)
    const shower = PAVILIONS.find((p) => p.id === 'hisw')!
    expect(volumeContains(vol('room-nw-a'), shower.x, shower.z)).toBe(false)
  })
})

describe('followDirector autoplay off (owner 2026-12-02: a button plays the concert tape)', () => {
  it('the player still moves to the stage at the concert, but the tape waits; default autoplay still plays', () => {
    for (const autoplay of [false, true]) {
      const scene = new Scene()
      const device = honest(scene)
      const bus = createEventBus<DirectorEvents>()
      const deck = { calls: [] as string[], playFromTop() { this.calls.push('playFromTop') }, stop() { this.calls.push('stop') } }
      followDirector(bus, device, deck, { autoplay })
      bus.emit('concert_started', { index: 6, volume: 'atrium-hall', t: 0 })
      expect(device.place).toBe('stage')
      expect(deck.calls.includes('playFromTop')).toBe(autoplay)
    }
  })
})
