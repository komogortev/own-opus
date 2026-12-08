/**
 * Forge F0: `window.__forge`, the handle a Claude session sculpts through (dev only: the `/forge` route exists only in
 * dev builds, and the file writes go to the dev server's `/__forge/write`, `vite-plugins/forgeWrite.ts`).
 *
 *   __forge.load(def | defs | asset, 'NAME')     __forge.lod(i)          edit LOD i (i = count: copy the last)
 *   __forge.add(part | parts)   .move(name, at)   .nudge(name, by)   .scale(name, size)   .rotate(name, rot)
 *   __forge.remove(name)   .set(name, { slot, shader, opacity })   .undo()   .setDef({...})   .setLodDistances([...])
 *   __forge.setFamily('disc' | 'square' | 'heliogyro' | null)   .setLines({ name, slot, seg })   .removeLines(name)
 *   __forge.xray(on?)   (X key toggles; view only)   .collide('auto' | 'all' | 'flags')   (walk colliders, L19)
 *   __forge.stage('auto' | 'flat' | 'yard')   (L36: flat floor or dock ring; a door's `dock: false` makes auto flat)
 *   __forge.feet()   .place(x, y, z, hx?, hz?)   (where he stands, door open fractions; put him somewhere in the walk)
 *   __forge.cues(x?, y?)   (L67: the asset's click cues and those played; with x, y a click at NDC, 0, 0 = centre)
 *   __forge.light('space' | 'stage')   (a yacht, i.e. an asset with a family, hooks or doors, opens in space light)
 *   __forge.describe()   .gate()   .shot(preset, { save })   .turntable(radPerS)   .show(lod | 'edit')
 *   __forge.fleet(n)   .single()   await __forge.bench({ frames, forceLod0 })
 *   await __forge.save()   → writes src/entities/defs/<stem>.ts (or { write: false } → the source text)
 *   await __forge.reload() → imports the saved file fresh and compares its describe() with the bench's
 *   __forge.shapes.{box, cyl, ext, lathe, strut, fan, ...}   part shorthands
 *   __forge.load(__forge.builders.tern())   the hero yacht from its generator (`build/tern.ts`), then save()
 */
import { Vector2 } from 'three'
import type { EntityDef, Part, ShaderVariant, Vec3 } from '@/entities/types'
import { Bench, PRESETS, type Lighting, type Preset } from './bench'
import { Forge, type AssetDescription } from './forge'
import { shapes } from './shapes'
import { assetFromModule, fileStem, type ForgeAsset, type LineSet, type YachtFamily } from './source'
import { defaultAsset, listLibrary, openEntry } from './library'
import { buildTern } from './build/tern'
import { buildDiscRival } from './build/discRival'
import { WipStore, wipId, wipName } from './wip'
import { COLLIDER_RULES, STAGES, type ColliderRule, type Stage } from './yard'
import type { CutRect } from './cut'

async function write(path: string, body: { text?: string; dataUrl?: string }): Promise<{ path: string; bytes: number }> {
  const r = await fetch('/__forge/write', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ path, ...body }) })
  const j = (await r.json()) as { path?: string; bytes?: number; error?: string }
  if (!r.ok || j.error) throw new Error(`forge write ${path}: ${j.error ?? r.status}`)
  return { path: j.path!, bytes: j.bytes! }
}

export function createForgeApi(host: HTMLElement) {
  const forge = new Forge()
  // The working asset survives a page reload (a code edit under the dev server reloads the page): kept per tab.
  const KEEP = 'forge.asset'
  try {
    const kept = sessionStorage.getItem(KEEP)
    if (kept) forge.load(JSON.parse(kept) as ForgeAsset)
  } catch {
    sessionStorage.removeItem(KEEP)
  }
  forge.onChange(() => sessionStorage.setItem(KEEP, JSON.stringify(forge.get())))
  // Owner L12: unsaved work survives opening another model, as a "WIP: <name>" entry at the top of the load list.
  const wip = new WipStore(localStorage)
  forge.onChange(() => {
    const a = forge.get()
    if (forge.dirty()) wip.put(a)
    else wip.remove(a.name)
  })
  const bench = new Bench(host, forge)
  // A yacht (an asset with a family) is lit as in space; a prop on the neutral stage. Follows the asset, not each edit.
  let lit: boolean | null = null
  const follow = () => {
    const a = forge.get()
    const yacht = !!(a.family || a.hooks?.length || a.doors?.length)
    if (yacht !== lit) bench.light((lit = yacht) ? 'space' : 'stage')
  }
  forge.onChange(follow)
  follow()
  /** Settles once the bench has something on the stage (the kept asset, else the default yacht). */
  const ready = sessionStorage.getItem(KEEP) ? Promise.resolve() : defaultAsset().then((a) => void forge.load(a, undefined, { clean: true }))
  const header = (a: ForgeAsset) =>
    [
      `${a.name}: written by the forge (\`src/forge/\`, F0) on ${new Date().toLocaleDateString('sv')}. Shape it at \`/forge\``,
      `(dev) through \`window.__forge\`, or by hand; \`save()\` writes this file whole, so edits by hand are lost on the next save.`,
      `Gate numbers are [proposal] (\`src/forge/gate.ts\`).`,
    ].join('\n')

  const api = {
    forge,
    view: bench,
    shapes,
    /** Asset generators: `load(builders.tern())` then `save()` rewrites the def file from code. */
    builders: { tern: buildTern, disc: buildDiscRival },
    presets: PRESETS,
    load(src: EntityDef | EntityDef[] | ForgeAsset, name?: string) {
      forge.load(src, name)
      return api.describe()
    },
    lod: (i?: number) => forge.lod(i),
    add: (p: Part | Part[]) => (forge.add(p), api.summary()),
    setParts: (p: Part[]) => (forge.setParts(p), api.summary()),
    move: (n: string, at: Vec3) => (forge.move(n, at), api.summary()),
    nudge: (n: string, by: Vec3) => (forge.nudge(n, by), api.summary()),
    scale: (n: string, s: Vec3) => (forge.scale(n, s), api.summary()),
    rotate: (n: string, r: Vec3) => (forge.rotate(n, r), api.summary()),
    remove: (n: string) => (forge.remove(n), api.summary()),
    /** Cut an opening through a box/extrude part, in its unit cell: u −0.5..0.5 across, v 0..1 along (L19). One undo step. */
    cut: (n: string, rect: CutRect) => (forge.cut(n, rect), api.summary()),
    set: (n: string, o: { slot?: string; shader?: ShaderVariant; opacity?: number }) => (forge.set(n, o), api.summary()),
    setDef: (f: Partial<Omit<EntityDef, 'parts'>>) => (forge.setDef(f), api.summary()),
    setName: (n: string) => (forge.setName(n), api.summary()),
    setLodDistances: (d: number[]) => (forge.setLodDistances(d), api.summary()),
    undo: () => (forge.undo(), api.summary()),
    setFamily: (f: YachtFamily | null) => (forge.setFamily(f), api.summary()),
    setLines: (l: LineSet) => (forge.setLines(l), api.summary()),
    removeLines: (n: string) => (forge.removeLines(n), api.summary()),
    light: (mode: Lighting) => (bench.light(mode), mode),
    /** View only (L22): see-through toon parts (the X key toggles). With `on`, sets it; returns the state. */
    xray: (on?: boolean) => (on === undefined ? bench.xray : (bench.setXray(on), bench.xray)),
    /** Walk colliders (L19): 'auto' | 'all' | 'flags'; no argument returns the rule in force. */
    collide: (rule?: ColliderRule) => {
      if (rule) {
        if (!COLLIDER_RULES.includes(rule)) throw new Error(`forge: collider rule '${rule}' (known: ${COLLIDER_RULES.join(', ')})`)
        bench.setColliderRule(rule)
      }
      return bench.colliderRule
    },
    /** The stage under the asset (L36): 'auto' (a yard when a door docks) | 'flat' | 'yard'; no argument returns it. */
    stage: (s?: Stage) => {
      if (s) {
        if (!STAGES.includes(s)) throw new Error(`forge: stage '${s}' (known: ${STAGES.join(', ')})`)
        bench.setStage(s)
      }
      return bench.stageKind
    },
    ready,
    /** What the bench can open: WIP entries (newest first), then forged assets, then every listed prop. */
    async library() {
      return [...wip.list().map((e) => ({ id: wipId(e.name), title: `WIP: ${e.name} (${new Date(e.at).toLocaleTimeString('sv')})`, group: 'wip' })), ...(await listLibrary())]
    },
    /** Unsaved edits (the page asks before `open` replaces them; they are kept as WIP either way). */
    dirty: () => forge.dirty(),
    /** Open a library entry by id (`library()` lists them); replaces the working asset, which stays as WIP if unsaved. */
    async open(id: string) {
      const w = wipName(id)
      if (w !== null) {
        const e = wip.get(w)
        if (!e) throw new Error(`forge: no WIP '${w}'`)
        forge.load(e.asset)
      } else forge.load(await openEntry(id), undefined, { clean: true })
      return api.summary()
    },
    describe: (): AssetDescription => forge.describe(),
    /** One line per LOD: parts, triangles, draw calls, size. */
    summary: () =>
      forge.describe().lods.map((d, i) => `${i === forge.lod() ? '*' : ' '}LOD${i} ${d.def}: ${d.parts} parts, ${d.triangles} tris, ${d.drawCalls} draws, ${d.bounds.size.join(' × ')} m`),
    gate: () => forge.gate(),
    show(which: number | 'edit') {
      bench.show = which
      forge.lod(forge.lod()) // redraw
      return which
    },
    turntable: (radPerS = 0.4) => (bench.turntable(radPerS), radPerS),
    /** Frame a preset and render; with `save`, write docs/forge/<save>.png. Returns the PNG's size, not its bytes. */
    async shot(preset: Preset, o: { save?: string } = {}) {
      bench.single()
      bench.frame(preset)
      const dataUrl = bench.png()
      const saved = o.save ? await write(`docs/forge/${o.save}.png`, { dataUrl }) : null
      return { preset, bytes: Math.round((dataUrl.length * 3) / 4), saved }
    },
    fleet(n?: number, view: 'fit' | 'near' = 'fit') {
      bench.buildFleet(n, undefined, view)
      return n
    },
    single: () => bench.single(),
    /** The current view as it is (walk, inspect or fleet); with `save`, docs/forge/<save>.png. */
    snap: (save?: string) => api.fleetShot(save),
    /** E, as the key does: walk ↔ inspect (inspect only within reach of the asset). */
    /** Tab as the key does (L70): walk ↔ inspect. */
    toggleView: () => bench.walk?.toggleView() ?? false,
    /** E as the key does (L70): leave a seat, else use the nearest 'use' cue in front within reach. */
    use: () => bench.walk?.use() ?? false,
    /** Pose sets (L69b): where each stands; with a name, step it to its next pose (as its button would). */
    poses: (name?: string) => (name ? bench.togglePose(name) : null, bench.poseState()),
    /** The seat he is locked in (L69a), or null. */
    seat: () => bench.walk?.seated?.name ?? null,
    mode: () => bench.walk?.mode ?? 'loading',
    /** Where his feet are (walk world), and the door runs' open fractions (0 shut … 1 open). */
    /** L67: the asset's click cues and every one played so far; `cues(x, y)` clicks at NDC (0, 0 = screen centre). */
    cues: (x?: number, y?: number) => ({
      declared: forge.get().cues ?? [],
      fired: x === undefined ? null : bench.clickCue(new Vector2(x, y ?? 0)),
      played: [...bench.cuePlays],
    }),
    feet: () => {
      const p = bench.walk?.feetPos()
      return p ? { x: p.x, y: p.y, z: p.z, doors: Object.fromEntries((bench.walk?.doorRuns ?? []).map((r) => [r.door.name, r.open])) } : null
    },
    /** Put him at (x, y, z) facing (hx, hz): to start a walk at a ramp foot or a doorway. */
    place: (x: number, y: number, z: number, hx = -1, hz = 0) => (bench.walk?.place(x, y, z, hx, hz), api.feet()),
    /** Fleet screenshot after the camera settles. */
    async fleetShot(save?: string) {
      const dataUrl = bench.png()
      return save ? await write(`docs/forge/${save}.png`, { dataUrl }) : { bytes: dataUrl.length }
    },
    /** Measure the fleet (needs the page visible). The LOD-switching run is what the gate reads. */
    async bench(o: { frames?: number; forceLod0?: boolean; n?: number; view?: 'fit' | 'near' } = {}) {
      bench.buildFleet(o.n, undefined, o.view ?? 'near')
      const m = { ...(await bench.measure(o.frames ?? 300, 1500, o.forceLod0 ?? false)), view: o.view ?? 'near' }
      if (!m.forcedLod0) forge.fleet = m
      return m
    },
    /** The asset as TS source; written to src/entities/defs/<stem>.ts unless `write: false`. */
    async save(o: { write?: boolean } = {}) {
      const a = forge.get()
      const text = forge.source(header(a))
      if (o.write === false) return text
      const r = await write(`src/entities/defs/${fileStem(a.name)}.ts`, { text })
      forge.markClean()
      wip.remove(a.name)
      return r
    },
    /**
     * Import the saved file fresh (transformed by the forge plugin, outside Vite's module graph) and compare its
     * describe() with the bench's. `adopt: true` also loads it into the bench.
     */
    async reload(o: { adopt?: boolean } = {}) {
      const name = forge.get().name
      const js = await (await fetch(`/__forge/module?path=src/entities/defs/${fileStem(name)}.ts`)).text()
      const url = URL.createObjectURL(new Blob([js], { type: 'text/javascript' }))
      const mod = (await import(/* @vite-ignore */ url)) as Record<string, unknown>
      URL.revokeObjectURL(url)
      const back = assetFromModule(name, mod)
      const a = JSON.stringify(new Forge().load(back).describe())
      const b = JSON.stringify(forge.describe())
      if (o.adopt) forge.load(back)
      return { identical: a === b, bytes: js.length }
    },
    dispose: () => bench.dispose(),
  }
  return api
}

export type ForgeApi = ReturnType<typeof createForgeApi>
