// @vitest-environment happy-dom
/**
 * The exit test (H1 step 2): any experience, entered then exited (done or cancelled), leaves geometries, materials,
 * listeners, timers, the ledger, the host's chunks and locks and the world clock's pace at their pre-enter counts, the
 * anchor unlocked and one result in the save.
 *
 * Known positives FIRST: the toy with one planted leak (a geometry, a listener) must fail the same harness, with the
 * exact leaked count, before the clean toy is trusted to pass it.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Group } from 'three'
import { UniverseTime } from '@/universe/time'
import { MemoryWorldSave } from './contract'
import { ExperienceHost } from './ExperienceHost'
import { installProbes, runExitTest, type Probes } from './exit.testkit'
import { observeEntry, type ObserveOptions } from './observe'

let probes: Probes
let clock: UniverseTime
let root: Group

beforeEach(() => {
  probes = installProbes()
  clock = new UniverseTime(1)
  clock.t = 1000
  root = new Group()
})
afterEach(() => probes.dispose())

function hostFor(opts: ObserveOptions) {
  return new ExperienceHost({
    clock,
    save: new MemoryWorldSave(),
    entries: [observeEntry(opts)],
    placeRoot: (p) => (p === 'deck' ? root : undefined),
  })
}

/** Plays a `done` cycle to its own end (the toy ends itself); a `cancelled` cycle exits at once. */
function play(host: ExperienceHost<unknown>) {
  return async (_cycle: number, reason: string) => {
    if (reason !== 'done') return
    for (let i = 0; i < 200 && host.state === 'in'; i++) await new Promise((r) => setTimeout(r, 5))
  }
}

const FAST: ObserveOptions = { seconds: 0.1, tickMs: 10 }

describe('exit test — known positives (must fail)', () => {
  it('FAILS on an experience that leaks one geometry per entry', async () => {
    const host = hostFor({ ...FAST, leak: 'geometry' })
    const report = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', reasons: ['done', 'cancelled'], play: play(host) })
    console.info('[exit known positive: geometry]', JSON.stringify(report.cycles.map((c) => c.leaked)))
    expect(report.pass).toBe(false)
    // each entry leaves exactly one geometry and the halo hung on the place; nothing else
    for (const c of report.cycles) expect(c.leaked).toEqual({ geometries: 1, rootChildren: 1 })
    // the rest of the contract still held: it is the leak that fails it
    expect(report.cycles.every((c) => c.anchorUnlocked && c.resultRecorded)).toBe(true)
  })

  it('FAILS on an experience that leaks one listener per entry', async () => {
    const host = hostFor({ ...FAST, leak: 'listener' })
    const report = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', reasons: ['done', 'cancelled'], play: play(host) })
    console.info('[exit known positive: listener]', JSON.stringify(report.cycles.map((c) => c.leaked)))
    expect(report.pass).toBe(false)
    for (const c of report.cycles) expect(c.leaked).toEqual({ listeners: 1 })
  })

  it('FAILS when the result never reaches the save or the anchor stays locked', async () => {
    const host = hostFor(FAST)
    const save = host.save
    const record = save.record.bind(save)
    save.record = () => undefined // the planted defect: a host that drops the result
    const r1 = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', reasons: ['cancelled'] })
    expect(r1.pass).toBe(false)
    expect(r1.cycles[0]).toMatchObject({ resultRecorded: false, anchorUnlocked: true, leaked: {} })
    save.record = record

    const unlock = host.locks.unlock.bind(host.locks)
    host.locks.unlock = () => undefined // the planted defect: a host that keeps the lock
    const r2 = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', reasons: ['cancelled'] })
    expect(r2.pass).toBe(false)
    expect(r2.cycles[0]).toMatchObject({ anchorUnlocked: false, leaked: { locks: 1 } })
    host.locks.unlock = unlock
  })
})

describe('exit test — known positive: the world clock moved during a windowed entry', () => {
  it('FAILS when something moves the world clock while the window holds it', async () => {
    const host = hostFor(FAST)
    const report = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', reasons: ['cancelled'], play: () => clock.skip(5) })
    expect(report.pass).toBe(false)
    expect(report.cycles[0]).toMatchObject({ worldClockHeld: false, leaked: {}, resultRecorded: true })
  })
})

describe('exit test — the observe toy', () => {
  it('entered and exited 6 times (done, cancelled alternating): back to the pre-enter counts every time', async () => {
    const host = hostFor(FAST)
    const report = await runExitTest({ host, probes, clock, root, experience: 'observe', place: 'deck', point: 'window', play: play(host) })
    console.info('[exit toy]', JSON.stringify(report.cycles.map((c) => ({ r: c.reason, held: c.heldWhileOpen, leaked: c.leaked, clockHeld: c.worldClockHeld }))))
    expect(report.pass).toBe(true)
    expect(report.cycles).toHaveLength(6)
    for (const c of report.cycles) {
      expect(c.leaked).toEqual({})
      expect(c.anchorUnlocked).toBe(true)
      expect(c.resultRecorded).toBe(true)
      expect(c.worldClockHeld).toBe(true)
    }
    // the probes counted something while each entry was open (proves the check is not blind)
    for (const { heldWhileOpen: open } of report.cycles) {
    expect(open).toMatchObject({
      geometries: 1,
      materials: 1,
      listeners: 1,
      timers: 1,
      chunks: 1,
      locks: 1,
      rootChildren: 1,
      'ledger:exp:geometry': 1,
      'ledger:exp:material': 1,
      'ledger:exp:listener': 1,
      'ledger:exp:timer': 1,
      'ledger:exp:chunk': 1,
    })
    expect(open.clockScale).toBe(-1) // the world clock held (scale 1 → 0) while the window ran
    }
    const results = host.save.results('observe')
    expect(results.map((r) => r.reason)).toEqual(['done', 'cancelled', 'done', 'cancelled', 'done', 'cancelled'])
    for (const r of results.filter((x) => x.reason === 'done')) expect(r.outcome).toMatchObject({ seen: true })
    // the world clock resumed where it was held: no entry moved it
    expect(results.every((r) => r.at === 1000)).toBe(true)
    expect(clock.scale).toBe(1)
  })
})
