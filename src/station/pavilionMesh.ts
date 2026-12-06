/**
 * Layout v3.2 visual (`[proposal]`, every look waits for the owner's eye): the pavilions drawn upright and twisted.
 * Each wall panel of `PAVILION_WALLS` becomes a vertical quad strip whose upper rows turn about the pavilion's
 * centre, up to its full twist (±14°) at the roof; a roof cap (the ellipse at full twist) closes each pavilion
 * except the washroom risers, which run to the slab. Colour and opacity by glass class (`CLASSES`, as in the
 * plan's legend). The colliders stay the floor footprint (`sectorLayout.ts`): at head height (1.8 m, 6.3° of the
 * twist) the drawn glass runs up to ~1.3 m off the collider at the reception's long ends (rx 12 m), ~0.9 m on a
 * typical pavilion (rx 8 m); at the doors (short axis) ~0.5 m. Recorded as an outlier in the v3.2 build row.
 */
import { BoxGeometry, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, FrontSide, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, PlaneGeometry, SRGBColorSpace, type Material, type Texture } from 'three'
import { CLASSES, type GlassClass, type Nameplate, type Pavilion } from './pavilions'
import { deckFloorY, type PavilionWall } from './sectorLayout'

const ROWS = 4

function turn(cx: number, cz: number, x: number, z: number, a: number): [number, number] {
  const c = Math.cos(a)
  const s = Math.sin(a)
  const dx = x - cx
  const dz = z - cz
  return [cx + dx * c - dz * s, cz + dx * s + dz * c]
}

export function buildPavilionMesh(walls: readonly PavilionWall[], pavilions: readonly Pavilion[], gradient?: Texture): Group {
  const g = new Group()
  g.name = 'station:pavilions'
  const pos = new Map<GlassClass, number[]>()
  const add = (cls: GlassClass, ...v: number[]) => {
    const a = pos.get(cls) ?? []
    a.push(...v)
    pos.set(cls, a)
  }
  for (const w of walls) {
    for (let r = 0; r < ROWS; r++) {
      const f0 = r / ROWS
      const f1 = (r + 1) / ROWS
      const [ax0, az0] = turn(w.cx, w.cz, w.a[0], w.a[1], w.twist * f0)
      const [bx0, bz0] = turn(w.cx, w.cz, w.b[0], w.b[1], w.twist * f0)
      const [ax1, az1] = turn(w.cx, w.cz, w.a[0], w.a[1], w.twist * f1)
      const [bx1, bz1] = turn(w.cx, w.cz, w.b[0], w.b[1], w.twist * f1)
      const y0 = w.y0 + w.h * f0
      const y1 = w.y0 + w.h * f1
      add(w.cls, ax0, y0, az0, bx0, y0, bz0, bx1, y1, bz1, ax0, y0, az0, bx1, y1, bz1, ax1, y1, az1)
    }
  }
  // Roof caps: a fan over the ellipse turned by the full twist, 4 m up (risers: none, they reach the slab).
  for (const p of pavilions) {
    if (p.cls === 'wash') continue
    const y = deckFloorY(p.deck) + 4
    const n = 40
    const c = Math.cos(p.rot + p.twist)
    const s = Math.sin(p.rot + p.twist)
    const pt = (t: number): [number, number] => {
      const u = p.rx * Math.cos(t)
      const v = p.rz * Math.sin(t)
      return [p.x + u * c - v * s, p.z + u * s + v * c]
    }
    for (let i = 0; i < n; i++) {
      const [x0, z0] = pt((i / n) * 2 * Math.PI)
      const [x1, z1] = pt(((i + 1) / n) * 2 * Math.PI)
      add(p.cls, p.x, y, p.z, x1, y, z1, x0, y, z0)
    }
  }
  for (const [cls, v] of pos) {
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(v, 3))
    geo.computeVertexNormals()
    const k = CLASSES[cls]
    const mat = new MeshToonMaterial({ color: new Color(k.fill), gradientMap: gradient ?? null, transparent: true, opacity: Math.min(0.85, k.opacity + 0.1), depthWrite: false, side: DoubleSide })
    const mesh = new Mesh(geo, mat)
    mesh.name = `station:pavilion:${cls}`
    mesh.renderOrder = 1
    g.add(mesh)
  }
  return g
}

/** Plate size, m, and height of its centre above the floor `[proposal]`. */
const PLATE = { w: 1.7, h: 0.85, y: 2.3 }

/** The plate's face: the label on a dark enamel ground with a brass rule (1920s signage, `[proposal]`). */
function plateTexture(n: Nameplate): CanvasTexture | null {
  const c = typeof document !== 'undefined' ? document.createElement('canvas') : null
  const ctx = c?.getContext?.('2d') ?? null
  if (!c || !ctx) return null // headless (tests): a plain plate
  c.width = 512
  c.height = 256
  ctx.fillStyle = n.locked ? '#3f1d1d' : '#1f2a37'
  ctx.fillRect(0, 0, 512, 256)
  ctx.strokeStyle = '#c9a227'
  ctx.lineWidth = 10
  ctx.strokeRect(12, 12, 488, 232)
  const lines = n.text.split('\n')
  const size = Math.min(64, Math.floor(200 / lines.length))
  ctx.fillStyle = '#f5e9c8'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`
  lines.forEach((l, i) => ctx.fillText(l, 256, 128 + (i - (lines.length - 1) / 2) * size * 1.1, 470))
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}

/**
 * Where a door's access light mounts (the key card's light, a later system; scene detail grade plan §7 slice 2): on top
 * of the room's nameplate, centred, 2 cm proud of its street-side face. `null` for a room without a plate.
 */
export function plateLightMount(plates: readonly Nameplate[], id: string, floorY: (deck: number) => number): { x: number; y: number; z: number; normal: readonly [number, number] } | null {
  const n = plates.find((q) => q.id === id)
  if (!n) return null
  return { x: n.x + n.normal[0] * 0.02, y: floorY(n.deck) + PLATE.y + PLATE.h / 2 + 0.06, z: n.z + n.normal[1] * 0.02, normal: [n.normal[0], n.normal[1]] }
}

/**
 * The nameplates (`nameplates()` in `pavilions.ts`): a slim brass post and a plate readable from both faces, by each
 * pavilion's door. Visual only: they do not collide and stay off the nav grid.
 */
export function buildNameplates(plates: readonly Nameplate[], floorY: (deck: number) => number): Group {
  const g = new Group()
  g.name = 'station:nameplates'
  const plane = new PlaneGeometry(PLATE.w, PLATE.h)
  // The post stops at the plate's lower edge (slice 0 of the scene detail grade: through the plate it hid the middle
  // digit of a room number).
  const postH = PLATE.y - PLATE.h / 2
  const postGeo = new BoxGeometry(0.07, postH, 0.07)
  const postMat = new MeshBasicMaterial({ color: 0xc9a227 })
  g.add(new Mesh(new BufferGeometry(), postMat)) // owns the shared post material for disposal
  for (const n of plates) {
    const y = floorY(n.deck)
    const yaw = Math.atan2(n.normal[0], n.normal[1])
    const tex = plateTexture(n)
    for (const face of [0, Math.PI]) {
      const mat = new MeshBasicMaterial({ color: tex ? 0xffffff : n.locked ? 0x7f1d1d : 0x1f2a37, map: tex, side: FrontSide })
      const m = new Mesh(plane, mat)
      m.position.set(n.x, y + PLATE.y, n.z)
      m.rotation.y = yaw + face
      m.name = `nameplate:${n.id}`
      g.add(m)
    }
    const post = new Mesh(postGeo, postMat)
    post.position.set(n.x, y + postH / 2, n.z)
    g.add(post)
  }
  return g
}

export function disposePavilionMesh(g: Group): void {
  const geos = new Set<BufferGeometry>()
  const mats = new Set<Material>()
  const texs = new Set<Texture>()
  g.traverse((o) => {
    if (o instanceof Mesh) {
      geos.add(o.geometry)
      const m = o.material as Material & { map?: Texture | null }
      mats.add(m)
      if (m.map) texs.add(m.map)
    }
  })
  for (const x of geos) x.dispose()
  for (const x of mats) x.dispose()
  for (const x of texs) x.dispose()
}
