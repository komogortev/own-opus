/**
 * The public elevator's look (Q160): the car (a floor, a ceiling with a lit panel, four corner posts, a handrail on its
 * back wall) that rides with `PublicElevator.carY`, and a pair of smoked-glass leaves on each deck's door that slide
 * apart while the doors stand open there. Boxes in the station's toon ramp; nothing here collides (the ride owns its
 * colliders).
 */
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshToonMaterial, type Material, type Texture } from 'three'
import { paint } from '@/render/palette'
import { deckFloorY } from './sectorLayout'
import { ELEVATOR, ELEVATOR_CAR, ELEVATOR_DOOR, type PublicElevator } from './publicElevator'

export class ElevatorView {
  readonly group = new Group()
  private readonly car = new Group()
  private readonly leaves: { deck: number; l: Mesh; r: Mesh }[] = []
  private readonly geo = new BoxGeometry(1, 1, 1)
  private readonly mats: Material[] = []

  constructor(private readonly lift: PublicElevator, gradient: Texture) {
    this.group.name = 'station:public-elevator'
    const toon = (color: number) => {
      const m = new MeshToonMaterial({ color, gradientMap: gradient })
      this.mats.push(m)
      return m
    }
    const frame = toon(paint('elev.frame'))
    const floor = toon(paint('elev.floor'))
    const glow = new MeshBasicMaterial({ color: paint('elev.glow') })
    const glass = new MeshBasicMaterial({ color: paint('elev.glass'), transparent: true, opacity: 0.55, depthWrite: false })
    this.mats.push(glow, glass)
    const c = ELEVATOR_CAR
    const w = c.x1 - c.x0
    const d = c.z1 - c.z0
    const cx = (c.x0 + c.x1) / 2
    const cz = (c.z0 + c.z1) / 2
    const part = (m: Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
      const mesh = new Mesh(this.geo, m)
      mesh.position.set(x, y, z)
      mesh.scale.set(sx, sy, sz)
      this.car.add(mesh)
    }
    part(floor, cx, -0.15, cz, w, 0.3, d)
    part(frame, cx, 2.9, cz, w, 0.12, d)
    part(glow, cx, 2.83, cz, w * 0.6, 0.03, d * 0.6)
    for (const [x, z] of [[c.x0 + 0.06, c.z0 + 0.06], [c.x1 - 0.06, c.z0 + 0.06], [c.x0 + 0.06, c.z1 - 0.06], [c.x1 - 0.06, c.z1 - 0.06]]) part(frame, x, 1.45, z, 0.1, 2.9, 0.1)
    part(frame, cx, 0.95, c.z0 + 0.12, w - 0.3, 0.06, 0.06) // handrail on the back (south) wall
    this.group.add(this.car)
    const half = ELEVATOR.door / 2
    for (const deck of ELEVATOR.decks) {
      const leaf = () => {
        const m = new Mesh(this.geo, glass)
        m.scale.set(half, ELEVATOR.doorH, 0.05)
        m.position.set(0, deckFloorY(deck) + ELEVATOR.doorH / 2, ELEVATOR_DOOR.z - 0.05)
        this.group.add(m)
        return m
      }
      this.leaves.push({ deck, l: leaf(), r: leaf() })
    }
    this.update()
  }

  /** Once per frame: the car to its height, the leaves to the door's opening. */
  update(): void {
    this.car.position.y = this.lift.carY
    const half = ELEVATOR.door / 2
    for (const { deck, l, r } of this.leaves) {
      const open = this.lift.isOpenAt(deck) ? this.lift.door : 0
      const slide = open * (half - 0.05)
      l.position.x = ELEVATOR_DOOR.x - half / 2 - slide
      r.position.x = ELEVATOR_DOOR.x + half / 2 + slide
    }
  }

  dispose(): void {
    this.group.removeFromParent()
    this.geo.dispose()
    for (const m of this.mats) m.dispose()
  }
}
