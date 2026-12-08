/**
 * The door roll-out (Q84, Q85, Q89 settled 2026-12-05): every station door wears the dress of the space it opens into,
 * and the view draws the frames static and the leaves sliding. Known positives first (the lab is the station dress, his
 * room the 1920s one, the cinema glass), then the whole door list.
 */
import { Color, InstancedMesh, Matrix4, Scene, Vector3 } from 'three'
import { describe, expect, it } from 'vitest'
import { clipLeafPart, doorLeaf } from '@/entities/defs/doorDress'
import { createToonGradient } from '@/layers/surface/tileMaterial'
import { PALETTE } from '@/render/palette'
import { DOORS, doorFloorY, type DoorSpec } from './doors'
import { DRESS_BY_SPACE, doorLook } from './doorDress'
import { DoorView, frameYaw } from './doorMesh'
import { PAVILIONS } from './pavilions'
import { LEAF_TUCK, SlidingDoors } from './SlidingDoors'
import { StationPhysics } from './StationPhysics'
import { SECTOR_BOXES } from './sectorLayout'

const door = (id: string): DoorSpec => DOORS.find((d) => d.id === id)!

describe('door dress by space (Q89)', () => {
  it('known positives: the lab and the technical spaces wear the station template with their section; the territory the 1920s dress; the public hall glass', () => {
    expect(doorLook(door('lab'))).toMatchObject({ dress: 'station', code: { slot: 'tmpl.code.med', label: 'B2' } })
    expect(doorLook(door('life'))).toMatchObject({ dress: 'station', code: { slot: 'tmpl.code.atmos', label: 'L1' } })
    expect(doorLook(door('underdeck'))).toMatchObject({ dress: 'station', code: { slot: 'tmpl.code.caution', label: 'A0' } })
    for (const id of ['his', 'lodw2', 'arch', 'cafe', 'bar', 'bar3', 'gar3', 'rec']) expect(doorLook(door(id)), id).toEqual({ dress: 'deco', code: null })
    for (const id of ['cine', 'gift', 'obs', 'quiet']) expect(doorLook(door(id)), id).toEqual({ dress: 'glass', code: null })
  })

  it('an inner door takes the more technical of its two rooms: the seam into the technology shows on the door', () => {
    expect(doorLook(door('lab|app')).dress).toBe('station')
    expect(doorLook(door('work|life')).dress).toBe('station') // his music room into life support
    expect(doorLook(door('cine|bar')).dress).toBe('deco') // the glass cinema into the 1920s bar
    expect(doorLook(door('rec|seat')).dress).toBe('deco')
  })

  it('every door resolves; every row names a real space; an unknown space throws (no silent default)', () => {
    for (const d of DOORS) expect(() => doorLook(d), d.id).not.toThrow()
    const spaces = new Set([...PAVILIONS.map((p) => p.id), ...DOORS.filter((d) => d.kind === 'technical').map((d) => d.id)])
    for (const id of Object.keys(DRESS_BY_SPACE)) expect(spaces.has(id), id).toBe(true)
    expect(() => doorLook(door('lab'), {})).toThrow(/no dress for the space 'lab'/)
    // the three dresses are all in use
    expect(new Set(DOORS.map((d) => doorLook(d).dress))).toEqual(new Set(['station', 'deco', 'glass']))
  })

  it('the frame faces the street: local x along the opening, local −z along n, for every door', () => {
    for (const d of DOORS) {
      const m = new Matrix4().makeRotationY(frameYaw(d).yaw)
      const x = new Vector3(1, 0, 0).applyMatrix4(m)
      const front = new Vector3(0, 0, -1).applyMatrix4(m)
      expect(Math.abs(x.x * d.t[0] + x.z * d.t[1]), d.id).toBeCloseTo(1, 6)
      expect(front.x * d.n[0] + front.z * d.n[1], d.id).toBeCloseTo(1, 6)
    }
  })
})

describe('the sliding leaf, clipped to the opening', () => {
  const half = 1.25
  const limit = half + LEAF_TUCK
  it('shut: every part where it was built; fully open: what is left of the leaf sits in the tuck behind the jamb', () => {
    for (const dress of ['station', 'deco', 'glass'] as const) {
      const parts = doorLeaf(dress, { side: 1, half, tuck: LEAF_TUCK, fire: false, code: null, locked: false })
      for (const p of parts) {
        const shut = clipLeafPart(p, 1, 0, limit)!
        expect(shut[1] - shut[0], `${dress}/${p.name}`).toBeCloseTo(p.size[0], 9)
      }
      expect(clipLeafPart(parts[0]!, 1, half, limit)).toEqual([half, limit])
      for (const p of parts.slice(1)) {
        const s = clipLeafPart(p, 1, half, limit)
        if (s) expect(s[0], `${dress}/${p.name}`).toBeGreaterThanOrEqual(half - 1e-9)
      }
      // the window (the leaf's widest feature) is gone
      for (const p of parts.filter((q) => q.name.startsWith('window'))) expect(clipLeafPart(p, 1, half, limit), `${dress}/${p.name}`).toBeNull()
    }
  })

  it('half open: each part moved out by the slide, never wider than built, cut only at the jamb', () => {
    const slide = half / 2
    for (const side of [-1, 1] as const) {
      for (const p of doorLeaf('deco', { side, half, tuck: LEAF_TUCK, fire: false, code: null, locked: false })) {
        const u = side * p.at[0] // the part's centre out from the meeting edge
        const s = clipLeafPart(p, side, slide, limit)
        if (u - p.size[0] / 2 + slide >= limit) {
          expect(s, p.name).toBeNull()
          continue
        }
        expect(s![0], p.name).toBeCloseTo(u - p.size[0] / 2 + slide, 9) // its inner edge moved by exactly the slide
        expect(s![1] - s![0], p.name).toBeLessThanOrEqual(p.size[0] + 1e-9)
        if (u + p.size[0] / 2 + slide <= limit) expect(s![1] - s![0], p.name).toBeCloseTo(p.size[0], 9) // whole while it fits
      }
    }
  })
})

describe('DoorView over the live doors', () => {
  it('builds a frame per door, leaves inside the openings, a red lamp on the locked office; opening moves the leaves', async () => {
    const physics = await StationPhysics.create(SECTOR_BOXES)
    const doors = new SlidingDoors(physics.world)
    const scene = new Scene()
    const view = new DoorView(doors, createToonGradient(), scene)
    expect(view.frames.stats().entities).toBe(DOORS.length)
    expect(view.frames.stats().colliders).toBe(0) // the wall gaps keep the layout's colliders
    const meshes: InstancedMesh[] = []
    view.group.traverse((o) => o instanceof InstancedMesh && meshes.push(o))
    // every leaf part of every door sits in its opening: within half + tuck of the door's centre along t
    const at = new Vector3()
    const m = new Matrix4()
    const leaves = meshes.filter((x) => x.name.startsWith('station:door-leaves'))
    expect(leaves.length).toBeGreaterThan(0)
    // each instance: along its nearest door's opening within that door's half + tuck, across it within the frame's depth
    const sx = new Vector3()
    const inOpenings = () => {
      for (const mesh of leaves) {
        for (let k = 0; k < mesh.count; k++) {
          mesh.getMatrixAt(k, m)
          if (m.getMaxScaleOnAxis() < 1e-3) continue // a hidden part: a speck at the origin
          at.setFromMatrixPosition(m)
          const half = sx.setFromMatrixColumn(m, 0).length() / 2 // the part's width runs along the opening
          const dist = (q: DoorSpec) => Math.hypot(at.x - q.x, at.z - q.z, Math.max(0, doorFloorY(q) - at.y, at.y - doorFloorY(q) - 3.5) * 10) // outside a door's opening span is far (the passages' doors stand at 1.8 m)
          const d = DOORS.reduce((a, b) => (dist(b) < dist(a) ? b : a))
          const along = Math.abs((at.x - d.x) * d.t[0] + (at.z - d.z) * d.t[1])
          const across = Math.abs((at.x - d.x) * d.n[0] + (at.z - d.z) * d.n[1])
          expect(along + half, `${mesh.name}#${k} at ${d.id}`).toBeLessThanOrEqual(d.width / 2 + LEAF_TUCK + 1e-4) // float32 matrices
          expect(across, `${mesh.name}#${k} at ${d.id}`).toBeLessThanOrEqual(0.1)
        }
      }
    }
    inOpenings()

    // the locked office: the step lights it red
    doors.step(1 / 60, [])
    view.update()
    const lamps = meshes.find((x) => x.name === 'station:door-lamps')!
    const reds: number[] = []
    const c = new Color()
    for (let k = 0; k < lamps.count; k++) {
      lamps.getColorAt(k, c)
      if (c.getHex() === new Color(PALETTE['tmpl.glow.red']).getHex()) reds.push(k)
    }
    expect(reds.length).toBeGreaterThanOrEqual(1)

    // open one door: its leaves' instances change, the others' do not
    const before = leaves.map((x) => Float32Array.from(x.instanceMatrix.array))
    doors.get('lib')!.open = 1
    doors.version++
    view.update()
    // the instances that changed all belong to the library door; at least its two leaf bodies did
    const lib = door('lib')
    let moved = 0
    leaves.forEach((x, i) => {
      for (let k = 0; k < x.count; k++) {
        if (!x.instanceMatrix.array.slice(k * 16, k * 16 + 16).some((v, j) => v !== before[i]![k * 16 + j])) continue
        moved++
        m.fromArray(before[i]!, k * 16) // where it stood shut
        at.setFromMatrixPosition(m)
        expect(Math.hypot(at.x - lib.x, at.z - lib.z), `${x.name}#${k}`).toBeLessThanOrEqual(lib.width / 2 + LEAF_TUCK)
      }
    })
    expect(moved).toBeGreaterThanOrEqual(2)
    inOpenings() // open, still inside its frame: the parts carried past the jamb are cut there
    view.dispose()
    doors.dispose()
    physics.dispose()
  }, 30_000)
})
