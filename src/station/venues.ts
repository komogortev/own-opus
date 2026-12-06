/**
 * Venue layer (docs/EPISODES-ARCHITECTURE.md §3; scenario side: SCENARIO §4b, docs/scenario-2 89a2d0e).
 *
 * The station describes its space as LOGICAL VOLUMES (floor areas on a deck with properties) joined by
 * PORTALS (doors, stairs, ramps, some through a GATE). The story asks for PLACES and EPISODE SETTINGS;
 * the matcher maps each to a volume or says which requirement nothing meets. Several places may share
 * a volume; one hall can host several episodes by dressing.
 *
 * Authored here: the volumes' outlines, their furniture (`staging`) and the portal graph. DERIVED from
 * geometry: floor area → capacity (1.5 m² per person standing), `window` (the volume touches the hull's
 * window band). The gate sightline is a ray check against the Rapier interior world (`sightline`).
 *
 * Every assignment below is a proposal for sector 1 (inert until the owner accepts it).
 */
import { SECTOR, deckFloorY, rectMinus, squareHalfAt } from './sectorLayout'
import { PAVILIONS, doorOf, innerDoor, overlapping, ownsShared, roomCells, toWorld } from './pavilions'

/** v3.2 adds `counter` (bar, café, shop), `seats` (lounges, cinema, quiet room) and `wash` (the risers) `[proposal]`. */
export type Staging = 'bed' | 'medical' | 'device' | 'shelves' | 'floor' | 'gallery' | 'stage' | 'window' | 'guard-post' | 'counter' | 'seats' | 'wash'

/**
 * Who may be in a volume during a visit:
 *  - private: him and residents only (his rooms);
 *  - shared:  him, residents AND passing public (the common floor the public route crosses);
 *  - public:  the public's side (the spawn room and the lobby, outside the premises).
 */
export type Access = 'private' | 'shared' | 'public'

export interface Rect {
  x0: number
  x1: number
  z0: number
  z1: number
}

export interface LogicalVolume {
  id: string
  deck: number
  /** Floor outline(s), station-local metres (may overlap other volumes: e.g. the hall inside the common floor). */
  zones: Rect[]
  access: Access
  /** Inside the confinement (him). */
  premises: boolean
  /** Authored furniture / staging; `window` is added by geometry (`windowed`). */
  staging: Staging[]
  dressings: string[]
  /** Flag that must be set before the volume can be used (e.g. the observation deck). */
  opensBy?: string
  /** Hard cap below the area-derived capacity (small rooms by design), persons. */
  maxCapacity?: number
  /**
   * A glass pavilion (v3.2): it sees the hull's window band across the window corridor, so `windowed` counts it
   * within `WINDOW_VIEW_M` of the hull, not only touching it `[proposal]`.
   */
  glazed?: boolean
  /**
   * An open floor (owner 2026-12-05, the round decks): its zones are the square slab, and it runs on over the slab's
   * skirts to the round hull: the nav grid gives it the window ring's cells (`npc/navGrid.ts`) `[proposal]`.
   */
  toHull?: boolean
}

export interface Gate {
  id: string
  /** Centre of the gate opening, station-local metres (the sightline target, 1.5 m above the floor). */
  at: [number, number, number]
  /** The volume it is seen from / guarded from. */
  side: string
}

export interface Portal {
  a: string
  b: string
  via: string
  /** The gate it passes, if any (closed for him; the public passes on visits). */
  gate?: string
}

const H = SECTOR.half
const B = SECTOR.baseHalf
const atrium = SECTOR.atriumHalf
const bh = SECTOR.balconyHalf
/** Where visitors appear (the spawn room under the base floor). */
export const PUBLIC_ARRIVAL = 'spawn-room'

/** Each pavilion's volume (`pavilions.ts` ROLES): its room is its ellipse minus the lenses its neighbours own. */
const pavilionVolumes: LogicalVolume[] = PAVILIONS.map((p) => ({
  id: p.role.volume,
  deck: p.deck,
  zones: roomCells(p),
  access: p.role.access,
  premises: p.role.access !== 'public',
  staging: p.role.staging as Staging[],
  dressings: p.role.dressings ?? [],
  ...(p.role.opensBy ? { opensBy: p.role.opensBy } : {}),
  ...(p.role.maxCapacity !== undefined ? { maxCapacity: p.role.maxCapacity } : {}),
  glazed: p.cls !== 'tech' && p.cls !== 'wash',
}))
/** The open volume of a deck, which the pavilions' street doors open onto. */
const OPEN_FLOOR: Record<number, string> = { 1: 'common-floor', 2: 'street-d2', 3: 'obs-deck' }
const pavilionPortals: Portal[] = PAVILIONS.flatMap((p) => {
  const out: Portal[] = []
  const d = doorOf(p)
  if (d && p.role.door === 'street' && !p.role.locked) out.push({ a: OPEN_FLOOR[p.deck], b: p.role.volume, via: `${p.id} street door`, ...(p.role.gate ? { gate: p.role.gate } : {}) })
  for (const q of overlapping(p, PAVILIONS)) if (ownsShared(p, q) && innerDoor(p.id, q.id)) out.push({ a: q.role.volume, b: p.role.volume, via: `inner door ${q.id}–${p.id}` })
  return out
})
const pav = (id: string) => PAVILIONS.find((p) => p.id === id)!
const deckPavilionZones = (d: number) => PAVILIONS.filter((p) => p.deck === d).flatMap((p) => roomCells(p))
/** Layout v3.2 (owner 2026-12-03, working base). Every assignment is a proposal until the owner accepts it. */
export const SECTOR_VOLUMES: readonly LogicalVolume[] = [
  // Deck 0: the spawn room — visitors are generated here, then take the lift (placeholder) up.
  { id: 'spawn-room', deck: 0, zones: [SECTOR.spawnRoom], access: 'public', premises: false, staging: ['floor'], dressings: [] },
  // Deck 0: the underdeck workshop (O98): the mechanic's room and the machines, through the technical door. Staff only.
  { id: 'underdeck-workshop', deck: 0, zones: [SECTOR.underdeck], access: 'private', premises: true, staging: ['floor'], dressings: [], maxCapacity: 6 },
  // Deck 1: the hotel reception round the lift top (volume id `lobby`, outside the premises) and the amenity
  // pavilions are in `pavilionVolumes`; the base floor between them (his common floor; public on visits) and the
  // hall under the atrium, which takes the skins.
  { id: 'common-floor', deck: 1, zones: rectMinus({ x0: -B, x1: B, z0: -B, z1: B }, deckPavilionZones(1)), access: 'shared', premises: true, staging: ['floor'], dressings: [], toHull: true },
  {
    id: 'atrium-hall',
    deck: 1,
    zones: [{ x0: -bh, x1: bh, z0: -bh, z1: bh }],
    access: 'shared',
    premises: true,
    staging: ['floor', 'stage'],
    dressings: ['street', 'reception', 'concert', 'zoo'],
  },
  // Deck 2: the open deck (the balcony edge at the atrium and the streets between the pavilions; stairs straight
  // up from the hall); the pavilions are in `pavilionVolumes`.
  {
    id: 'street-d2',
    deck: 2,
    zones: rectMinus({ x0: -H, x1: H, z0: -H, z1: H }, [{ x0: -atrium, x1: atrium, z0: -atrium, z1: atrium }, ...deckPavilionZones(2)]),
    access: 'shared',
    premises: true,
    staging: ['floor', 'gallery'],
    dressings: [],
    toHull: true,
  },
  // Deck 3: the terrace round the atrium (the v2 observation deck; ceiling transparent by a switch), gated until a
  // thread opens the view; the Zoo opens it to the public for the visit. Its pavilions are in `pavilionVolumes`.
  {
    id: 'obs-deck',
    deck: 3,
    zones: rectMinus({ x0: -H, x1: H, z0: -H, z1: H }, [{ x0: -atrium, x1: atrium, z0: -atrium, z1: atrium }, ...deckPavilionZones(3)]),
    access: 'private',
    premises: true,
    staging: ['floor', 'gallery'],
    dressings: [],
    toHull: true,
    opensBy: 'obs_deck_open',
  },
  ...pavilionVolumes,
]

export const SECTOR_GATES: readonly Gate[] = [
  // The dock gate: the lift door in the spawn room (visitors pass on visits).
  { id: 'dock-gate', at: [0, deckFloorY(0) + 1.5, SECTOR.lift.z1 + 0.2], side: 'spawn-room' },
  // The main gate: the reception's north door onto the base floor.
  { id: 'main-gate', at: [0, deckFloorY(1) + 1.5, SECTOR.lobby.z1 + 0.4], side: 'common-floor' },
  // Observation gates: the tops of stairs 2→3.
  { id: 'obs-gate-east', at: [17.5, deckFloorY(3) + 1.5, 16.8], side: 'obs-deck' },
  { id: 'obs-gate-west', at: [-17.5, deckFloorY(3) + 1.5, 16.8], side: 'obs-deck' },
  // The lab unit's street doors, the lab's and the infirmary's (the Opening keeps him in the lab).
  ...(['lab', 'inf'] as const).map((id): Gate => {
    const p = pav(id)
    const [x, z] = toWorld(p, 0, p.rz + 0.35)
    return { id: p.role.gate!, at: [x, deckFloorY(2) + 1.5, z], side: 'street-d2' }
  }),
]

/** Walkable links between volumes (pavilion doors as built in `sectorLayout.ts`). */
export const SECTOR_PORTALS: readonly Portal[] = [
  { a: 'spawn-room', b: 'lobby', via: 'lift (placeholder: the mechanic waits)', gate: 'dock-gate' },
  { a: 'spawn-room', b: 'underdeck-workshop', via: 'technical door (O98)' },
  { a: 'lobby', b: 'common-floor', via: 'main door', gate: 'main-gate' },
  { a: 'common-floor', b: 'atrium-hall', via: 'open floor' },
  { a: 'atrium-hall', b: 'street-d2', via: 'stairs 1→2 east' },
  { a: 'atrium-hall', b: 'street-d2', via: 'stairs 1→2 west' },
  ...pavilionPortals,
  { a: 'street-d2', b: 'obs-deck', via: 'stairs 2→3 east', gate: 'obs-gate-east' },
  { a: 'street-d2', b: 'obs-deck', via: 'stairs 2→3 west', gate: 'obs-gate-west' },
]

// ─── Geometry-derived properties ─────────────────────────────────────────────

export const PERSON_M2 = 1.5

export function area(v: LogicalVolume): number {
  return v.zones.reduce((s, r) => s + (r.x1 - r.x0) * (r.z1 - r.z0), 0)
}

export function capacity(v: LogicalVolume): number {
  const byArea = Math.floor(area(v) / PERSON_M2)
  return v.maxCapacity !== undefined ? Math.min(v.maxCapacity, byArea) : byArea
}

/** How far in from the window edge a glass pavilion still sees the window strip, through its own glass, m `[proposal]`. */
export const WINDOW_VIEW_M = 10

/**
 * True when a zone of the volume reaches the window edge (the square slab's edge; past it only the open window ring
 * to the round hull's strip, owner 2026-12-05): within 0.5 m, or within `WINDOW_VIEW_M` for a glass pavilion; an open
 * floor (`toHull`) runs on to the strip itself. `edge` < 0: no hull (deck 0).
 */
export function windowed(v: LogicalVolume, edge: number = squareHalfAt(v.deck)): boolean {
  if (edge < 0) return false // deck 0: the spawn room has no hull
  if (v.toHull) return true
  const e = v.glazed ? WINDOW_VIEW_M : 0.5
  return v.zones.some((r) => r.x0 <= -edge + e || r.x1 >= edge - e || r.z0 <= -edge + e || r.z1 >= edge - e)
}

export function stagingOf(v: LogicalVolume): Staging[] {
  return windowed(v) ? [...v.staging, 'window'] : [...v.staging]
}

// ─── Places (SCENARIO §4b) ───────────────────────────────────────────────────

export interface PlaceSpec {
  id: string
  access: Access | 'any'
  premises: boolean
  needs: Staging[]
  /** The dressing the place wears (furniture of that role). */
  dressing?: string
}

/** The places the story needs (SCENARIO §4b, proposal), as requirements on a volume. */
export const STORY_PLACES: readonly PlaceSpec[] = [
  { id: 'lab', access: 'private', premises: true, needs: ['bed', 'medical'], dressing: 'lab' },
  { id: 'quarters', access: 'private', premises: true, needs: ['bed', 'device', 'window'], dressing: 'quarters' },
  { id: 'archive', access: 'private', premises: true, needs: ['shelves'], dressing: 'archive' },
  { id: 'common floor', access: 'shared', premises: true, needs: ['floor', 'window'] },
  { id: 'observation deck', access: 'private', premises: true, needs: ['window', 'gallery'] },
]

// ─── Episode settings (SCENARIO §4b table) ───────────────────────────────────

/**
 * How the public is kept from him. `barrier`: the audience must arrive without crossing his floor.
 * `enclosure` (the Zoo, owner 2026-12-02): the episode's dressing walls him in on the host, so the public may
 * cross the host's floor OUTSIDE the walls, but the audience stands in another volume.
 */
export type Separation = 'barrier' | 'enclosure' | 'none' | 'stage-edge'

export interface EpisodeSettings {
  id: string
  access: 'private' | 'public'
  minCapacity: number
  /** Staging the volume where HE is must offer. */
  staging: Staging[]
  /** Staging the AUDIENCE needs (may be another volume, e.g. a gallery over the hall). */
  audience?: Staging[]
  separation?: Separation
  dressing?: string
  headcount?: [number, number]
  /** The episode spans every open volume of the premises (Resident), not one room. */
  confinement?: 'premises'
  /**
   * Volumes opened to the public for this episode only (the Zoo: the top floor, owner 2026-12-02). They count as
   * public and open for the match and are preferred as the audience; his own gate rules are unchanged.
   */
  publicOpens?: readonly string[]
}

export const SLICE_EPISODES: readonly EpisodeSettings[] = [
  { id: 'Opening', access: 'private', minCapacity: 3, staging: ['bed'], dressing: 'lab', headcount: [3, 3] },
  { id: 'Resident', access: 'private', minCapacity: 0, staging: ['floor', 'window'], headcount: [1, 7], confinement: 'premises' },
  { id: 'Zoo', access: 'public', minCapacity: 40, staging: ['floor'], audience: ['gallery'], separation: 'enclosure', dressing: 'zoo', headcount: [27, 44], publicOpens: ['obs-deck'] },
  { id: 'Reception', access: 'public', minCapacity: 30, staging: ['floor'], separation: 'none', dressing: 'reception', headcount: [21, 32] },
  { id: 'Concert', access: 'public', minCapacity: 80, staging: ['stage', 'device'], audience: ['floor'], separation: 'stage-edge', dressing: 'concert', headcount: [50, 70] },
]

// ─── Matching ────────────────────────────────────────────────────────────────

export interface MatchState {
  flags?: ReadonlySet<string>
  lastVolume?: string
}

export type Match = { volume: string; audience?: string; notes: string[] } | { unmet: string[] }

const has = (v: LogicalVolume, s: Staging) => stagingOf(v).includes(s)
const open = (v: LogicalVolume, st: MatchState) => !v.opensBy || !!st.flags?.has(v.opensBy)

/** Place → volume: the smallest open volume meeting every need (ties: id order). */
export function matchPlace(p: PlaceSpec, volumes: readonly LogicalVolume[], st: MatchState = {}): Match {
  const unmet = new Set<string>()
  const ok = volumes.filter((v) => {
    const miss: string[] = []
    if (p.access !== 'any' && v.access !== p.access) miss.push(`access ${p.access}`)
    if (v.premises !== p.premises) miss.push(p.premises ? 'inside the premises' : 'outside the premises')
    for (const n of p.needs) if (!has(v, n)) miss.push(n)
    if (p.dressing && !v.dressings.includes(p.dressing)) miss.push(`dressing ${p.dressing}`)
    if (miss.length === 0) return true
    for (const m of miss) unmet.add(m)
    return false
  })
  if (ok.length === 0) return { unmet: [...unmet].sort() }
  ok.sort((a, b) => area(a) - area(b) || a.id.localeCompare(b.id))
  const closed = ok.filter((v) => !open(v, st))
  return { volume: ok[0].id, notes: closed.includes(ok[0]) ? [`opens by ${ok[0].opensBy}`] : [] }
}

/**
 * Volumes the public can reach from `from` without entering any volume in `avoid`, walking only
 * through public or shared volumes, passing gates freely (visitors are let through on a visit).
 */
export function publicReach(
  from: string,
  avoid: ReadonlySet<string>,
  volumes: readonly LogicalVolume[],
  portals: readonly Portal[] = SECTOR_PORTALS,
  /** Private volumes the public may enter for this episode (`EpisodeSettings.publicOpens`). */
  alsoPublic: ReadonlySet<string> = new Set(),
): Set<string> {
  const byId = new Map(volumes.map((v) => [v.id, v]))
  const seen = new Set<string>([from])
  const queue = [from]
  while (queue.length) {
    const cur = queue.shift()!
    for (const p of portals) {
      const next = p.a === cur ? p.b : p.b === cur ? p.a : null
      if (!next || seen.has(next) || avoid.has(next)) continue
      const v = byId.get(next)
      if (!v || (v.access === 'private' && !alsoPublic.has(v.id))) continue
      seen.add(next)
      queue.push(next)
    }
  }
  return seen
}

/** The volume a volume sits inside of (the hall is part of the common floor) — he stands on both. */
function containers(v: LogicalVolume, volumes: readonly LogicalVolume[]): string[] {
  const inside = (r: Rect, o: Rect) => r.x0 >= o.x0 && r.x1 <= o.x1 && r.z0 >= o.z0 && r.z1 <= o.z1
  return volumes.filter((o) => o.id !== v.id && o.deck === v.deck && v.zones.every((r) => o.zones.some((oz) => inside(r, oz)))).map((o) => o.id)
}

/**
 * Episode → volume (+ audience volume). Filter on access, capacity, staging, dressing and open
 * state; rank smallest capacity first, then `lastVolume` (one hall re-dressed reads as one place),
 * then id. Public episodes also need the audience to arrive from the spawn room, and `barrier`
 * needs it to arrive WITHOUT crossing the floor he stands on.
 */
export function matchEpisode(e: EpisodeSettings, volumes: readonly LogicalVolume[], st: MatchState = {}): Match {
  if (e.confinement === 'premises') {
    const inside = volumes.filter((v) => v.premises && open(v, st))
    const missing = e.staging.filter((s) => !inside.some((v) => has(v, s)))
    if (missing.length) return { unmet: missing }
    return { volume: 'premises', notes: [`spans ${inside.map((v) => v.id).join(', ')}`] }
  }
  const unmet = new Set<string>()
  // The playback device is carried to the stage (owner 2026-12-02: one cassette player, quarters → stage;
  // `src/episodes/cassetteDevice.ts`), so a host volume need not have its own.
  const needs = e.staging.filter((s) => s !== 'device')
  const hosts = volumes.filter((v) => {
    const miss: string[] = []
    if (e.access === 'private' ? !v.premises : !(v.access === 'shared' || v.access === 'public')) miss.push(`access ${e.access}`)
    if (capacity(v) < e.minCapacity) miss.push(`capacity ${e.minCapacity}`)
    for (const n of needs) if (!has(v, n)) miss.push(n)
    if (e.dressing && !v.dressings.includes(e.dressing)) miss.push(`dressing ${e.dressing}`)
    if (!open(v, st)) miss.push(`opens by ${v.opensBy}`)
    if (miss.length === 0) return true
    for (const m of miss) unmet.add(m)
    return false
  })
  if (hosts.length === 0) return { unmet: [...unmet].sort() }
  const rank = (a: LogicalVolume, b: LogicalVolume) =>
    capacity(a) - capacity(b) || Number(b.id === st.lastVolume) - Number(a.id === st.lastVolume) || a.id.localeCompare(b.id)
  // Private episodes: the smallest fitting room. Dressed public episodes rank the same way.
  hosts.sort(rank)
  if (e.access === 'private') return { volume: hosts[0].id, notes: [] }

  const tried: string[] = []
  const opens = new Set(e.publicOpens ?? [])
  const apart = e.separation === 'barrier' || e.separation === 'enclosure'
  for (const host of hosts) {
    const hisFloor = new Set([host.id, ...containers(host, volumes)])
    const reachAll = publicReach(PUBLIC_ARRIVAL, new Set(), volumes, SECTOR_PORTALS, opens)
    if (!reachAll.has(host.id)) {
      tried.push(`${host.id}: public cannot reach it`)
      continue
    }
    if (!e.audience) return { volume: host.id, notes: [] }
    // Audience volume: the host itself or a neighbour offering the audience staging.
    // An enclosure's walls are the separation: the public may cross his floor outside them.
    const avoid = e.separation === 'barrier' ? hisFloor : new Set<string>()
    const reach = publicReach(PUBLIC_ARRIVAL, avoid, volumes, SECTOR_PORTALS, opens)
    const audience = volumes
      .filter((v) => e.audience!.every((s) => has(v, s)) && (open(v, st) || opens.has(v.id)))
      .filter((v) => (apart ? !hisFloor.has(v.id) : true))
      // Volumes opened for this episode come first (the Zoo watches from the top floor); without a barrier the
      // host's own floor comes first (a concert audience stands in the hall, not the lobby).
      .sort((a, b) => Number(opens.has(b.id)) - Number(opens.has(a.id)) || Number(b.id === host.id) - Number(a.id === host.id) || rank(a, b))
    const reachable = audience.find((v) => reach.has(v.id))
    if (reachable) return { volume: host.id, audience: reachable.id, notes: [] }
    tried.push(
      audience.length === 0
        ? `${host.id}: no volume offers audience ${e.audience.join('+')}${apart ? ' apart from his floor' : ''}`
        : `${host.id}: audience ${audience.map((v) => v.id).join('/')} not reachable by the public${e.separation === 'barrier' ? ' without crossing his floor' : ''}`,
    )
  }
  return { unmet: tried }
}
