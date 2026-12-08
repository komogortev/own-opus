/**
 * The exit test as a reusable harness (H1 step 2; design: "the leak check's geometries → 0 pattern is the exit test").
 *
 * Any experience, entered then exited (done or cancelled), must leave behind exactly what was there before it entered:
 * three geometries and materials, event listeners, timers and animation frames, the resource ledger, the host's chunk
 * count and place locks, and the world clock's pace. It must also leave one result per entry in the world save.
 *
 * The probes do NOT read the experience's own report: geometries and materials are counted from three's global id
 * counters (a creation moves them) and a spy on `dispose()`; listeners from a spy on `addEventListener` and
 * `removeEventListener` on EventTarget and window; timers from spies on the timer and animation-frame globals. An
 * experience that opens something behind its scope's back is still seen.
 *
 * Install the probes BEFORE the host is created and dispose them after (`installProbes()` / `probes.dispose()`).
 */
import { BufferGeometry, Material, MeshBasicMaterial } from 'three'
import { resourceLedger } from '@/world/ledger'
import type { ExperienceHost } from './ExperienceHost'
import type { ExitReason, PlaceId } from './contract'

export interface Probes {
  geometries(): number
  materials(): number
  listeners(): number
  timers(): number
  dispose(): void
}

/** Live three objects counted from the global id counters and the `dispose()` calls on objects made after install. */
function threeCounter<T extends { id: number; dispose(): void }>(proto: { dispose(): void }, make: () => T) {
  const probe = (): number => {
    const o = make()
    const id = o.id
    o.dispose() // our probe objects: counted as made and disposed, so they cancel
    return id
  }
  const first = probe()
  let disposed = 0
  const seen = new WeakSet<object>()
  const original = proto.dispose
  proto.dispose = function (this: T) {
    if (this.id > first && !seen.has(this)) {
      seen.add(this)
      disposed++
    }
    return original.call(this)
  }
  return {
    // made after install = ids first+1 … now (this probe included); every probe disposed itself, so it cancels
    live(): number {
      const now = probe()
      return now - first - disposed
    },
    restore(): void {
      proto.dispose = original
    },
  }
}

export function installProbes(): Probes {
  const geo = threeCounter(BufferGeometry.prototype, () => new BufferGeometry())
  const mat = threeCounter(Material.prototype, () => new MeshBasicMaterial())

  // Listeners: a set of live (target, type, fn, capture) — add and remove are idempotent in the DOM, so are these.
  const live = new Map<EventTarget, Set<string>>()
  const fnIds = new WeakMap<object, number>()
  let nextFn = 1
  const key = (type: string, fn: unknown, opt: unknown): string => {
    if (fn === null || (typeof fn !== 'function' && typeof fn !== 'object')) return ''
    let id = fnIds.get(fn as object)
    if (id === undefined) fnIds.set(fn as object, (id = nextFn++))
    const capture = typeof opt === 'boolean' ? opt : !!(opt as { capture?: boolean } | undefined)?.capture
    return `${type}|${id}|${capture}`
  }
  const patched: { target: { addEventListener: unknown; removeEventListener: unknown }; add: unknown; remove: unknown }[] = []
  const patch = (target: EventTarget): void => {
    const own = target as unknown as { addEventListener: EventTarget['addEventListener']; removeEventListener: EventTarget['removeEventListener'] }
    const add = own.addEventListener
    const remove = own.removeEventListener
    patched.push({ target: own, add, remove })
    own.addEventListener = function (this: EventTarget, type: string, fn: EventListenerOrEventListenerObject | null, opt?: boolean | AddEventListenerOptions) {
      const k = key(type, fn, opt)
      if (k && !(typeof opt === 'object' && opt?.once)) {
        let s = live.get(this)
        if (!s) live.set(this, (s = new Set()))
        s.add(k)
      }
      return add.call(this, type, fn, opt)
    }
    own.removeEventListener = function (this: EventTarget, type: string, fn: EventListenerOrEventListenerObject | null, opt?: boolean | EventListenerOptions) {
      live.get(this)?.delete(key(type, fn, opt))
      return remove.call(this, type, fn, opt)
    }
  }
  patch(EventTarget.prototype)
  // happy-dom's window and document may carry their own methods; the set dedupes a call seen twice
  for (const t of [window, document] as EventTarget[]) {
    if (Object.prototype.hasOwnProperty.call(t, 'addEventListener') || t.addEventListener !== EventTarget.prototype.addEventListener) patch(t)
  }

  // Timers and frames: live ids; a fired timeout or frame closes itself.
  const g = globalThis as unknown as Record<string, (...a: unknown[]) => unknown>
  const saved = {
    setTimeout: g.setTimeout!,
    clearTimeout: g.clearTimeout!,
    setInterval: g.setInterval!,
    clearInterval: g.clearInterval!,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
  }
  const timers = new Set<string>()
  g.setTimeout = (fn: unknown, ms?: unknown, ...rest: unknown[]) => {
    const box: { id?: unknown } = {}
    box.id = saved.setTimeout((...a: unknown[]) => {
      timers.delete(`t${String(box.id)}`)
      ;(fn as (...x: unknown[]) => void)(...a)
    }, ms, ...rest)
    timers.add(`t${String(box.id)}`)
    return box.id
  }
  g.clearTimeout = (id: unknown) => {
    timers.delete(`t${String(id)}`)
    return saved.clearTimeout(id)
  }
  g.setInterval = (fn: unknown, ms?: unknown, ...rest: unknown[]) => {
    const id = saved.setInterval(fn, ms, ...rest)
    timers.add(`i${String(id)}`)
    return id
  }
  g.clearInterval = (id: unknown) => {
    timers.delete(`i${String(id)}`)
    return saved.clearInterval(id)
  }
  if (saved.requestAnimationFrame && saved.cancelAnimationFrame) {
    const raf = saved.requestAnimationFrame
    const caf = saved.cancelAnimationFrame
    g.requestAnimationFrame = (fn: unknown) => {
      const box: { id?: unknown } = {}
      box.id = raf((t: unknown) => {
        timers.delete(`r${String(box.id)}`)
        ;(fn as (t: unknown) => void)(t)
      })
      timers.add(`r${String(box.id)}`)
      return box.id
    }
    g.cancelAnimationFrame = (id: unknown) => {
      timers.delete(`r${String(id)}`)
      return caf(id)
    }
  }

  return {
    geometries: () => geo.live(),
    materials: () => mat.live(),
    listeners: () => [...live.values()].reduce((n, s) => n + s.size, 0),
    timers: () => timers.size,
    dispose() {
      geo.restore()
      mat.restore()
      for (const p of patched.reverse()) {
        p.target.addEventListener = p.add
        p.target.removeEventListener = p.remove
      }
      Object.assign(g, saved)
    },
  }
}

/** Everything the exit test compares across one entry. */
export interface ExitSnapshot {
  geometries: number
  materials: number
  listeners: number
  timers: number
  ledger: Record<string, number>
  chunks: number
  locks: number
  clockScale: number
  /** Children of the anchor place's root (an Object3D's `children`), when the test gives the root. */
  rootChildren: number
  hostState: string
}

function snapshot(probes: Probes, host: ExperienceHost<unknown>, clock: { scale: number }, root?: { children: readonly unknown[] }): ExitSnapshot {
  return {
    rootChildren: root?.children.length ?? 0,
    geometries: probes.geometries(),
    materials: probes.materials(),
    listeners: probes.listeners(),
    timers: probes.timers(),
    ledger: resourceLedger.liveKinds(),
    chunks: host.liveChunks,
    locks: host.locks.count,
    clockScale: clock.scale,
    hostState: host.state,
  }
}

/** The non-zero differences `after − before`; the ledger per kind (`ledger:<kind>`). */
function diff(before: ExitSnapshot, after: ExitSnapshot): Record<string, number | string> {
  const out: Record<string, number | string> = {}
  for (const k of ['geometries', 'materials', 'listeners', 'timers', 'chunks', 'locks', 'clockScale', 'rootChildren'] as const) {
    const d = after[k] - before[k]
    if (d !== 0) out[k] = d
  }
  for (const k of new Set([...Object.keys(before.ledger), ...Object.keys(after.ledger)])) {
    const d = (after.ledger[k] ?? 0) - (before.ledger[k] ?? 0)
    if (d !== 0) out[`ledger:${k}`] = d
  }
  if (after.hostState !== 'base') out.hostState = after.hostState
  return out
}

export interface ExitTestOptions {
  host: ExperienceHost<any> // eslint-disable-line @typescript-eslint/no-explicit-any
  probes: Probes
  /** The world clock the host was given. */
  clock: { t: number; scale: number }
  experience: string
  place: PlaceId
  point: string
  /** Exit reasons, one per cycle, in order (default: done, cancelled, alternating, 6 cycles). */
  reasons?: readonly ExitReason[]
  /**
   * What happens while the experience is open (play it). Return when it should exit; if it already exited itself
   * (`requestExit('done')`), the harness does not exit it again.
   */
  play?: (cycle: number, reason: ExitReason) => Promise<void> | void
  /** Lets pending callbacks run before measuring (timers that fire, promise chains). */
  settle?: () => Promise<void>
  /** The anchor place's root, when the test has it: its children must come back to their count. */
  root?: { children: readonly unknown[] }
}

export interface CycleReport {
  cycle: number
  reason: ExitReason
  /** Resources the entry held while open (proves the probes counted something). */
  heldWhileOpen: Record<string, number | string>
  /** What was still there after exit (must be empty). */
  leaked: Record<string, number | string>
  anchorUnlocked: boolean
  /** The save gained exactly one result for this entry, with this reason. */
  resultRecorded: boolean
  /** Windowed experiences hold the world clock: it must not have moved. */
  worldClockHeld: boolean | null
  pass: boolean
}

export interface ExitReport {
  cycles: CycleReport[]
  pass: boolean
}

const defaultSettle = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise<void>((r) => setTimeout(r, 0))
}

/** Enters and exits the experience once per reason and checks the exit contract after each. */
export async function runExitTest(o: ExitTestOptions): Promise<ExitReport> {
  const reasons = o.reasons ?? ['done', 'cancelled', 'done', 'cancelled', 'done', 'cancelled']
  const settle = o.settle ?? defaultSettle
  const cycles: CycleReport[] = []
  for (const [cycle, reason] of reasons.entries()) {
    await settle()
    const before = snapshot(o.probes, o.host, o.clock, o.root)
    const saved = o.host.save.results(o.experience).length
    const entered = await o.host.enter(o.experience, o.place, o.point)
    if (!entered.ok) throw new Error(`exit test: enter refused (${entered.why})${entered.error ? `: ${String(entered.error)}` : ''}`)
    const t0 = o.clock.t // the world clock as the entry holds it (the chunk's load is async: the world may step before)
    const windowed = o.clock.scale === 0 && before.clockScale !== 0
    await settle()
    const open = snapshot(o.probes, o.host, o.clock, o.root) // what the entry holds, before play can end it
    const tOpen = o.clock.t
    await o.play?.(cycle, reason)
    await settle()
    if (o.host.state === 'in') await o.host.exit(reason)
    await settle()
    const after = snapshot(o.probes, o.host, o.clock, o.root)
    const results = o.host.save.results(o.experience)
    const last = results[results.length - 1]
    const resultRecorded = results.length === saved + 1 && last?.reason === reason
    // held from enter to the exit's record (after it, the world clock runs on: the base layer's view steps it)
    const worldClockHeld = windowed ? tOpen === t0 && last?.at === t0 : null
    const anchorUnlocked = !o.host.locks.isLocked(o.place)
    const leaked = diff(before, after)
    cycles.push({
      cycle,
      reason,
      heldWhileOpen: diff(before, open),
      leaked,
      anchorUnlocked,
      resultRecorded,
      worldClockHeld,
      pass: Object.keys(leaked).length === 0 && anchorUnlocked && resultRecorded && worldClockHeld !== false,
    })
  }
  return { cycles, pass: cycles.every((c) => c.pass) }
}
