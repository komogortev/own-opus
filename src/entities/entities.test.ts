/**
 * Spec B slice E0 (docs/specs/entities-prefabs-scenarios.md §7: T1–T4, T7, T10 + the builder's own contract).
 * House rule (agent-conduct R2): each check also runs against a planted defect that must make it fail.
 */
import { InstancedMesh, Matrix4, Mesh, MeshToonMaterial, Quaternion, Scene, Vector3, type Object3D } from 'three'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { createPalette, defaultBehaviours, EntityWorld, type BehaviourDecl, type ColliderBox, type ColliderPort, type EntityDef, type EntityWorldOptions, type Placement } from './index'

const palette = createPalette({ slots: { wood: 0x92400e, white: 0xe2e8f0, metal: 0x3f3f46, reel: 0xfafafa, glass: 0x9ad7ff, accent: 0xf59e0b, leaf: 0x16a34a } })

function fakeColliders() {
  const groups = new Map<string, ColliderBox[]>()
  let commits = 0
  const port: ColliderPort = {
    setGroup: (k, b) => (b?.length ? groups.set(k, [...b]) : groups.delete(k)),
    commit: () => commits++,
  }
  return { port, groups, commits: () => commits }
}

const bed: EntityDef = {
  def: 'prop.bed',
  parts: [{ name: 'frame', prim: { kind: 'box' }, at: [0, 0, 0], size: [1.1, 0.55, 2.1], slot: 'white' }],
  collider: { mode: 'parts' },
  instancing: 'batch',
  behaviours: [{ kind: 'interactable', prompt: 'bed', speaker: 'Bed', text: 'Go to sleep?', reach: 1.8 }],
}
const table: EntityDef = {
  def: 'prop.table',
  parts: [
    { name: 'top', prim: { kind: 'box' }, at: [0, 0.7, 0], size: [1.2, 0.05, 0.7], slot: 'wood' },
    { name: 'leg', prim: { kind: 'cylinder', segments: 6 }, at: [0, 0, 0], size: [0.1, 0.7, 0.1], slot: 'metal' },
  ],
  collider: { mode: 'bounds' },
  instancing: 'batch',
}
const pane: EntityDef = {
  def: 'prop.pane',
  parts: [{ name: 'pane', prim: { kind: 'box' }, at: [0, 0, 0], size: [2, 2, 0.1], slot: 'glass', shader: 'glass', opacity: 0.18 }],
  collider: { mode: 'none' },
  instancing: 'batch',
}
const device: EntityDef = {
  def: 'device.cassette',
  parts: [
    { name: 'body', prim: { kind: 'box' }, at: [0, 0, 0], size: [0.62, 0.34, 0.18], slot: 'metal' },
    { name: 'reel-l', prim: { kind: 'cylinder', segments: 20 }, at: [-0.045, 0.19, -0.1], size: [0.044, 0.012, 0.044], rot: [Math.PI / 2, 0, 0], slot: 'reel', collide: false },
    { name: 'reel-r', prim: { kind: 'cylinder', segments: 20 }, at: [0.045, 0.19, -0.1], size: [0.044, 0.012, 0.044], rot: [Math.PI / 2, 0, 0], slot: 'reel', collide: false },
  ],
  collider: { mode: 'none' },
  instancing: 'unique',
  anchors: { tape: [0, 0.19, -0.1] },
  behaviours: [
    { kind: 'spin', part: 'reel-l', axis: 'y', radPerS: 6, when: 'cassette.playing' },
    { kind: 'spin', part: 'reel-r', axis: 'y', radPerS: 6, when: 'cassette.playing' },
  ],
}
const spinner: EntityDef = {
  def: 'prop.spinner',
  parts: [{ name: 'fan', prim: { kind: 'box' }, at: [0, 0, 0], size: [1, 0.1, 0.2], slot: 'metal' }],
  collider: { mode: 'none' },
  instancing: 'batch',
  behaviours: [{ kind: 'spin', part: 'fan', axis: 'y', radPerS: 6, when: 'fan.on' }],
}
const ALL = [bed, table, pane, device, spinner]

const worlds: EntityWorld[] = []
function world(o: Partial<EntityWorldOptions> = {}) {
  const scene = new Scene()
  const cols = fakeColliders()
  const w = new EntityWorld({ scene, palette, defs: ALL, colliders: cols.port, signals: ['cassette.playing', 'fan.on'], ...o })
  worlds.push(w)
  return { w, scene, cols }
}
afterEach(() => {
  worlds.splice(0).forEach((w) => w.dispose())
})

const withBehaviour = (b: BehaviourDecl | Record<string, unknown>): EntityDef => ({ ...bed, def: 'prop.odd', behaviours: [b as BehaviourDecl] })

describe('T1 an unknown behaviour fails loudly', () => {
  it('KNOWN POSITIVE: a declared kind the registry does not know throws at build, naming id, def and the known kinds', () => {
    const { w, scene } = world({ defs: [...ALL, withBehaviour({ kind: 'wobble' })] })
    expect(() => w.build([{ id: 'quarters:bed', def: 'prop.odd', at: [0, 0, 0] }])).toThrow(
      /entity 'quarters:bed' \(prop\.odd\): unknown behaviour 'wobble'; known: spin, bob, sway, follow-path, interactable, trigger-zone, emissive-pulse/,
    )
    expect(scene.children).toHaveLength(0) // nothing half-built
  })
  it('the check reads the registry: a registry without spin rejects the cassette; the full one builds it', () => {
    const gap = world({ behaviours: defaultBehaviours().without('spin') }).w
    expect(() => gap.build([{ id: 'device:cassette', def: 'device.cassette', at: [0, 0, 0] }])).toThrow(/unknown behaviour 'spin'/)
    const honest = world().w
    expect(() => honest.build([{ id: 'device:cassette', def: 'device.cassette', at: [0, 0, 0] }])).not.toThrow()
  })
})

describe('T2 an undeclared signal fails loudly', () => {
  it('KNOWN POSITIVE: a typo in `when` throws; the declared name builds', () => {
    const typo: EntityDef = { ...device, def: 'device.typo', behaviours: [{ kind: 'spin', part: 'reel-l', axis: 'y', radPerS: 6, when: 'cassete.playing' }] }
    const { w } = world({ defs: [...ALL, typo] })
    expect(() => w.build([{ id: 'device:typo', def: 'device.typo', at: [0, 0, 0] }])).toThrow(/undeclared signal 'cassete\.playing' \(declared: cassette\.playing, fan\.on\)/)
    expect(() => w.setSignal('cassete.playing', true)).toThrow(/undeclared signal/)
  })
})

describe('T3 every other descriptor rule throws, naming the field', () => {
  const part = bed.parts[0]
  const cases: [string, EntityDef, RegExp][] = [
    ['unknown palette slot', { ...bed, def: 'x', parts: [{ ...part, slot: '#ff0000' }] }, /unknown palette slot '#ff0000'/],
    ['unknown shader', { ...bed, def: 'x', parts: [{ ...part, shader: 'pbr' as never }] }, /unknown shader variant 'pbr'/],
    ['opacity without glass', { ...bed, def: 'x', parts: [{ ...part, opacity: 0.5 }] }, /opacity is only for shader 'glass'/],
    ['glass without opacity', { ...bed, def: 'x', parts: [{ ...part, shader: 'glass' }] }, /glass needs opacity/],
    ['unknown lod key', { ...bed, def: 'x', lod: { cullBeyond: 50, levels: 3 } as never }, /unknown lod key 'levels'/],
    ['behaviour on a missing part', { ...spinner, def: 'x', behaviours: [{ kind: 'spin', part: 'blade', axis: 'y', radPerS: 1 }] }, /spin: unknown part 'blade'/],
    ['duplicate part name', { ...table, def: 'x', parts: [table.parts[0], { ...table.parts[1], name: 'top' }] }, /duplicate part name/],
    ['accent off its allow-list (P2)', { ...bed, def: 'x', parts: [{ ...part, slot: 'accent' }] }, /accent slot is reserved/],
    ['jitter outside a theme', { ...bed, def: 'x', parts: [{ ...part, prim: { kind: 'jitter', base: 'ico', variant: 0 } }] }, /jitter primitives come from a theme/],
    ['collide with mode none', { ...pane, def: 'x', parts: [{ ...pane.parts[0], collide: true }] }, /collide: true but the collider mode is 'none'/],
    ['zero size', { ...bed, def: 'x', parts: [{ ...part, size: [1, 0, 1] }] }, /size must be 3 numbers > 0/],
    ['unknown anchor on interactable', { ...bed, def: 'x', behaviours: [{ kind: 'interactable', prompt: 'p', speaker: 's', text: 't', reach: 1, anchor: 'nose' }] }, /unknown anchor 'nose'/],
  ]
  it.each(cases)('%s', (_, def, re) => {
    const { w } = world({ defs: [...ALL, def] })
    expect(() => w.build([{ id: 'odd:one', def: 'x', at: [0, 0, 0] }])).toThrow(re)
  })
  it('placement rules: bad id, duplicate id (in one list and against the world), unknown def, unknown frame', () => {
    const { w } = world()
    expect(() => w.build([{ id: 'Quarters Bed', def: 'prop.bed', at: [0, 0, 0] }])).toThrow(/id does not match/)
    expect(() => w.build([{ id: 'a', def: 'prop.bed', at: [0, 0, 0] }, { id: 'a', def: 'prop.bed', at: [1, 0, 0] }])).toThrow(/duplicate id/)
    w.build([{ id: 'a', def: 'prop.bed', at: [0, 0, 0] }])
    expect(() => w.build([{ id: 'a', def: 'prop.bed', at: [0, 0, 0] }])).toThrow(/duplicate id/)
    expect(() => w.build([{ id: 'b', def: 'prop.sofa', at: [0, 0, 0] }])).toThrow(/unknown def/)
    expect(() => w.build([{ id: 'b', def: 'prop.bed', frame: 'pavilion:lab', at: [0, 0, 0] }])).toThrow(/unknown frame 'pavilion:lab'/)
  })
  it('the same defs are valid: control', () => {
    const { w } = world()
    expect(() => w.build(ALL.map((d, i) => ({ id: `ok:${i}`, def: d.def, at: [i * 3, 0, 0] as [number, number, number] })))).not.toThrow()
  })
})

// A fixture counted by hand: 3 tables, 2 beds, 1 pane (set 'hall'); 1 cassette (unique, own set).
const HALL: Placement[] = [
  ...[0, 1, 2].map((i) => ({ id: `hall:table#${i}`, def: 'prop.table', set: 'hall', colliderGroup: 'dressing:atrium-hall', at: [i * 3, 0, 0] as [number, number, number] })),
  { id: 'hall:bed#0', def: 'prop.bed', set: 'hall', colliderGroup: 'dressing:atrium-hall', at: [0, 0, 5] },
  { id: 'hall:bed#1', def: 'prop.bed', set: 'hall', colliderGroup: 'dressing:atrium-hall', at: [3, 0, 5], yaw: Math.PI / 2 },
  { id: 'hall:pane', def: 'prop.pane', set: 'hall', at: [0, 0, -5] },
  { id: 'device:cassette', def: 'device.cassette', at: [10, 1, 0] },
]

describe('T4 descriptor → counts', () => {
  it('batches, instances, uniques, colliders, live behaviours equal the hand count', () => {
    const { w, scene, cols } = world()
    w.build(HALL)
    // batches (set hall): box-toon (3 table tops + 2 beds = 5), cylinder:6-toon (3 legs), box-glass (1 pane) = 3 batches, 9 instances
    // colliders: tables 'bounds' 3 + beds 'parts' 2 = 5 in dressing:atrium-hall; pane and cassette none
    // live behaviours: 2 bed interactables + 2 cassette spins = 4
    const want = { batches: 3, instances: 9, entities: 7, uniques: 1, colliders: 5, liveBehaviours: 4 }
    expect(w.stats()).toEqual(want)
    expect(w.stats()).not.toEqual({ ...want, instances: 10 }) // planted: an off-by-one expectation fails
    expect([...cols.groups.keys()]).toEqual(['dressing:atrium-hall'])
    const meshes = scene.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh)
    expect(meshes.map((m) => m.count).sort()).toEqual([1, 3, 5])
    expect(w.object('device:cassette')!.name).toBe('device:cassette')
    expect(w.object('hall:bed#0')).toBeUndefined()
  })
  it('an empty build adds nothing; dispose leaves an empty scene and no colliders', () => {
    const { w, scene, cols } = world()
    w.build([])
    expect(scene.children).toHaveLength(0)
    w.build(HALL)
    w.dispose()
    expect(scene.children).toHaveLength(0)
    expect(cols.groups.size).toBe(0)
  })
  it('colliders: a yawed bed gives rotY, a table gives one bounds box, show(set, false) removes the group', () => {
    const { w, cols } = world()
    w.build(HALL)
    const boxes = cols.groups.get('dressing:atrium-hall')!
    const yawed = boxes.find((b) => b.center[0] === 3 && b.center[2] === 5)!
    expect(yawed.rotY).toBeCloseTo(Math.PI / 2, 9)
    expect(yawed.half.map((h) => +h.toFixed(6))).toEqual([0.55, 0.275, 1.05])
    const t0 = boxes.find((b) => b.center[0] === 0 && b.center[2] === 0)!
    expect(t0.half.map((h) => +h.toFixed(6))).toEqual([0.6, 0.375, 0.35]) // top + leg: 1.2 × 0.75 × 0.7
    w.show('hall', false)
    expect(cols.groups.has('dressing:atrium-hall')).toBe(false)
    w.show('hall', true)
    expect(cols.groups.get('dressing:atrium-hall')).toHaveLength(5)
    expect(() => w.show('hal', true)).toThrow(/unknown set 'hal'/)
  })
})

const angleY = (m: Matrix4, part: Matrix4) => {
  // motion = local⁻¹ · (base⁻¹ · m): recover the part's own rotation about its local y
  const q = new Quaternion()
  new Matrix4().copy(part).invert().multiply(m).decompose(new Vector3(), q, new Vector3())
  return 2 * Math.atan2(q.y, q.w)
}

describe('T7 behaviour cadence', () => {
  it('spin advances only while its signal is on; 60 frames × 1/60 s at 6 rad/s = 6 rad; a static batch is not re-uploaded', () => {
    const { w, scene } = world()
    w.build([...HALL, { id: 'hall:fan', def: 'prop.spinner', set: 'fans', at: [0, 3, 0] }])
    const rest = w.partMatrix('hall:fan', 'fan').clone()
    const statics = scene.children.filter((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.startsWith('entities:hall|'))
    const versions = statics.map((m) => m.instanceMatrix.version)
    for (let i = 0; i < 60; i++) w.tick(1 / 60)
    expect(w.partMatrix('hall:fan', 'fan').equals(rest)).toBe(true) // signal off: no motion
    w.setSignal('fan.on', true)
    for (let i = 0; i < 60; i++) w.tick(1 / 60)
    const after = w.partMatrix('hall:fan', 'fan')
    const a = angleY(after, rest)
    expect(Math.abs(a - (6 - 2 * Math.PI))).toBeLessThan(1e-6) // 6 rad wrapped into (−π, π]
    w.setSignal('fan.on', false)
    for (let i = 0; i < 30; i++) w.tick(1 / 60)
    expect(w.partMatrix('hall:fan', 'fan').equals(after)).toBe(true) // planted would be: signal left on → moves
    expect(statics.map((m) => m.instanceMatrix.version)).toEqual(versions)
    // the GPU buffer of the fan batch holds the same matrix as the CPU record
    const fanBatch = scene.children.find((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.startsWith('entities:fans|'))!
    const g = new Matrix4()
    fanBatch.getMatrixAt(0, g)
    expect(g.elements.every((v, k) => Math.abs(v - after.elements[k]) < 1e-6)).toBe(true) // float32 on the GPU side
  })
  it('unique entities: the reels spin in their mesh matrices while the tape plays', () => {
    const { w } = world()
    w.build(HALL)
    w.setSignal('cassette.playing', true)
    for (let i = 0; i < 30; i++) w.tick(1 / 60)
    const reel = w.object('device:cassette')!.getObjectByName('reel-l') as Mesh
    const q = new Quaternion()
    reel.matrix.decompose(new Vector3(), q, new Vector3())
    const local = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)
    const spin = local.clone().invert().multiply(q)
    expect(2 * Math.atan2(spin.y, spin.w)).toBeCloseTo(3, 6)
  })
  it('setLive: a behaviour off the live list does not run; an unknown handle throws', () => {
    const { w } = world()
    w.build([{ id: 'hall:fan', def: 'prop.spinner', at: [0, 0, 0] }, { id: 'quarters:bed', def: 'prop.bed', at: [5, 0, 0] }])
    w.setSignal('fan.on', true)
    w.setLive(['quarters:bed/interactable'])
    const rest = w.partMatrix('hall:fan', 'fan').clone()
    for (let i = 0; i < 10; i++) w.tick(1 / 60)
    expect(w.partMatrix('hall:fan', 'fan').equals(rest)).toBe(true)
    expect(w.interactables().map((p) => p.id)).toEqual(['bed'])
    w.setLive([])
    expect(w.interactables()).toEqual([])
    expect(() => w.setLive(['quarters:bed/spin'])).toThrow(/unknown behaviour handle/)
  })
  it('no Math.random in src/entities (three itself uses it for uuids, so the guard is a source scan)', () => {
    const dir = dirname(fileURLToPath(import.meta.url))
    const calls = (src: string) => src.split(String.fromCharCode(10)).filter((l) => /Math\.random\s*\(/.test(l) && !l.trim().startsWith('//') && !l.trim().startsWith('*'))
    expect(calls('const r = Math.random()')).toHaveLength(1) // planted: the scan sees a call
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
    expect(files.length).toBeGreaterThanOrEqual(6)
    for (const f of files) expect(calls(readFileSync(join(dir, f), 'utf8')), f).toEqual([])
  })
  it('seeded phase is deterministic per id and differs between ids', () => {
    const bobber: EntityDef = { ...bed, def: 'prop.bob', behaviours: [{ kind: 'bob', amp: 0.1, periodS: 2, phase: 'seeded' }] }
    const run = (id: string) => {
      const { w } = world({ defs: [...ALL, bobber] })
      w.build([{ id, def: 'prop.bob', at: [0, 0, 0] }])
      w.tick(0.3)
      return w.partMatrix(id, 'frame').elements.join(',')
    }
    expect(run('street:plant#3')).toBe(run('street:plant#3'))
    expect(run('street:plant#3')).not.toBe(run('street:plant#4'))
  })
})

describe('T10 Spec A resolver: pose(id, anchor)', () => {
  it('base, top, front and a declared anchor; setPose moves them; unknown id or anchor throws', () => {
    const { w } = world()
    w.build(HALL)
    expect(w.pose('device:cassette').position).toEqual([10, 1, 0])
    const top = w.pose('device:cassette', 'top').position
    expect(top[1]).toBeCloseTo(1.34, 9)
    const front = w.pose('device:cassette', 'front').position
    expect(front[2]).toBeLessThan(0) // front = local −z
    expect(w.pose('device:cassette', 'tape').position.map((v) => +v.toFixed(6))).toEqual([10, 1.19, -0.1])
    w.setPose('device:cassette', { position: [2, 2, 14.6], yaw: Math.PI })
    const tape = w.pose('device:cassette', 'tape').position.map((v) => +v.toFixed(6))
    expect(tape).toEqual([2, 2.19, 14.7]) // yaw π turns local −z to +z
    expect((w.object('device:cassette') as Object3D).position.toArray()).toEqual([2, 2, 14.6])
    expect(() => w.pose('device:casette')).toThrow(/unknown entity 'device:casette'/)
    expect(() => w.pose('device:cassette', 'frnt')).toThrow(/unknown anchor 'frnt'/)
  })
})

describe('run-time spawn / despawn (Zoo drops)', () => {
  it('swap-remove keeps every other instance where it was; batches grow past their first capacity', () => {
    const { w, scene } = world()
    for (let n = 0; n < 20; n++) w.spawn('prop.bed', `zoo-drop#${n}`, { position: [n, 0, 0], yaw: 0 }, { set: 'zoo-drops' })
    w.despawn('zoo-drop#5')
    w.despawn('zoo-drop#0')
    const batch = scene.children.find((o): o is InstancedMesh => o instanceof InstancedMesh && o.name.startsWith('entities:zoo-drops|'))!
    expect(batch.count).toBe(18)
    const m = new Matrix4()
    const seen: number[] = []
    for (let i = 0; i < batch.count; i++) {
      batch.getMatrixAt(i, m)
      seen.push(Math.round(new Vector3().setFromMatrixPosition(m).x))
    }
    expect(seen.sort((a, b) => a - b)).toEqual([...Array(20).keys()].filter((n) => n !== 0 && n !== 5))
    for (const id of w.ids()) expect(w.pose(id).position[0]).toBe(+id.split('#')[1])
    expect(() => w.despawn('zoo-drop#5')).toThrow(/unknown entity/)
    expect(scene.children.filter((o) => o instanceof InstancedMesh)).toHaveLength(1) // the grown mesh replaced the old one
  })
})

describe('gameplay behaviours', () => {
  it('interactables report the prompt at the entity base, like PromptPoint', () => {
    const { w } = world()
    w.build([{ id: 'quarters:bed', def: 'prop.bed', at: [-41, 6, 46] }])
    expect(w.interactables()).toEqual([{ handle: 'quarters:bed/interactable', id: 'bed', x: -41, y: 6, z: 46, r: 1.8, speaker: 'Bed', prompt: 'Go to sleep?' }])
    w.show('quarters:bed', false)
    expect(w.interactables()).toEqual([])
  })
  it('trigger zones emit enter and exit once per crossing, in the entity frame', () => {
    const gate: EntityDef = { ...pane, def: 'prop.gate', behaviours: [{ kind: 'trigger-zone', zone: 'door', box: { at: [0, 0, 0], size: [2, 3, 2] }, on: 'both' }] }
    const { w } = world({ defs: [...ALL, gate] })
    w.build([{ id: 'hall:gate', def: 'prop.gate', at: [10, 0, 0], yaw: Math.PI / 2 }])
    expect(w.updateZones([0, 0, 0])).toEqual([])
    expect(w.updateZones([10.5, 0, 0.5])).toEqual([{ entity: 'hall:gate', zone: 'door', type: 'enter' }])
    expect(w.updateZones([10.6, 0, 0.5])).toEqual([])
    expect(w.updateZones([13, 0, 0])).toEqual([{ entity: 'hall:gate', zone: 'door', type: 'exit' }])
  })
  it('emissive pulse drives the unique entity’s own materials only', () => {
    const lamp: EntityDef = { ...device, def: 'device.lamp', behaviours: [{ kind: 'emissive-pulse', slot: 'leaf', min: 0, max: 1, periodS: 2 }] }
    const { w } = world({ defs: [...ALL, lamp] })
    w.build([{ id: 'hall:lamp', def: 'device.lamp', at: [0, 0, 0] }, { id: 'device:cassette', def: 'device.cassette', at: [3, 0, 0] }])
    w.tick(1) // half a period: full intensity
    const lampBody = (w.object('hall:lamp')!.getObjectByName('body') as Mesh).material as MeshToonMaterial
    const cassBody = (w.object('device:cassette')!.getObjectByName('body') as Mesh).material as MeshToonMaterial
    expect(lampBody.emissive.getHex()).toBe(0x16a34a)
    expect(cassBody.emissive.getHex()).toBe(0)
  })
})
